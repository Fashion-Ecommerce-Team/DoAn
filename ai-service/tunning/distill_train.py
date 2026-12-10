import argparse
import json
import os
import sys
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, TensorDataset

if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
TUNING_DATA_DIR = os.path.join(SCRIPT_DIR, "data")
CHECKPOINT_DIR = os.path.join(SCRIPT_DIR, "checkpoints")

REAL_EMBEDS_NPZ = os.path.join(TUNING_DATA_DIR, "kd_real_embeddings.npz")
STAGE1_WEIGHTS_NPZ = os.path.join(CHECKPOINT_DIR, "stage1_kd_weights.npz")
HISTORY_JSON = os.path.join(CHECKPOINT_DIR, "kd_training_history.json")


def l2_norm_np(mat: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(mat, axis=1, keepdims=True)
    return (mat / np.maximum(norms, 1e-12)).astype(np.float32)


class StudentDistillationHead(nn.Module):
    """Đầu chiếu phần dư neo quanh ma trận đơn vị giúp chống quên tri thức gốc và chống overfit."""

    def __init__(self, dim: int = 512):
        super().__init__()
        self.register_buffer("eye", torch.eye(dim))
        self.delta_img = nn.Parameter(torch.zeros(dim))
        self.delta_txt = nn.Parameter(torch.zeros(dim, dim))
        self.logit_scale = nn.Parameter(torch.tensor(float(np.log(1.0 / 0.05))))

    def w_img(self) -> torch.Tensor:
        return torch.diag(1.0 + self.delta_img)

    def w_txt(self) -> torch.Tensor:
        return self.eye + self.delta_txt

    def forward_image(self, x: torch.Tensor) -> torch.Tensor:
        scale = (1.0 + self.delta_img).unsqueeze(0)
        return F.normalize(x * scale, p=2, dim=-1)

    def forward_text(self, x: torch.Tensor) -> torch.Tensor:
        return F.normalize(x @ self.w_txt().T, p=2, dim=-1)


def compute_kd_losses(
    student_head: StudentDistillationHead,
    teacher_img: torch.Tensor,
    teacher_anchor: torch.Tensor,
    noisy_img: torch.Tensor,
    student_txt: torch.Tensor,
    alpha: float = 0.40,
    beta: float = 0.40,
    gamma: float = 0.20,
    temp_kd: float = 2.0,
):
    with torch.no_grad():
        t_img = F.normalize(teacher_img, p=2, dim=-1)
        t_anc = F.normalize(teacher_anchor, p=2, dim=-1)

    s_img_noisy = student_head.forward_image(noisy_img)
    s_txt = student_head.forward_text(student_txt)

    logit_scale = student_head.logit_scale.exp().clamp(max=100.0)
    labels = torch.arange(teacher_img.size(0), device=teacher_img.device)

    logits_txt_to_img = logit_scale * (s_txt @ t_img.T)
    logits_img_to_txt = logits_txt_to_img.T
    logits_noisy_to_img = logit_scale * (s_img_noisy @ t_img.T)

    loss_infonce = (
        F.cross_entropy(logits_txt_to_img, labels)
        + F.cross_entropy(logits_img_to_txt, labels)
        + 0.25 * F.cross_entropy(logits_noisy_to_img, labels)
    ) / 2.25

    cos_noisy_teacher = (s_img_noisy * t_img).sum(dim=-1).mean()
    cos_txt_anchor = (s_txt * t_anc).sum(dim=-1).mean()
    loss_feat = (1.0 - cos_txt_anchor) + (1.0 - cos_noisy_teacher)

    with torch.no_grad():
        p_teacher = F.softmax(((t_img @ t_img.T) * 12.0) / temp_kd, dim=-1)

    hyb_q = F.normalize(0.6 * s_img_noisy + 0.4 * s_txt, p=2, dim=-1)
    log_p_student = F.log_softmax(((hyb_q @ t_img.T) * 12.0) / temp_kd, dim=-1)
    loss_kl = (temp_kd ** 2) * F.kl_div(log_p_student, p_teacher, reduction="batchmean")

    total_loss = alpha * loss_infonce + beta * loss_feat + gamma * loss_kl
    return total_loss, {
        "total": float(total_loss.item()),
        "infonce": float(loss_infonce.item()),
        "feat": float(loss_feat.item()),
        "kl": float(loss_kl.item()),
    }


def compute_rank_metrics(sim_matrix: np.ndarray) -> dict:
    num_q = sim_matrix.shape[0]
    ranked = np.argsort(-sim_matrix, axis=1)
    target = np.arange(num_q)[:, None]
    ranks = (np.argmax(ranked == target, axis=1) + 1).astype(np.int32)
    r1 = round(float(np.mean(ranks <= 1) * 100.0), 2)
    r5 = round(float(np.mean(ranks <= 5) * 100.0), 2)
    mrr = round(float(np.mean(1.0 / ranks)), 4)
    return {"r1": r1, "r5": r5, "mrr": mrr}


@torch.no_grad()
def evaluate_validation_split(
    student_head: StudentDistillationHead,
    val_clean_img: np.ndarray,
    val_noisy_img: np.ndarray,
    val_txt: np.ndarray,
    device: str,
) -> dict:
    student_head.eval()
    cat_v = l2_norm_np(val_clean_img)

    q_img_t = torch.tensor(val_noisy_img, dtype=torch.float32, device=device)
    q_txt_t = torch.tensor(val_txt, dtype=torch.float32, device=device)

    s_img = student_head.forward_image(q_img_t).cpu().numpy()
    s_txt = student_head.forward_text(q_txt_t).cpu().numpy()
    s_hyb = l2_norm_np(0.6 * s_img + 0.4 * s_txt)

    m_txt = compute_rank_metrics(s_txt @ cat_v.T)
    m_img = compute_rank_metrics(s_img @ cat_v.T)
    m_hyb = compute_rank_metrics(s_hyb @ cat_v.T)
    avg_mrr = round((m_txt["mrr"] + m_img["mrr"] + m_hyb["mrr"]) / 3.0, 4)

    return {
        "text_r1": m_txt["r1"],
        "text_mrr": m_txt["mrr"],
        "image_r1": m_img["r1"],
        "image_mrr": m_img["mrr"],
        "hybrid_r1": m_hyb["r1"],
        "hybrid_r5": m_hyb["r5"],
        "hybrid_mrr": m_hyb["mrr"],
        "avg_mrr": avg_mrr,
    }


def run_knowledge_distillation(epochs: int = 12, batch_size: int = 256):
    if not os.path.exists(REAL_EMBEDS_NPZ):
        raise FileNotFoundError(
            f"Không tìm thấy dữ liệu vector thật: {REAL_EMBEDS_NPZ}. "
            "Hãy chạy extract_kd_embeddings.py trước."
        )

    torch.manual_seed(42)
    os.makedirs(CHECKPOINT_DIR, exist_ok=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"

    data = np.load(REAL_EMBEDS_NPZ)
    train_img = l2_norm_np(data["train_img"].astype(np.float32))
    train_txt = l2_norm_np(data["train_txt"].astype(np.float32))
    train_teacher_txt = l2_norm_np(data["train_teacher_txt"].astype(np.float32))

    val_img = l2_norm_np(data["val_img"].astype(np.float32))
    val_txt = l2_norm_np(data["val_txt"].astype(np.float32))

    # Nhiễu cố định riêng cho tập Validation (seed=202), hoàn toàn tách biệt khỏi Train và Test
    val_rng = np.random.default_rng(202)
    val_noisy_img = l2_norm_np(val_img + val_rng.normal(0.0, 0.25, size=val_img.shape).astype(np.float32))

    # Neo tri thức của Teacher cho nhánh Text kết hợp ảnh chuẩn và mô tả giàu 8 thuộc tính
    train_anchor = l2_norm_np(0.80 * train_img + 0.20 * train_teacher_txt)

    student_head = StudentDistillationHead(dim=512).to(device)
    baseline_val = evaluate_validation_split(student_head, val_img, val_noisy_img, val_txt, device)
    print(
        f"[Validation Baseline - 1.000 mẫu] Image R@1={baseline_val['image_r1']:.2f}%, "
        f"Text R@1={baseline_val['text_r1']:.2f}%, Hybrid R@1={baseline_val['hybrid_r1']:.2f}%, "
        f"Avg MRR={baseline_val['avg_mrr']:.4f}"
    )

    optimizer = torch.optim.AdamW([
        {"params": [student_head.delta_txt], "lr": 2.5e-3, "weight_decay": 1.5e-2},
        {"params": [student_head.delta_img], "lr": 3.0e-4, "weight_decay": 5.0e-2},
        {"params": [student_head.logit_scale], "lr": 1.0e-3, "weight_decay": 0.0},
    ])
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=1e-5)

    history = []
    best_avg_mrr = -1.0
    best_epoch = 0
    best_state = None

    print(
        f"\n{'Epoch':<8} | {'Train Loss':<10} | {'Val Img R@1':<11} | {'Val Txt R@1':<11} | {'Val Hyb R@1':<11} | {'Val Avg MRR':<10}"
    )
    print("-" * 78)

    t_img_all = torch.tensor(train_img, dtype=torch.float32)
    t_anc_all = torch.tensor(train_anchor, dtype=torch.float32)
    s_txt_all = torch.tensor(train_txt, dtype=torch.float32)

    for epoch in range(1, epochs + 1):
        t0 = time.time()
        student_head.train()

        # Tạo truy vấn ảnh nhiễu mới theo từng Epoch chỉ trên tập Train (tránh ghi nhớ nhiễu cố định)
        ep_rng = np.random.default_rng(1000 + epoch)
        train_noisy_ep = l2_norm_np(
            train_img + ep_rng.normal(0.0, 0.25, size=train_img.shape).astype(np.float32)
        )
        s_img_all = torch.tensor(train_noisy_ep, dtype=torch.float32)

        gen = torch.Generator().manual_seed(1000 + epoch)
        perm = torch.randperm(len(t_img_all), generator=gen)
        train_ds = TensorDataset(t_img_all[perm], t_anc_all[perm], s_img_all[perm], s_txt_all[perm])
        train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=False, drop_last=False)

        sum_total = 0.0
        sum_nce = 0.0
        sum_feat = 0.0
        sum_kl = 0.0

        for b_t_img, b_t_anc, b_s_img, b_s_txt in train_loader:
            optimizer.zero_grad()
            loss, parts = compute_kd_losses(
                student_head,
                b_t_img.to(device),
                b_t_anc.to(device),
                b_s_img.to(device),
                b_s_txt.to(device),
            )
            loss.backward()
            torch.nn.utils.clip_grad_norm_(student_head.parameters(), max_norm=1.0)
            optimizer.step()

            sum_total += parts["total"]
            sum_nce += parts["infonce"]
            sum_feat += parts["feat"]
            sum_kl += parts["kl"]

        scheduler.step()
        n_batches = max(1, len(train_loader))
        avg_total = round(sum_total / n_batches, 4)
        avg_nce = round(sum_nce / n_batches, 4)
        avg_feat = round(sum_feat / n_batches, 4)
        avg_kl = round(sum_kl / n_batches, 4)

        val_metrics = evaluate_validation_split(student_head, val_img, val_noisy_img, val_txt, device)
        row = {
            "epoch": epoch,
            "train_loss": avg_total,
            "loss_infonce": avg_nce,
            "loss_feat": avg_feat,
            "loss_kl": avg_kl,
            "lr_txt": round(float(optimizer.param_groups[0]["lr"]), 6),
            "lr_img": round(float(optimizer.param_groups[1]["lr"]), 6),
            **val_metrics,
            "time_sec": round(time.time() - t0, 2),
        }
        history.append(row)

        is_best = val_metrics["avg_mrr"] > best_avg_mrr
        if is_best:
            best_avg_mrr = val_metrics["avg_mrr"]
            best_epoch = epoch
            best_state = {
                "img_proj_weight": student_head.w_img().detach().cpu().numpy().astype(np.float32),
                "txt_proj_weight": student_head.w_txt().detach().cpu().numpy().astype(np.float32),
                "logit_scale": student_head.logit_scale.detach().cpu().numpy().astype(np.float32),
                "best_epoch": np.array(best_epoch, dtype=np.int32),
                "val_baseline": np.array(json.dumps(baseline_val, ensure_ascii=False)),
            }

        mark = " *" if is_best else ""
        print(
            f"Ep {epoch:02d}/{epochs:02d} | {avg_total:<10.4f} | "
            f"{val_metrics['image_r1']:>6.2f}%     | {val_metrics['text_r1']:>6.2f}%     | "
            f"{val_metrics['hybrid_r1']:>6.2f}%     | {val_metrics['avg_mrr']:.4f}{mark}"
        )

    np.savez_compressed(STAGE1_WEIGHTS_NPZ, **best_state)
    with open(HISTORY_JSON, "w", encoding="utf-8") as f:
        json.dump(history, f, ensure_ascii=False, indent=2)

    print(
        f"\nĐã lưu Best Stage 1 KD Checkpoint (Epoch {best_epoch}, Val Avg MRR={best_avg_mrr:.4f}) "
        f"tại: {STAGE1_WEIGHTS_NPZ}"
    )
    print(f"Đã lưu lịch sử huấn luyện 12 Epochs tại: {HISTORY_JSON}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Bước 1: Residual Knowledge Distillation Training (Zero Data Leakage)")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch_size", type=int, default=256)
    args = parser.parse_args()
    run_knowledge_distillation(epochs=args.epochs, batch_size=args.batch_size)
