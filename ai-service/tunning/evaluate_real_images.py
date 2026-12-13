import argparse
import io
import json
import os
import sys
import time
from typing import Dict, List

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps
from transformers import CLIPModel, CLIPProcessor

if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.dirname(SCRIPT_DIR)
EVAL_DIR = os.path.join(AI_SERVICE_DIR, "evaluation")
EVAL_DATA_DIR = os.path.join(EVAL_DIR, "data")
CHECKPOINT_DIR = os.path.join(SCRIPT_DIR, "checkpoints")
TUNING_DATA_DIR = os.path.join(SCRIPT_DIR, "data")

TEST_DATASET_JSON = os.path.join(EVAL_DATA_DIR, "test_dataset.json")
TEST_EMBEDS_NPZ = os.path.join(EVAL_DATA_DIR, "test_embeddings.npz")
REAL_TRAIN_VAL_NPZ = os.path.join(TUNING_DATA_DIR, "kd_real_embeddings.npz")
STAGE1_WEIGHTS_NPZ = os.path.join(CHECKPOINT_DIR, "stage1_kd_weights.npz")
KD_WEIGHTS_NPZ = os.path.join(CHECKPOINT_DIR, "kd_projection_weights.npz")
QUERY_CACHE_NPZ = os.path.join(TUNING_DATA_DIR, "real_visual_query_embeddings.npz")
OUT_JSON = os.path.join(TUNING_DATA_DIR, "real_visual_benchmark.json")

MODEL_NAME = "patrickjohncyh/fashion-clip"
TOP_K_LIST = [1, 5, 10, 20]
CATEGORIES = ["Apparel", "Footwear", "Accessories"]


