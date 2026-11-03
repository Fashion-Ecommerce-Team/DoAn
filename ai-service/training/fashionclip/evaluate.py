"""
Script đánh giá hiệu năng mô hình Fashion-CLIP trên bộ dữ liệu kiểm thử (Test Set)
Các chỉ số đánh giá: Recall@1, Recall@5, Recall@10, MRR (Mean Reciprocal Rank)
Chạy độc lập với app server:
    python evaluate.py --model_name patrickjohncyh/fashion-clip --batch_size 32
"""

import os
import sys
import json
import argparse
from typing import Dict, List, Any
from PIL import Image
import numpy as np
import torch
from transformers import CLIPModel, CLIPProcessor

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DATASET = os.path.join(SCRIPT_DIR, "data", "test_dataset.json")
OUTPUT_RESULT = os.path.join(SCRIPT_DIR, "data", "evaluation_results.json")

def compute_retrieval_metrics(similarity_matrix: np.ndarray, top_k_list: List[int] = [1, 5, 10]) -> Dict[str, float]:
    """
    Tính Recall@K và MRR từ ma trận độ tương đồng Cosine giữa Query và Gallery.
    similarity_matrix: shape (N_queries, N_gallery). Target đúng cho query thứ i nằm tại cột i.
    """
    num_queries = similarity_matrix.shape[0]
    ranks = []
    recalls = {f"Recall@{k}": 0 for k in top_k_list}

    ranked_indices = np.argsort(-similarity_matrix, axis=1)

    for i in range(num_queries):
        # Vị trí của target đúng (chỉ số i) trong danh sách xếp hạng
        rank_pos = np.where(ranked_indices[i] == i)[0]
        if len(rank_pos) > 0:
            rank = rank_pos[0] + 1
        else:
            rank = similarity_matrix.shape[1] + 1
        ranks.append(rank)

        for k in top_k_list:
            if rank <= k:
                recalls[f"Recall@{k}"] += 1

    metrics = {k: round(v / num_queries, 4) for k, v in recalls.items()}
    metrics["MRR"] = round(float(np.mean(1.0 / np.array(ranks))), 4)
    return metrics

def extract_embeddings_in_batches(model, processor, items: List[Dict[str, Any]], batch_size: int = 32, device: str = "cpu"):
    """
    Trích xuất vector đặc trưng chuẩn hóa L2 cho cả Ảnh và Văn bản theo từng batch.
    """
    all_image_embeds = []
    all_text_embeds = []
    total = len(items)

    print(f"-> Đang trích xuất vector đặc trưng cho {total} mẫu (batch_size={batch_size})...")

    for start_idx in range(0, total, batch_size):
        end_idx = min(start_idx + batch_size, total)
        batch_items = items[start_idx:end_idx]

        # 1. Đọc và tiền xử lý ảnh
        batch_images = []
        for item in batch_items:
            img_rel_path = item.get("local_image_path", "")
            img_full_path = os.path.join(SCRIPT_DIR, img_rel_path)
            try:
                img = Image.open(img_full_path).convert("RGB")
            except Exception as e:
                # Ảnh dự phòng nếu lỗi đọc
                img = Image.new("RGB", (224, 224), color=(128, 128, 128))
            batch_images.append(img)

        # 2. Tiền xử lý văn bản (productDisplayName)
        batch_texts = [item.get("search_query_title", item.get("productDisplayName", "")) for item in batch_items]

        # 3. Tính toán qua mô hình Fashion-CLIP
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

        print(f"   Đã xử lý: {end_idx}/{total} mẫu...")

    image_vectors = np.concatenate(all_image_embeds, axis=0)
    text_vectors = np.concatenate(all_text_embeds, axis=0)
    return image_vectors, text_vectors

def evaluate_subsets(sim_matrix: np.ndarray, items: List[Dict[str, Any]], categories: List[str]) -> Dict[str, Dict[str, float]]:
    """
    Đánh giá độ chính xác truy xuất phân tầng theo từng danh mục.
    """
    cat_results = {}
    for cat in categories:
        indices = [i for i, item in enumerate(items) if item.get("masterCategory") == cat]
        if not indices:
            continue
        # Trích xuất ma trận con (query trong danh mục, gallery = tất cả sản phẩm)
        sub_sim = sim_matrix[indices, :]
        
        # Trong sub_sim, với query k (tương ứng indices[k]), target đúng nằm tại cột indices[k]
        num_q = len(indices)
        ranks = []
        recalls = {"Recall@1": 0, "Recall@5": 0, "Recall@10": 0}
        ranked_indices = np.argsort(-sub_sim, axis=1)

        for k in range(num_q):
            true_col = indices[k]
            rank = np.where(ranked_indices[k] == true_col)[0][0] + 1
            ranks.append(rank)
            for top_k in [1, 5, 10]:
                if rank <= top_k:
                    recalls[f"Recall@{top_k}"] += 1

        cat_metrics = {k: round(v / num_q, 4) for k, v in recalls.items()}
        cat_metrics["MRR"] = round(float(np.mean(1.0 / np.array(ranks))), 4)
        cat_metrics["count"] = num_q
        cat_results[cat] = cat_metrics

    return cat_results

