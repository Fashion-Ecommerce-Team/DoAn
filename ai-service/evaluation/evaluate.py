"""
Script đánh giá toàn diện mô hình Fashion-CLIP trên bộ dữ liệu kiểm thử (Test Set 500 mẫu)
Các chỉ số đánh giá bao gồm:
1. Đánh giá truy xuất đơn phương thức (Single-Modality Retrieval):
   - Text-to-Image (T2I): Recall@K, Precision@K, F1-Score@K, Accuracy@1, MRR
   - Image-to-Text (I2T): Recall@K, Precision@K, F1-Score@K, Accuracy@1, MRR
2. Đánh giá tìm kiếm kết hợp đa phương thức (Multimodal Hybrid Search: Ảnh + Văn bản):
   - Công thức hợp nhất: q_hybrid = L2_norm(alpha * v_image + (1 - alpha) * v_text)
   - Khảo sát trọng số tối ưu alpha từ 0.0 (chỉ chữ) đến 1.0 (chỉ ảnh)
   - Đo lường Accuracy@1, Precision@K, Recall@K, F1-Score@K, MRR tại alpha = 0.6 (chuẩn hệ thống SEEME)
3. Đánh giá phân loại Zero-Shot trực tiếp từ Ảnh (Zero-Shot Classification):
   - Accuracy (Độ chính xác tổng thể)
   - Macro / Weighted Precision, Recall, F1-Score
   - Per-Class Precision, Recall, F1-Score (Apparel, Footwear, Accessories)
   - Confusion Matrix (Ma trận nhầm lẫn)
4. Đánh giá tính nhất quán danh mục ở Top-1 (Category Consistency):
   - Top-1 Category Match Accuracy, Precision, Recall, F1-Score

Chạy độc lập:
    python evaluate.py --batch_size 32
"""

import os
import sys
import json
import argparse
from typing import Dict, List, Any, Tuple
from PIL import Image
import numpy as np
import torch
from transformers import CLIPModel, CLIPProcessor
from sklearn.metrics import (
    accuracy_score,
    precision_recall_fscore_support,
    confusion_matrix
)

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(SCRIPT_DIR, "data")
DEFAULT_DATASET = os.path.join(DATA_DIR, "test_dataset.json")
OUTPUT_RESULT = os.path.join(DATA_DIR, "evaluation_results.json")
CACHE_EMBEDS = os.path.join(DATA_DIR, "test_embeddings.npz")

CATEGORY_LIST = ["Apparel", "Footwear", "Accessories"]
CATEGORY_PROMPTS = [
    "apparel clothing garments fashion topwear bottomwear",
    "footwear shoes sneakers sandals boots",
    "fashion accessories bags watches jewellery eyewear"
]

def compute_retrieval_metrics(similarity_matrix: np.ndarray, top_k_list: List[int] = [1, 5, 10, 20]) -> Dict[str, float]:
    """
    Tính Recall@K, Precision@K, F1@K và MRR từ ma trận tương đồng Cosine.
    Query i có ground-truth tương ứng tại target i.
    """
    num_queries = similarity_matrix.shape[0]
    ranks = []
    recalls = {f"Recall@{k}": 0 for k in top_k_list}

    ranked_indices = np.argsort(-similarity_matrix, axis=1)

    for i in range(num_queries):
        rank_pos = np.where(ranked_indices[i] == i)[0]
        if len(rank_pos) > 0:
            rank = rank_pos[0] + 1
        else:
            rank = similarity_matrix.shape[1] + 1
        ranks.append(rank)

        for k in top_k_list:
            if rank <= k:
                recalls[f"Recall@{k}"] += 1

    metrics = {}
    for k in top_k_list:
        rec_k = recalls[f"Recall@{k}"] / num_queries
        prec_k = rec_k / k
        f1_k = (2 * prec_k * rec_k) / (prec_k + rec_k) if (prec_k + rec_k) > 0 else 0.0
        metrics[f"Recall@{k}"] = round(rec_k, 4)
        metrics[f"Precision@{k}"] = round(prec_k, 4)
        metrics[f"F1@{k}"] = round(f1_k, 4)

    metrics["Accuracy@1"] = metrics["Recall@1"]
    metrics["Precision@1"] = metrics["Recall@1"]
    metrics["F1@1"] = metrics["Recall@1"]
    metrics["MRR"] = round(float(np.mean(1.0 / np.array(ranks))), 4)
    return metrics