def l2_norm(mat: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(mat, axis=1, keepdims=True)
    return (mat / np.maximum(norms, 1e-12)).astype(np.float32)


def compute_metrics(ranked_indices: np.ndarray, query_indices: List[int]) -> Dict[str, float]:
    num_q = len(query_indices)
    ranks = []
    recalls = {f"Recall@{k}": 0 for k in TOP_K_LIST}
    for idx, true_idx in enumerate(query_indices):
        pos = np.where(ranked_indices[idx] == true_idx)[0]
        rank = int(pos[0]) + 1 if len(pos) > 0 else 9999
        ranks.append(rank)
        for k in TOP_K_LIST:
            if rank <= k:
                recalls[f"Recall@{k}"] += 1

    metrics = {f"Recall@{k}": round((recalls[f"Recall@{k}"] / num_q) * 100.0, 2) for k in TOP_K_LIST}
    metrics["MRR"] = round(float(np.mean(1.0 / np.array(ranks))), 4)
    metrics["avg_rank"] = round(float(np.mean(ranks)), 2)
    return metrics


def evaluate_similarity(sim_mat: np.ndarray, items: List[dict]) -> dict:
    ranked = np.argsort(-sim_mat, axis=1)
    all_idx = list(range(len(items)))
    by_cat = {}
    for cat in CATEGORIES:
        c_idx = [i for i, it in enumerate(items) if it["masterCategory"] == cat]
        by_cat[cat] = compute_metrics(ranked[c_idx], c_idx)
    return {"overall": compute_metrics(ranked, all_idx), "by_category": by_cat}


def apply_realistic_perturbation(img: Image.Image, rng: np.random.Generator) -> Image.Image:
    """Mô phỏng ảnh khách hàng chụp khó bằng điện thoại (cắt 50-70%, xoay ±20°, ánh sáng ±30%, che khuất nhẹ 15%, mờ 1-2px, JPEG 35-55)."""
    if img.mode != "RGB":
        img = img.convert("RGB")
    w, h = img.size

    # 1. Cắt lệch khung (giữ 50% - 70% kích thước mỗi cạnh)
    scale_w = float(rng.uniform(0.50, 0.70))
    scale_h = float(rng.uniform(0.50, 0.70))
    cw, ch = max(32, int(w * scale_w)), max(32, int(h * scale_h))
    x0 = int(rng.integers(0, max(1, w - cw + 1)))
    y0 = int(rng.integers(0, max(1, h - ch + 1)))
    out = img.crop((x0, y0, x0 + cw, y0 + ch))

    # 2. Xoay nghiêng ±20 độ (viền theo màu góc ảnh)
    angle = float(rng.uniform(-20.0, 20.0))
    corner_color = tuple(int(v) for v in img.getpixel((0, 0)))
    out = out.rotate(angle, resample=Image.BILINEAR, fillcolor=corner_color)

    # 3. Thay đổi độ sáng/tương phản ±30% và bão hòa ±15%
    out = ImageEnhance.Brightness(out).enhance(float(rng.uniform(0.70, 1.30)))
    out = ImageEnhance.Contrast(out).enhance(float(rng.uniform(0.70, 1.30)))
    out = ImageEnhance.Color(out).enhance(float(rng.uniform(0.85, 1.15)))

    # 4. Che khuất cục bộ nhẹ (~15% diện tích vùng viền/góc mô phỏng ngón tay hoặc vật cản)
    ow, oh = out.size
    occ_w = max(8, int(ow * 0.39))
    occ_h = max(8, int(oh * 0.39))
    edge = int(rng.integers(0, 4))
    if edge == 0:
        bx0, by0 = 0, 0
    elif edge == 1:
        bx0, by0 = ow - occ_w, 0
    elif edge == 2:
        bx0, by0 = 0, oh - occ_h
    else:
        bx0, by0 = ow - occ_w, oh - occ_h
    fill_tone = tuple(int(v) for v in rng.integers(35, 220, size=3))
    draw = ImageDraw.Draw(out)
    draw.rectangle([bx0, by0, bx0 + occ_w, by0 + occ_h], fill=fill_tone)

    # 5. Làm mờ nhẹ rung tay (1.0 - 2.0 px)
    out = out.filter(ImageFilter.GaussianBlur(radius=float(rng.uniform(1.0, 2.0))))

    # 6. Nén JPEG chất lượng 35 - 55
    buf = io.BytesIO()
    out.save(buf, format="JPEG", quality=int(rng.integers(35, 56)))
    buf.seek(0)
    final_img = Image.open(buf).convert("RGB")
    final_img.load()
    return final_img


def center_crop_86(img: Image.Image) -> Image.Image:
    w, h = img.size
    if min(w, h) < 64:
        return img
    dx, dy = int(w * 0.07), int(h * 0.07)
    if w - 2 * dx >= 32 and h - 2 * dy >= 32:
        return img.crop((dx, dy, w - dx, h - dy))
    return img


def encode_image_list(
    images: List[Image.Image],
    model: CLIPModel,
    processor: CLIPProcessor,
    device: str,
    batch_size: int = 64,
) -> np.ndarray:
    vecs = []
    with torch.inference_mode():
        for start in range(0, len(images), batch_size):
            chunk = images[start : start + batch_size]
            inputs = processor(images=chunk, return_tensors="pt")
            inputs = {k: v.to(device) for k, v in inputs.items()}
            out = model.get_image_features(**inputs)
            feat = out.pooler_output if hasattr(out, "pooler_output") else out
            feat = feat.float()
            feat = feat / feat.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-12)
            vecs.append(feat.cpu().numpy().astype(np.float32))
    return np.vstack(vecs)