def run_evaluation(model_name: str, dataset_path: str = DEFAULT_DATASET, batch_size: int = 32):
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print("=" * 65)
    print(f"  FASHION-CLIP BENCHMARK & RETRIEVAL EVALUATION")
    print(f"  Model  : {model_name}")
    print(f"  Device : {device.upper()}")
    print(f"  Dataset: {dataset_path}")
    print("=" * 65)

    if not os.path.exists(dataset_path):
        raise FileNotFoundError(f"Không tìm thấy file tập test tại: {dataset_path}")

    with open(dataset_path, "r", encoding="utf-8") as f:
        items = json.load(f)

    print(f"\n1. Đã nạp thành công {len(items)} mẫu sản phẩm từ tập test.")
    
    # Nạp mô hình Fashion-CLIP
    print(f"2. Đang tải trọng số mô hình: {model_name}...")
    model = CLIPModel.from_pretrained(model_name).to(device)
    processor = CLIPProcessor.from_pretrained(model_name)
    model.eval()

    # Trích xuất vector đặc trưng
    image_vectors, text_vectors = extract_embeddings_in_batches(
        model=model,
        processor=processor,
        items=items,
        batch_size=batch_size,
        device=device
    )

    print("\n3. Tính toán ma trận độ tương đồng Cosine...")
    # T2I: Query là Text (500x512) @ Gallery là Image (512x500) -> 500x500
    sim_t2i = np.dot(text_vectors, image_vectors.T)
    # I2T: Query là Image (500x512) @ Gallery là Text (512x500) -> 500x500
    sim_i2t = np.dot(image_vectors, text_vectors.T)

    # 4. Tính toán chỉ số tổng thể
    metrics_t2i = compute_retrieval_metrics(sim_t2i, [1, 5, 10])
    metrics_i2t = compute_retrieval_metrics(sim_i2t, [1, 5, 10])

    # 5. Phân tầng theo danh mục
    categories = ["Apparel", "Footwear", "Accessories"]
    t2i_by_cat = evaluate_subsets(sim_t2i, items, categories)
    i2t_by_cat = evaluate_subsets(sim_i2t, items, categories)

    # 6. Hiển thị báo cáo kết quả
    print("\n" + "=" * 65)
    print("           KẾT QUẢ ĐÁNH GIÁ CHI TIẾT (RETRIEVAL METRICS)")
    print("=" * 65)

    print("\n>>> BẢNG 1: TỔNG QUAN HIỆU NĂNG TOÀN BỘ TẬP DỮ LIỆU (N = 500)")
    print("-" * 65)
    print(f"{'Task / Chỉ số':<30} | {'Recall@1':<10} | {'Recall@5':<10} | {'Recall@10':<10} | {'MRR':<8}")
    print("-" * 65)
    print(f"{'Text-to-Image (Tìm ảnh từ text)':<30} | {metrics_t2i['Recall@1']*100:6.2f}%    | {metrics_t2i['Recall@5']*100:6.2f}%    | {metrics_t2i['Recall@10']*100:6.2f}%    | {metrics_t2i['MRR']:6.4f}")
    print(f"{'Image-to-Text (Tìm mô tả từ ảnh)':<30} | {metrics_i2t['Recall@1']*100:6.2f}%    | {metrics_i2t['Recall@5']*100:6.2f}%    | {metrics_i2t['Recall@10']*100:6.2f}%    | {metrics_i2t['MRR']:6.4f}")
    print("-" * 65)

    print("\n>>> BẢNG 2: HIỆU NĂNG TEXT-TO-IMAGE CHI TIẾT THEO DANH MỤC")
    print("-" * 65)
    print(f"{'Danh mục (Category)':<20} | {'Số mẫu':<8} | {'Recall@1':<10} | {'Recall@5':<10} | {'Recall@10':<10} | {'MRR':<8}")
    print("-" * 65)
    for cat, res in t2i_by_cat.items():
        print(f"{cat:<20} | {res['count']:<8} | {res['Recall@1']*100:6.2f}%    | {res['Recall@5']*100:6.2f}%    | {res['Recall@10']*100:6.2f}%    | {res['MRR']:6.4f}")
    print("-" * 65)

    print("\n>>> BẢNG 3: HIỆU NĂNG IMAGE-TO-TEXT CHI TIẾT THEO DANH MỤC")
    print("-" * 65)
    for cat, res in i2t_by_cat.items():
        print(f"{cat:<20} | {res['count']:<8} | {res['Recall@1']*100:6.2f}%    | {res['Recall@5']*100:6.2f}%    | {res['Recall@10']*100:6.2f}%    | {res['MRR']:6.4f}")
    print("-" * 65)

    # 7. Lưu kết quả ra file JSON
    full_output = {
        "model_name": model_name,
        "sample_size": len(items),
        "overall": {
            "text_to_image": metrics_t2i,
            "image_to_text": metrics_i2t
        },
        "by_category": {
            "text_to_image": t2i_by_cat,
            "image_to_text": i2t_by_cat
        }
    }
    with open(OUTPUT_RESULT, "w", encoding="utf-8") as f:
        json.dump(full_output, f, ensure_ascii=False, indent=2)

    print(f"\n[OK] Đã lưu kết quả chi tiết phục vụ báo cáo ĐATN tại:")
    print(f"     {OUTPUT_RESULT}")
    print("=" * 65)

    return full_output

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Evaluate Fashion-CLIP Retrieval on Myntra Test Set")
    parser.add_argument("--model_name", type=str, default="patrickjohncyh/fashion-clip", help="Tên hoặc đường dẫn model Fashion-CLIP")
    parser.add_argument("--dataset_path", type=str, default=DEFAULT_DATASET, help="Đường dẫn tới file test_dataset.json")
    parser.add_argument("--batch_size", type=int, default=32, help="Kích thước batch khi xử lý hình ảnh và văn bản")
    args = parser.parse_args()

    run_evaluation(
        model_name=args.model_name,
        dataset_path=args.dataset_path,
        batch_size=args.batch_size
    )
