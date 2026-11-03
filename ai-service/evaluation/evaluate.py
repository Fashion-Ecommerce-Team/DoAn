"""
Script đánh giá toàn diện mô hình Fashion-CLIP trên bộ dữ liệu kiểm thử (Test Set 500 mẫu)
Các chỉ số đánh giá bao gồm:
1. Đánh giá truy xuất đa phương thức (Retrieval Metrics):
   - Recall@1, Recall@5, Recall@10, Recall@20
   - Precision@1, Precision@5, Precision@10
   - F1-Score@1, F1-Score@5, F1-Score@10
   - MRR (Mean Reciprocal Rank)
   Cho cả 2 chiều: Text-to-Image (T2I) và Image-to-Text (I2T)
2. Đánh giá phân loại Zero-Shot (Zero-Shot Classification Metrics):
   - Accuracy (Độ chính xác tổng thể)
   - Macro / Weighted Precision, Recall, F1-Score
   - Per-Class Precision, Recall, F1-Score (Apparel, Footwear, Accessories)
   - Confusion Matrix (Ma trận nhầm lẫn)
3. Đánh giá tính nhất quán danh mục ở Top-1 (Category-Consistency at Rank 1):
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

    metrics["Accuracy@1"] = metrics["Recall@1"]  # Top-1 accuracy tương đương Recall@1
    metrics["MRR"] = round(float(np.mean(1.0 / np.array(ranks))), 4)
    return metrics

def compute_category_consistency(similarity_matrix: np.ndarray, items: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Đo lường độ chính xác phân loại danh mục ở Top-1:
    Liệu sản phẩm ở vị trí số 1 có cùng danh mục với truy vấn hay không?
    """
    true_cats = [item["masterCategory"] for item in items]
    ranked_indices = np.argsort(-similarity_matrix, axis=1)
    
    # Dự đoán danh mục của truy vấn = danh mục của sản phẩm xếp hạng 1
    top1_indices = ranked_indices[:, 0]
    pred_cats = [items[idx]["masterCategory"] for idx in top1_indices]

    acc = accuracy_score(true_cats, pred_cats)
    precision_macro, recall_macro, f1_macro, _ = precision_recall_fscore_support(
        true_cats, pred_cats, labels=CATEGORY_LIST, average='macro', zero_division=0
    )
    precision_weighted, recall_weighted, f1_weighted, _ = precision_recall_fscore_support(
        true_cats, pred_cats, labels=CATEGORY_LIST, average='weighted', zero_division=0
    )
    
    # Chi tiết từng danh mục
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
    Đánh giá phân loại Zero-Shot trực tiếp từ Ảnh sang 3 danh mục thời trang lớn
    sử dụng mô hình Fashion-CLIP (Zero-Shot Image Classification).
    """
    true_cats = [item["masterCategory"] for item in items]
    
    # Ma trận tương đồng giữa 500 ảnh và 3 prompt danh mục (500 x 3)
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

def extract_features(model, processor, items: List[Dict[str, Any]], batch_size: int = 32, device: str = "cpu") -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Trích xuất vector đặc trưng L2-normalized cho Ảnh, Văn bản và Category Prompts.
    """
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

    # Lưu cache vector để vẽ biểu đồ và phân tích nhanh không cần chạy lại model
    np.savez_compressed(
        CACHE_EMBEDS,
        image_vectors=image_vectors,
        text_vectors=text_vectors,
        cat_vectors=cat_vectors
    )
    print(f"-> Đã lưu cache vector đặc trưng tại: {CACHE_EMBEDS}")

    return image_vectors, text_vectors, cat_vectors

def evaluate_subsets(sim_matrix: np.ndarray, items: List[Dict[str, Any]], categories: List[str]) -> Dict[str, Dict[str, float]]:
    cat_results = {}
    for cat in categories:
        indices = [i for i, item in enumerate(items) if item.get("masterCategory") == cat]
        if not indices:
            continue
        sub_sim = sim_matrix[indices, :]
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
        cat_results[cat] = cat_metrics

    return cat_results