def evaluate_suite(
    gallery_vecs: np.ndarray,
    items: List[dict],
    f_full: np.ndarray,
    f_tta2_sym: np.ndarray,
    base_txt: np.ndarray,
    w_img_s1: np.ndarray,
    w_txt_s1: np.ndarray,
    w_img_s2: np.ndarray,
    w_txt_s2: np.ndarray,
    alpha_opt: float,
) -> dict:
    # Chiếu đối xứng kho vector bằng đúng ma trận W_img mà Qdrant production lưu trữ
    c_raw = l2_norm(gallery_vecs)
    c_s1 = l2_norm(gallery_vecs @ w_img_s1.T)
    c_s2 = l2_norm(gallery_vecs @ w_img_s2.T)

    q_img_s1 = l2_norm(f_full @ w_img_s1.T)
    q_txt_s1 = l2_norm(base_txt @ w_txt_s1.T)

    q_img_s2_1v = l2_norm(f_full @ w_img_s2.T)
    q_img_s2_tta2_sym = l2_norm(f_tta2_sym @ w_img_s2.T)
    q_txt_s2 = l2_norm(base_txt @ w_txt_s2.T)

    return {
        "catalog_size": int(gallery_vecs.shape[0]),
        "image_search": {
            "baseline_1view": evaluate_similarity(f_full @ c_raw.T, items),
            "stage1_kd_1view": evaluate_similarity(q_img_s1 @ c_s1.T, items),
            "stage2_1view": evaluate_similarity(q_img_s2_1v @ c_s2.T, items),
            "stage2_tta2_sym": evaluate_similarity(q_img_s2_tta2_sym @ c_s2.T, items),
        },
        "text_search": {
            "baseline": evaluate_similarity(base_txt @ c_raw.T, items),
            "stage1_kd": evaluate_similarity(q_txt_s1 @ c_s1.T, items),
            "stage2_kd": evaluate_similarity(q_txt_s2 @ c_s2.T, items),
        },
        "hybrid_search": {
            "baseline_alpha0.60": evaluate_similarity(l2_norm(0.60 * f_full + 0.40 * base_txt) @ c_raw.T, items),
            "stage1_kd_alpha0.60": evaluate_similarity(l2_norm(0.60 * q_img_s1 + 0.40 * q_txt_s1) @ c_s1.T, items),
            "stage2_tta2_alpha_opt": evaluate_similarity(
                l2_norm(alpha_opt * q_img_s2_tta2_sym + (1.0 - alpha_opt) * q_txt_s2) @ c_s2.T,
                items,
            ),
        },
    }


