# Fashion-CLIP Evaluation & Benchmark Suite

Thư mục chuyên biệt phục vụ kiểm thử, đánh giá và trực quan hóa hiệu năng của mô hình **Fashion-CLIP** (`patrickjohncyh/fashion-clip`) trên tập dữ liệu thời trang thực tế (500 mẫu kiểm thử chuẩn hóa).

---

## 1. Cấu Trúc Thư Mục

```
ai-service/evaluation/
├── data/
│   ├── test_dataset.json                  # 500 mẫu kiểm thử (Apparel, Footwear, Accessories)
│   ├── evaluation_results.json            # Kết quả benchmark chi tiết dạng JSON
│   ├── test_embeddings.npz                # Cache vector embedding 512 chiều (git-ignored)
│   ├── test_images/                       # Thư mục ảnh tải về cục bộ (git-ignored)
│   ├── styles.csv                         # Dữ liệu gốc Myntra (git-ignored)
│   └── images.csv                         # Link ảnh CDN Myntra (git-ignored)
├── reports/
│   ├── retrieval_benchmark_comparison.png # Biểu đồ so sánh Recall@K và MRR giữa 3 phương thức
│   ├── category_benchmark.png             # Biểu đồ Recall@1 theo từng danh mục
│   ├── alpha_weight_sensitivity.png       # Đồ thị độ nhạy trọng số Alpha (0.0 -> 1.0)
│   └── cmc_curve.png                      # Đường cong tích lũy độ chính xác (CMC Curve K=1..20)
├── build_test_set.py                      # Script lấy mẫu phân tầng và tải ảnh
├── extract_data.py                        # Script giải nén data.zip
├── evaluate.py                            # Script chuẩn hóa đánh giá (Recall@1, Recall@5, Recall@10, MRR)
├── visualize.py                           # Script kết xuất 4 biểu đồ vector 300 DPI
└── README.md
```

---

## 2. Hướng Dẫn Thực Thi

### Bước 1: Chạy đánh giá mô hình
```bash
python evaluate.py
```

### Bước 2: Xuất bộ biểu đồ trực quan hóa
```bash
python visualize.py
```
Toàn bộ biểu đồ định dạng 300 DPI sẽ được lưu vào thư mục `reports/`.

---

## 3. Bảng Kết Quả Chuẩn Hóa Quốc Tế (N = 500)

| Phương thức tìm kiếm | Recall@1 (Top-1) | Recall@5 (Hàng đầu) | Recall@10 (Trang đầu) | MRR (Mean Reciprocal Rank) |
| :--- | :---: | :---: | :---: | :---: |
| **1. Văn bản (Text Search)** | 60.60% | 91.80% | 97.40% | 0.7362 |
| **2. Hình ảnh (Image Search)** | 41.40% | 68.00% | 78.60% | 0.5388 |
| **3. Kết hợp (Hybrid Search $\alpha = 0.60$)** | **84.80%** | **98.40%** | **99.60%** | **0.9073** |
| *Mức cải thiện của Hybrid Search* | *+24.20%* | *+6.60%* | *+2.20%* | *+0.1711* |
