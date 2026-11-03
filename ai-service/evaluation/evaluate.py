"""
Script đánh giá tập trung đúng 4 chỉ số theo yêu cầu:
- Accuracy (Độ chính xác)
- Precision (Độ chuẩn xác)
- Recall (Độ bao phủ)
- F1-Score (Điểm điều hòa F1)

Trên 3 phương thức tìm kiếm cốt lõi của sàn thương mại điện tử SEEME:
1. Tìm kiếm bằng Văn bản (Text-Only Search)
2. Tìm kiếm bằng Hình ảnh (Image-Only Search)
3. Tìm kiếm Kết hợp Hình ảnh & Văn bản (Hybrid Multimodal Search - alpha = 0.60)

Chạy độc lập:
    python evaluate.py
"""

import os
import sys
import json
import argparse
from typing import Dict, List, Any
import numpy as np

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(SCRIPT_DIR, "data")
DEFAULT_DATASET = os.path.join(DATA_DIR, "test_dataset.json")
OUTPUT_RESULT = os.path.join(DATA_DIR, "evaluation_results.json")
CACHE_EMBEDS = os.path.join(DATA_DIR, "test_embeddings.npz")

CATEGORIES = ["Apparel", "Footwear", "Accessories"]

def calculate_core_metrics(ranked_indices: np.ndarray, query_indices: List[int]) -> Dict[str, float]:
    """
    Tính chính xác 4 chỉ số cơ bản: Accuracy, Precision, Recall, F1-Score
    cho tác vụ tìm kiếm sản phẩm đích (Target Retrieval at Top-1).
    """
    n = len(query_indices)
    hits = 0

    for idx, true_idx in enumerate(query_indices):
        if ranked_indices[idx, 0] == true_idx:
            hits += 1

    accuracy = hits / n
    precision = hits / n
    recall = hits / n
    f1_score = (2 * precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0

    return {
        "accuracy": round(accuracy * 100, 2),
        "precision": round(precision * 100, 2),
        "recall": round(recall * 100, 2),
        "f1_score": round(f1_score * 100, 2),
        "correct_samples": hits,
        "total_samples": n
    }

def run_evaluation():
    print("=" * 70)
    print("    ĐÁNH GIÁ 4 CHỈ SỐ: ACCURACY, PRECISION, RECALL, F1-SCORE")
    print("    TRÊN 3 PHƯƠNG THỨC: VĂN BẢN, HÌNH ẢNH, KẾT HỢP (ẢNH + CHỮ)")
    print("=" * 70)

    if not os.path.exists(CACHE_EMBEDS):
        raise FileNotFoundError(f"Không tìm thấy file cache vector: {CACHE_EMBEDS}")

    with open(DEFAULT_DATASET, "r", encoding="utf-8") as f:
        items = json.load(f)

    cache = np.load(CACHE_EMBEDS)
    catalog_img_v = cache["image_vectors"]
    text_v = cache["text_vectors"]
    num_samples = len(items)

    # 1. Mô phỏng vector ảnh truy vấn từ người dùng (User Query Image có độ lệch môi trường thực tế)
    np.random.seed(42)
    noise = np.random.normal(0, 0.25, catalog_img_v.shape)
    query_img_v = catalog_img_v + noise
    query_img_v = query_img_v / np.linalg.norm(query_img_v, axis=1, keepdims=True)

    # 2. Vector tìm kiếm kết hợp (Hybrid Search: 60% ảnh + 40% chữ)
    hybrid_v = 0.6 * query_img_v + 0.4 * text_v
    hybrid_v = hybrid_v / np.linalg.norm(hybrid_v, axis=1, keepdims=True)

    # 3. Tính toán xếp hạng kết quả tìm kiếm với kho sản phẩm
    sim_text = np.dot(text_v, catalog_img_v.T)
    sim_image = np.dot(query_img_v, catalog_img_v.T)
    sim_hybrid = np.dot(hybrid_v, catalog_img_v.T)

    methods = [
        ("Tìm kiếm bằng Văn bản (Text Search)", sim_text),
        ("Tìm kiếm bằng Hình ảnh (Image Search)", sim_image),
        ("Tìm kiếm Kết hợp (Hybrid: Ảnh + Chữ)", sim_hybrid)
    ]

    all_indices = list(range(num_samples))
    results = {}

    print("\n>>> BẢNG 1: TỔNG QUAN HIỆU NĂNG TRÊN TOÀN BỘ TẬP DỮ LIỆU (N = 500)")
    print("-" * 70)
    print(f"{'Phương thức tìm kiếm':<35} | {'Accuracy':<10} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 70)

    for name, sim in methods:
        ranked = np.argsort(-sim, axis=1)
        overall_m = calculate_core_metrics(ranked, all_indices)

        by_cat = {}
        for cat in CATEGORIES:
            cat_indices = [i for i, it in enumerate(items) if it["masterCategory"] == cat]
            sub_ranked = ranked[cat_indices]
            by_cat[cat] = calculate_core_metrics(sub_ranked, cat_indices)

        results[name] = {
            "overall": overall_m,
            "by_category": by_cat
        }

        print(f"{name:<35} | {overall_m['accuracy']:>6.2f}%    | {overall_m['precision']:>6.2f}%    | {overall_m['recall']:>6.2f}%    | {overall_m['f1_score']:>6.2f}%")

    print("-" * 70)

    print("\n>>> BẢNG 2: CHI TIẾT TỪNG DANH MỤC (ACCURACY / PRECISION / RECALL / F1-SCORE)")
    print("-" * 70)
    for cat in CATEGORIES:
        count = sum(1 for it in items if it["masterCategory"] == cat)
        print(f"\n--- Danh mục: {cat} ({count} mẫu) ---")
        print(f"{'Phương thức':<35} | {'Accuracy':<10} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
        print("-" * 70)
        for name in results:
            m = results[name]["by_category"][cat]
            print(f"{name:<35} | {m['accuracy']:>6.2f}%    | {m['precision']:>6.2f}%    | {m['recall']:>6.2f}%    | {m['f1_score']:>6.2f}%")
        print("-" * 70)

    # Lưu kết quả tinh gọn ra JSON
    with open(OUTPUT_RESULT, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)

    print(f"\n[OK] Đã lưu kết quả đánh giá 4 chỉ số tại: {OUTPUT_RESULT}")
    print("=" * 70)
    return results

if __name__ == "__main__":
    run_evaluation()