def run_evaluation(model_name: str, dataset_path: str = DEFAULT_DATASET, batch_size: int = 32, use_cache: bool = True):
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print("=" * 70)
    print("   FASHION-CLIP MULTI-MODAL EVALUATION & BENCHMARK SUITE")
    print(f"   Model   : {model_name}")
    print(f"   Device  : {device.upper()}")
    print(f"   Dataset : {dataset_path}")
    print("=" * 70)

    if not os.path.exists(dataset_path):
        raise FileNotFoundError(f"Không tìm thấy file tập test: {dataset_path}")

    with open(dataset_path, "r", encoding="utf-8") as f:
        items = json.load(f)

    # 1. Tải cache vector nếu có sẵn, hoặc trích xuất mới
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

    # 2. Tính toán ma trận độ tương đồng Cosine
    print("\n2. Tính toán ma trận tương đồng Cosine...")
    sim_t2i = np.dot(text_vectors, image_vectors.T)
    sim_i2t = np.dot(image_vectors, text_vectors.T)

    # 3. Tính toán các chỉ số Retrieval tổng thể
    metrics_t2i = compute_retrieval_metrics(sim_t2i, [1, 5, 10, 20])
    metrics_i2t = compute_retrieval_metrics(sim_i2t, [1, 5, 10, 20])

    # 4. Tính toán phân tầng Retrieval theo Category
    t2i_by_cat = evaluate_subsets(sim_t2i, items, CATEGORY_LIST)
    i2t_by_cat = evaluate_subsets(sim_i2t, items, CATEGORY_LIST)

    # 5. Tính toán Phân loại Zero-Shot & Category Consistency
    print("3. Tính toán các chỉ số Phân loại Zero-Shot (Accuracy, F1-Score, Confusion Matrix)...")
    zero_shot_classification = compute_zero_shot_classification(image_vectors, cat_vectors, items)
    t2i_category_consistency = compute_category_consistency(sim_t2i, items)
    i2t_category_consistency = compute_category_consistency(sim_i2t, items)

    # 6. In bảng kết quả hoàn chỉnh ra màn hình
    print("\n" + "=" * 70)
    print("           KẾT QUẢ ĐÁNH GIÁ CHI TIẾT (FULL EVALUATION REPORT)")
    print("=" * 70)

    print("\n>>> BẢNG 1: HIỆU NĂNG TRUY XUẤT ĐA PHƯƠNG THỨC (RETRIEVAL METRICS)")
    print("-" * 70)
    print(f"{'Tác vụ (Task)':<25} | {'Acc@1 (R@1)':<11} | {'Recall@5':<10} | {'Recall@10':<10} | {'F1@1':<8} | {'MRR':<8}")
    print("-" * 70)
    print(f"{'Text-to-Image (T2I)':<25} | {metrics_t2i['Accuracy@1']*100:6.2f}%    | {metrics_t2i['Recall@5']*100:6.2f}%    | {metrics_t2i['Recall@10']*100:6.2f}%    | {metrics_t2i['F1@1']*100:6.2f}% | {metrics_t2i['MRR']:6.4f}")
    print(f"{'Image-to-Text (I2T)':<25} | {metrics_i2t['Accuracy@1']*100:6.2f}%    | {metrics_i2t['Recall@5']*100:6.2f}%    | {metrics_i2t['Recall@10']*100:6.2f}%    | {metrics_i2t['F1@1']*100:6.2f}% | {metrics_i2t['MRR']:6.4f}")
    print("-" * 70)

    print("\n>>> BẢNG 2: PHÂN LOẠI ZERO-SHOT TRÊN ẢNH (ZERO-SHOT CLASSIFICATION)")
    print("-" * 70)
    print(f"Tổng thể Accuracy : {zero_shot_classification['accuracy']*100:.2f}%")
    print(f"Macro F1-Score    : {zero_shot_classification['macro_f1']*100:.2f}% (Macro Precision: {zero_shot_classification['macro_precision']*100:.2f}%, Macro Recall: {zero_shot_classification['macro_recall']*100:.2f}%)")
    print(f"Weighted F1-Score : {zero_shot_classification['weighted_f1']*100:.2f}%")
    print("-" * 70)
    print(f"{'Danh mục (Category)':<20} | {'Mẫu (Support)':<14} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 70)
    for cat, stats in zero_shot_classification["by_category"].items():
        print(f"{cat:<20} | {stats['support']:<14} | {stats['precision']*100:6.2f}%    | {stats['recall']*100:6.2f}%    | {stats['f1_score']*100:6.2f}%")
    print("-" * 70)

    print("\n>>> BẢNG 3: ĐỘ NHẤT QUÁN DANH MỤC TOP-1 KHI TÌM KIẾM (CATEGORY-LEVEL CONSISTENCY)")
    print("-" * 70)
    print(f"Text-to-Image Top-1 Category Match Accuracy: {t2i_category_consistency['accuracy']*100:.2f}% | Macro F1: {t2i_category_consistency['macro_f1']*100:.2f}%")
    print(f"Image-to-Text Top-1 Category Match Accuracy: {i2t_category_consistency['accuracy']*100:.2f}% | Macro F1: {i2t_category_consistency['macro_f1']*100:.2f}%")
    print("-" * 70)

    # 7. Lưu cấu trúc JSON hoàn chỉnh
    full_output = {
        "model_name": model_name,
        "sample_size": len(items),
        "classes": CATEGORY_LIST,
        "retrieval": {
            "text_to_image": metrics_t2i,
            "image_to_text": metrics_i2t,
            "t2i_by_category": t2i_by_cat,
            "i2t_by_category": i2t_by_cat
        },
        "zero_shot_classification": zero_shot_classification,
        "category_consistency": {
            "text_to_image": t2i_category_consistency,
            "image_to_text": i2t_category_consistency
        }
    }

    with open(OUTPUT_RESULT, "w", encoding="utf-8") as f:
        json.dump(full_output, f, ensure_ascii=False, indent=2)

    print(f"\n[OK] Đã lưu kết quả hoàn chỉnh vào: {OUTPUT_RESULT}")
    print("=" * 70)

    return full_output

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Comprehensive Fashion-CLIP Benchmark")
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