def run_benchmark(recompute: bool = False):
    t0 = time.time()
    with open(TEST_DATASET_JSON, "r", encoding="utf-8") as f:
        items = json.load(f)

    cache = np.load(TEST_EMBEDS_NPZ)
    cat_500 = l2_norm(cache["image_vectors"].astype(np.float32))
    base_txt = l2_norm(cache["text_vectors"].astype(np.float32))

    # Xây dựng kho 10.000 sản phẩm thật (500 Test + 8.500 Train + 1.000 Val, 0 trùng lặp)
    tv = np.load(REAL_TRAIN_VAL_NPZ)
    train_cat = l2_norm(tv["train_img"].astype(np.float32))
    val_cat = l2_norm(tv["val_img"].astype(np.float32))
    cat_10k = np.vstack([cat_500, train_cat, val_cat]).astype(np.float32)

    if os.path.exists(QUERY_CACHE_NPZ) and not recompute:
        print(f"Đang nạp embedding ảnh truy vấn từ cache: {QUERY_CACHE_NPZ}...", flush=True)
        q_cache = np.load(QUERY_CACHE_NPZ)
        f_full = l2_norm(q_cache["f_full"].astype(np.float32))
        f_crop = l2_norm(q_cache["f_crop"].astype(np.float32)) if "f_crop" in q_cache else f_full
        f_flip = l2_norm(q_cache["f_flip"].astype(np.float32))
    else:
        # Tạo 500 ảnh truy vấn thực tế cố định seed=42
        rng = np.random.default_rng(42)
        full_imgs: List[Image.Image] = []
        crop_imgs: List[Image.Image] = []
        flip_imgs: List[Image.Image] = []

        for it in items:
            rel_path = it.get("local_image_path", f"data/test_images/{it['filename']}")
            abs_path = os.path.join(EVAL_DIR, rel_path)
            if not os.path.exists(abs_path):
                raise FileNotFoundError(f"Thiếu ảnh kiểm thử cục bộ: {abs_path}")
            orig = Image.open(abs_path).convert("RGB")
            pert = apply_realistic_perturbation(orig, rng)
            full_imgs.append(pert)
            crop_imgs.append(center_crop_86(pert))
            flip_imgs.append(ImageOps.mirror(pert))

        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"Đang mã hóa 500 ảnh truy vấn thực tế (3 góc nhìn) trên {device}...", flush=True)
        model = CLIPModel.from_pretrained(MODEL_NAME).to(device)
        processor = CLIPProcessor.from_pretrained(MODEL_NAME)
        model.eval()

        f_full = encode_image_list(full_imgs, model, processor, device)
        f_crop = encode_image_list(crop_imgs, model, processor, device)
        f_flip = encode_image_list(flip_imgs, model, processor, device)

        np.savez_compressed(QUERY_CACHE_NPZ, f_full=f_full, f_crop=f_crop, f_flip=f_flip)

    f_tta2_sym = l2_norm(0.90 * f_full + 0.10 * f_flip)
    f_tta3 = l2_norm(0.50 * f_full + 0.30 * f_crop + 0.20 * f_flip)

    mean_cos_raw = float(np.mean(np.sum(f_full * cat_500, axis=1)))
    mean_cos_tta2_sym = float(np.mean(np.sum(f_tta2_sym * cat_500, axis=1)))
    mean_cos_tta3 = float(np.mean(np.sum(f_tta3 * cat_500, axis=1)))

    s1 = np.load(STAGE1_WEIGHTS_NPZ)
    w_img_s1 = s1["img_proj_weight"].astype(np.float32)
    w_txt_s1 = s1["txt_proj_weight"].astype(np.float32)

    kd = np.load(KD_WEIGHTS_NPZ)
    w_img_s2 = kd["img_proj_weight"].astype(np.float32)
    w_txt_s2 = kd["txt_proj_weight"].astype(np.float32)
    alpha_opt = float(kd["alpha_image"]) if "alpha_image" in kd else 0.65

    res_10k = evaluate_suite(cat_10k, items, f_full, f_tta2_sym, base_txt, w_img_s1, w_txt_s1, w_img_s2, w_txt_s2, alpha_opt)
    res_500 = evaluate_suite(cat_500, items, f_full, f_tta2_sym, base_txt, w_img_s1, w_txt_s1, w_img_s2, w_txt_s2, alpha_opt)

    payload = {
        "catalog_10k": res_10k,
        "catalog_500": res_500,
        "diagnostics": {
            "num_queries": len(items),
            "catalog_10k_size": int(cat_10k.shape[0]),
            "catalog_500_size": int(cat_500.shape[0]),
            "mean_cosine_perturbed_vs_clean_1view": round(mean_cos_raw, 4),
            "mean_cosine_perturbed_vs_clean_tta2_sym": round(mean_cos_tta2_sym, 4),
            "mean_cosine_perturbed_vs_clean_tta3": round(mean_cos_tta3, 4),
            "hybrid_alpha_image": round(alpha_opt, 2),
            "elapsed_sec": round(time.time() - t0, 2),
        },
    }

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    print(f"\nCosine TB giữa ảnh chụp khó & ảnh gốc: 1-view={mean_cos_raw:.4f} -> TTA-2 đối xứng={mean_cos_tta2_sym:.4f}")
    for tag, suite in [("KHO 10.000 SAN PHAM", res_10k), ("KHO 500 SAN PHAM", res_500)]:
        print(f"\n=== {tag} ({suite['catalog_size']} vector) ===")
        print(f"{'Chế độ & Mốc đánh giá':<36} | {'Recall@1':<9} | {'Recall@5':<9} | {'Recall@10':<9} | {'MRR':<7} | {'Rank TB':<7}")
        print("-" * 90)
        for group_name, group in [("IMAGE", suite["image_search"]), ("TEXT", suite["text_search"]), ("HYBRID", suite["hybrid_search"])]:
            for k, val in group.items():
                ov = val["overall"]
                print(f"{group_name + ': ' + k:<36} | {ov['Recall@1']:>6.2f}%   | {ov['Recall@5']:>6.2f}%   | {ov['Recall@10']:>6.2f}%   | {ov['MRR']:.4f}  | {ov['avg_rank']:>5.2f}")
            print("-" * 90)

    print(f"Đã lưu kết quả tại: {OUT_JSON} (thời gian: {time.time() - t0:.2f}s)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Đánh giá 0% rò rỉ dữ liệu trên ảnh chụp thực tế.")
    parser.add_argument("--recompute", action="store_true", help="Mã hóa lại 500 ảnh truy vấn thay vì nạp cache.")
    args = parser.parse_args()
    run_benchmark(recompute=args.recompute)