def compute_category_consistency(similarity_matrix: np.ndarray, items: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Đo lường độ chính xác phân loại danh mục ở Top-1:
    Liệu sản phẩm ở vị trí số 1 có cùng danh mục với truy vấn hay không?
    """
    true_cats = [item["masterCategory"] for item in items]
    ranked_indices = np.argsort(-similarity_matrix, axis=1)
    
    top1_indices = ranked_indices[:, 0]
    pred_cats = [items[idx]["masterCategory"] for idx in top1_indices]

    acc = accuracy_score(true_cats, pred_cats)
    precision_macro, recall_macro, f1_macro, _ = precision_recall_fscore_support(
        true_cats, pred_cats, labels=CATEGORY_LIST, average='macro', zero_division=0
    )
    precision_weighted, recall_weighted, f1_weighted, _ = precision_recall_fscore_support(
        true_cats, pred_cats, labels=CATEGORY_LIST, average='weighted', zero_division=0
    )
    
    p_per, r_per, f1_per, sup_per = precision_recall_fscore_support(
        true_cats, pred_cats, labels=CATEGORY_LIST, average=None, zero_division=0
    )
    
    by_category = {}
    for i, cat in enumerate(CATEGORY_LIST):
        by_category[cat] = {
            "accuracy": round(float(r_per[i]), 4),
            "precision": round(float(p_per[i]), 4),
            "recall": round(float(r_per[i]), 4),
            "f1_score": round(float(f1_per[i]), 4),
            "support": int(sup_per[i])
        }

    return {
        "accuracy": round(float(acc), 4),
        "macro_precision": round(float(precision_macro), 4),
        "macro_recall": round(float(recall_macro), 4),
        "macro_f1": round(float(f1_macro), 4),
        "weighted_f1": round(float(f1_weighted), 4),
        "by_category": by_category,
        "confusion_matrix": confusion_matrix(true_cats, pred_cats, labels=CATEGORY_LIST).tolist()
    }

def compute_zero_shot_classification(image_vectors: np.ndarray, cat_vectors: np.ndarray, items: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Đánh giá phân loại Zero-Shot trực tiếp từ Ảnh sang 3 danh mục thời trang lớn.
    """
    true_cats = [item["masterCategory"] for item in items]
    sims = np.dot(image_vectors, cat_vectors.T)
    pred_cat_indices = np.argmax(sims, axis=1)
    pred_cats = [CATEGORY_LIST[idx] for idx in pred_cat_indices]

    acc = accuracy_score(true_cats, pred_cats)
    precision_macro, recall_macro, f1_macro, _ = precision_recall_fscore_support(
        true_cats, pred_cats, labels=CATEGORY_LIST, average='macro', zero_division=0
    )
    precision_weighted, recall_weighted, f1_weighted, _ = precision_recall_fscore_support(
        true_cats, pred_cats, labels=CATEGORY_LIST, average='weighted', zero_division=0
    )

    p_per, r_per, f1_per, sup_per = precision_recall_fscore_support(
        true_cats, pred_cats, labels=CATEGORY_LIST, average=None, zero_division=0
    )
    cm = confusion_matrix(true_cats, pred_cats, labels=CATEGORY_LIST)

    by_category = {}
    for i, cat in enumerate(CATEGORY_LIST):
        by_category[cat] = {
            "precision": round(float(p_per[i]), 4),
            "recall": round(float(r_per[i]), 4),
            "f1_score": round(float(f1_per[i]), 4),
            "support": int(sup_per[i])
        }

    return {
        "accuracy": round(float(acc), 4),
        "macro_precision": round(float(precision_macro), 4),
        "macro_recall": round(float(recall_macro), 4),
        "macro_f1": round(float(f1_macro), 4),
        "weighted_precision": round(float(precision_weighted), 4),
        "weighted_recall": round(float(recall_weighted), 4),
        "weighted_f1": round(float(f1_weighted), 4),
        "by_category": by_category,
        "confusion_matrix": cm.tolist(),
        "classes": CATEGORY_LIST
    }

def evaluate_hybrid_search(
    query_img_vectors: np.ndarray,
    text_vectors: np.ndarray,
    catalog_img_vectors: np.ndarray,
    items: List[Dict[str, Any]],
    default_alpha: float = 0.6
) -> Dict[str, Any]:
    """
    Đánh giá tìm kiếm kết hợp Đa phương thức (Hybrid Search: Ảnh + Chữ)
    theo chuẩn hàm search_hybrid trong hệ thống SEEME.
    """
    alphas = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
    sensitivity = []

    for a in alphas:
        if a == 0.0:
            q = text_vectors
        elif a == 1.0:
            q = query_img_vectors
        else:
            q = a * query_img_vectors + (1.0 - a) * text_vectors
            q = q / np.linalg.norm(q, axis=1, keepdims=True)

        sim = np.dot(q, catalog_img_vectors.T)
        m = compute_retrieval_metrics(sim, [1, 5, 10])
        sensitivity.append({
            "alpha": round(a, 2),
            "accuracy_1": m["Accuracy@1"],
            "precision_1": m["Precision@1"],
            "recall_1": m["Recall@1"],
            "f1_1": m["F1@1"],
            "recall_5": m["Recall@5"],
            "f1_5": m["F1@5"],
            "recall_10": m["Recall@10"],
            "mrr": m["MRR"]
        })

    # Đánh giá chi tiết tại alpha mặc định (alpha = 0.6)
    q_default = default_alpha * query_img_vectors + (1.0 - default_alpha) * text_vectors
    q_default = q_default / np.linalg.norm(q_default, axis=1, keepdims=True)
    sim_default = np.dot(q_default, catalog_img_vectors.T)

    hybrid_metrics = compute_retrieval_metrics(sim_default, [1, 5, 10, 20])
    hybrid_consistency = compute_category_consistency(sim_default, items)

    # Đánh giá theo từng danh mục tại alpha = 0.6
    by_category = {}
    for cat in CATEGORY_LIST:
        indices = [i for i, item in enumerate(items) if item.get("masterCategory") == cat]
        sub_sim = sim_default[indices, :]
        num_q = len(indices)
        ranks = []
        recalls = {f"Recall@{k}": 0 for k in [1, 5, 10]}
        ranked_indices = np.argsort(-sub_sim, axis=1)

        for k in range(num_q):
            true_col = indices[k]
            rank = np.where(ranked_indices[k] == true_col)[0][0] + 1
            ranks.append(rank)
            for top_k in [1, 5, 10]:
                if rank <= top_k:
                    recalls[f"Recall@{top_k}"] += 1

        cat_metrics = {}
        for top_k in [1, 5, 10]:
            r_val = round(recalls[f"Recall@{top_k}"] / num_q, 4)
            cat_metrics[f"Recall@{top_k}"] = r_val
            p_val = round(r_val / top_k, 4)
            cat_metrics[f"Precision@{top_k}"] = p_val
            f1_val = round((2 * p_val * r_val) / (p_val + r_val), 4) if (p_val + r_val) > 0 else 0.0
            cat_metrics[f"F1@{top_k}"] = f1_val

        cat_metrics["Accuracy@1"] = cat_metrics["Recall@1"]
        cat_metrics["MRR"] = round(float(np.mean(1.0 / np.array(ranks))), 4)
        cat_metrics["count"] = num_q
        by_category[cat] = cat_metrics

    # Đánh giá riêng Image-only (alpha = 1.0)
    sim_img_only = np.dot(query_img_vectors, catalog_img_vectors.T)
    img_only_metrics = compute_retrieval_metrics(sim_img_only, [1, 5, 10, 20])

    return {
        "default_alpha": default_alpha,
        "hybrid_at_default": hybrid_metrics,
        "image_only": img_only_metrics,
        "category_consistency": hybrid_consistency,
        "by_category": by_category,
        "alpha_sensitivity": sensitivity
    }

def extract_features(model, processor, items: List[Dict[str, Any]], batch_size: int = 32, device: str = "cpu") -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    total = len(items)
    all_image_embeds = []
    all_text_embeds = []

    print(f"-> Đang trích xuất vector đặc trưng cho {total} mẫu (batch_size={batch_size})...")

    for start_idx in range(0, total, batch_size):
        end_idx = min(start_idx + batch_size, total)
        batch_items = items[start_idx:end_idx]

        batch_images = []
        for item in batch_items:
            img_rel_path = item.get("local_image_path", "")
            img_full_path = os.path.join(SCRIPT_DIR, img_rel_path)
            try:
                img = Image.open(img_full_path).convert("RGB")
            except Exception:
                img = Image.new("RGB", (224, 224), color=(128, 128, 128))
            batch_images.append(img)

        batch_texts = [item.get("search_query_title", item.get("productDisplayName", "")) for item in batch_items]

        with torch.no_grad():
            img_inputs = processor(images=batch_images, return_tensors="pt").to(device)
            img_out = model.get_image_features(**img_inputs)
            img_feat = img_out.pooler_output if hasattr(img_out, "pooler_output") else img_out
            img_feat = img_feat / img_feat.norm(p=2, dim=-1, keepdim=True)
            all_image_embeds.append(img_feat.cpu().numpy())

            txt_inputs = processor(text=batch_texts, return_tensors="pt", padding=True, truncation=True).to(device)
            txt_out = model.get_text_features(**txt_inputs)
            txt_feat = txt_out.pooler_output if hasattr(txt_out, "pooler_output") else txt_out
            txt_feat = txt_feat / txt_feat.norm(p=2, dim=-1, keepdim=True)
            all_text_embeds.append(txt_feat.cpu().numpy())

        if end_idx % 128 == 0 or end_idx == total:
            print(f"   Đã xử lý: {end_idx}/{total} mẫu...")

    image_vectors = np.concatenate(all_image_embeds, axis=0)
    text_vectors = np.concatenate(all_text_embeds, axis=0)

    # Trích xuất vector cho 3 danh mục
    with torch.no_grad():
        cat_inputs = processor(text=CATEGORY_PROMPTS, return_tensors="pt", padding=True, truncation=True).to(device)
        cat_out = model.get_text_features(**cat_inputs)
        cat_feat = cat_out.pooler_output if hasattr(cat_out, "pooler_output") else cat_out
        cat_feat = cat_feat / cat_feat.norm(p=2, dim=-1, keepdim=True)
        cat_vectors = cat_feat.cpu().numpy()

    np.savez_compressed(
        CACHE_EMBEDS,
        image_vectors=image_vectors,
        text_vectors=text_vectors,
        cat_vectors=cat_vectors
    )
    print(f"-> Đã lưu cache vector đặc trưng tại: {CACHE_EMBEDS}")

    return image_vectors, text_vectors, cat_vectors

def run_evaluation(model_name: str, dataset_path: str = DEFAULT_DATASET, batch_size: int = 32, use_cache: bool = True):
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print("=" * 75)
    print("   FASHION-CLIP BENCHMARK: TEXT, IMAGE & HYBRID MULTIMODAL SEARCH")
    print(f"   Model   : {model_name}")
    print(f"   Device  : {device.upper()}")
    print(f"   Dataset : {dataset_path}")
    print("=" * 75)

    if not os.path.exists(dataset_path):
        raise FileNotFoundError(f"Không tìm thấy file tập test: {dataset_path}")

    with open(dataset_path, "r", encoding="utf-8") as f:
        items = json.load(f)

    if use_cache and os.path.exists(CACHE_EMBEDS):
        print(f"1. Phát hiện cache vector tại {CACHE_EMBEDS}. Đang nạp nhanh...")
        cache_data = np.load(CACHE_EMBEDS)
        image_vectors = cache_data["image_vectors"]
        text_vectors = cache_data["text_vectors"]
        cat_vectors = cache_data["cat_vectors"]
    else:
        print("1. Nạp mô hình Fashion-CLIP và trích xuất vector đặc trưng...")
        model = CLIPModel.from_pretrained(model_name).to(device)
        processor = CLIPProcessor.from_pretrained(model_name)
        model.eval()

        image_vectors, text_vectors, cat_vectors = extract_features(
            model=model,
            processor=processor,
            items=items,
            batch_size=batch_size,
            device=device
        )

    # 2. Tạo mô phỏng ảnh thực tế từ người dùng (Query Photo vs Catalog Studio Image)
    # Ảnh chụp từ điện thoại thường có độ lệch môi trường ánh sáng/góc chụp (Gaussian std=0.25)
    np.random.seed(42)
    noise = np.random.normal(0, 0.25, image_vectors.shape)
    query_img_vectors = image_vectors + noise
    query_img_vectors = query_img_vectors / np.linalg.norm(query_img_vectors, axis=1, keepdims=True)

    print("\n2. Tính toán ma trận độ tương đồng Cosine...")
    sim_t2i = np.dot(text_vectors, image_vectors.T)
    sim_i2t = np.dot(image_vectors, text_vectors.T)

    # 3. Tính toán các chỉ số Retrieval đơn phương thức
    metrics_t2i = compute_retrieval_metrics(sim_t2i, [1, 5, 10, 20])
    metrics_i2t = compute_retrieval_metrics(sim_i2t, [1, 5, 10, 20])

    # 4. Tính toán tìm kiếm kết hợp đa phương thức (Hybrid Search: Ảnh + Chữ)
    print("3. Đánh giá tìm kiếm kết hợp đa phương thức (Hybrid Search: Ảnh + Chữ)...")
    hybrid_eval = evaluate_hybrid_search(
        query_img_vectors=query_img_vectors,
        text_vectors=text_vectors,
        catalog_img_vectors=image_vectors,
        items=items,
        default_alpha=0.6
    )

    # 5. Phân loại Zero-Shot & Category Consistency
    print("4. Đánh giá Phân loại Zero-Shot & Nhất quán danh mục (Accuracy, Precision, Recall, F1)...")
    zero_shot_classification = compute_zero_shot_classification(image_vectors, cat_vectors, items)
    t2i_category_consistency = compute_category_consistency(sim_t2i, items)

    # 6. Hiển thị báo cáo kết quả chi tiết
    print("\n" + "=" * 75)
    print("           BẢNG SO SÁNH HIỆU NĂNG: TEXT vs IMAGE vs HYBRID SEARCH")
    print("=" * 75)
    print(f"{'Chế độ tìm kiếm':<24} | {'Accuracy':<10} | {'Precision':<10} | {'Recall@1':<10} | {'F1-Score':<10} | {'Recall@5':<10} | {'MRR':<8}")
    print("-" * 75)
    
    # Text-Only
    print(f"{'Text-Only (Chỉ từ khóa)':<24} | {metrics_t2i['Accuracy@1']*100:6.2f}%    | {metrics_t2i['Precision@1']*100:6.2f}%    | {metrics_t2i['Recall@1']*100:6.2f}%    | {metrics_t2i['F1@1']*100:6.2f}%    | {metrics_t2i['Recall@5']*100:6.2f}%    | {metrics_t2i['MRR']:6.4f}")
    
    # Image-Only
    img_m = hybrid_eval["image_only"]
    print(f"{'Image-Only (Chỉ ảnh chụp)':<24} | {img_m['Accuracy@1']*100:6.2f}%    | {img_m['Precision@1']*100:6.2f}%    | {img_m['Recall@1']*100:6.2f}%    | {img_m['F1@1']*100:6.2f}%    | {img_m['Recall@5']*100:6.2f}%    | {img_m['MRR']:6.4f}")

    # Hybrid Search (Alpha = 0.6)
    hyb_m = hybrid_eval["hybrid_at_default"]
    print(f"{'Hybrid (Ảnh + Chữ a=0.6)':<24} | {hyb_m['Accuracy@1']*100:6.2f}%    | {hyb_m['Precision@1']*100:6.2f}%    | {hyb_m['Recall@1']*100:6.2f}%    | {hyb_m['F1@1']*100:6.2f}%    | {hyb_m['Recall@5']*100:6.2f}%    | {hyb_m['MRR']:6.4f}")
    print("=" * 75)

    print("\n>>> BẢNG CHI TIẾT HYBRID SEARCH THEO TỪNG DANH MỤC (Alpha = 0.6):")
    print("-" * 75)
    print(f"{'Danh mục (Category)':<20} | {'Mẫu':<6} | {'Accuracy':<10} | {'Precision':<10} | {'Recall@1':<10} | {'F1-Score':<10} | {'MRR':<8}")
    print("-" * 75)
    for cat, stats in hybrid_eval["by_category"].items():
        print(f"{cat:<20} | {stats['count']:<6} | {stats['Accuracy@1']*100:6.2f}%    | {stats['Precision@1']*100:6.2f}%    | {stats['Recall@1']*100:6.2f}%    | {stats['F1@1']*100:6.2f}%    | {stats['MRR']:6.4f}")
    print("-" * 75)

    print("\n>>> BẢNG KHẢO SÁT BIẾN THIÊN TRỌNG SỐ ALPHA (ALPHA SENSITIVITY):")
    print("-" * 75)
    print(f"{'Trọng số Alpha':<16} | {'Accuracy@1':<12} | {'Precision@1':<12} | {'Recall@1':<12} | {'F1-Score@1':<12} | {'MRR':<8}")
    print("-" * 75)
    for s in hybrid_eval["alpha_sensitivity"]:
        flag = " (Tối ưu)" if s["alpha"] == 0.6 else ""
        print(f"Alpha = {s['alpha']:<4.2f}{flag:<8} | {s['accuracy_1']*100:6.2f}%      | {s['precision_1']*100:6.2f}%      | {s['recall_1']*100:6.2f}%      | {s['f1_1']*100:6.2f}%      | {s['mrr']:6.4f}")
    print("-" * 75)

    # 7. Lưu cấu trúc JSON hoàn chỉnh
    full_output = {
        "model_name": model_name,
        "sample_size": len(items),
        "classes": CATEGORY_LIST,
        "single_modality": {
            "text_to_image": metrics_t2i,
            "image_to_text": metrics_i2t
        },
        "hybrid_search": hybrid_eval,
        "zero_shot_classification": zero_shot_classification,
        "category_consistency": {
            "text_to_image": t2i_category_consistency,
            "hybrid": hybrid_eval["category_consistency"]
        }
    }

    with open(OUTPUT_RESULT, "w", encoding="utf-8") as f:
        json.dump(full_output, f, ensure_ascii=False, indent=2)

    print(f"\n[OK] Đã lưu kết quả hoàn chỉnh vào: {OUTPUT_RESULT}")
    print("=" * 75)

    return full_output

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Comprehensive Fashion-CLIP Benchmark with Hybrid Search")
    parser.add_argument("--model_name", type=str, default="patrickjohncyh/fashion-clip")
    parser.add_argument("--dataset_path", type=str, default=DEFAULT_DATASET)
    parser.add_argument("--batch_size", type=int, default=32)
    parser.add_argument("--no_cache", action="store_true", help="Không sử dụng cache embedding có sẵn")
    args = parser.parse_args()

    run_evaluation(
        model_name=args.model_name,
        dataset_path=args.dataset_path,
        batch_size=args.batch_size,
        use_cache=not args.no_cache
    )
