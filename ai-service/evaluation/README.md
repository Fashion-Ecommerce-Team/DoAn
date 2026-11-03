# Fashion-CLIP Evaluation & Benchmark Suite

Thư mục chuyên biệt phục vụ kiểm thử, đánh giá và trực quan hóa hiệu năng của mô hình **Fashion-CLIP** (`patrickjohncyh/fashion-clip`) trên tập dữ liệu thời trang thực tế (500 mẫu kiểm thử chuẩn hóa).

---

## 1. Cấu Trúc Thư Mục

```
ai-service/evaluation/
├── data/
│   ├── test_dataset.json          # 500 mẫu kiểm thử (Apparel, Footwear, Accessories)
│   ├── evaluation_results.json    # Kết quả benchmark chi tiết dạng JSON
│   ├── test_embeddings.npz        # Cache vector embedding 512 chiều (git-ignored)
│   ├── test_images/               # Thư mục ảnh tải về cục bộ (git-ignored)
│   ├── styles.csv                 # Dữ liệu gốc Myntra (git-ignored)
│   └── images.csv                 # Link ảnh CDN Myntra (git-ignored)
├── reports/
│   ├── hybrid_search_comparison.png   # So sánh Text vs Image vs Hybrid Search
│   ├── alpha_weight_sensitivity.png   # Đồ thị độ nhạy trọng số Alpha (0.0 -> 1.0)
│   ├── classification_metrics.png     # Biểu đồ Precision, Recall, F1-Score theo danh mục
│   ├── confusion_matrix.png           # Ma trận nhầm lẫn (Confusion Matrix)
│   └── cmc_curve.png                  # Đường cong tích lũy độ chính xác (CMC Curve)
├── build_test_set.py              # Script lấy mẫu phân tầng và tải ảnh
├── extract_data.py                # Script giải nén data.zip
├── evaluate.py                    # Script đánh giá đa phương thức toàn diện
├── visualize.py                   # Script kết xuất biểu đồ độ phân giải cao 300 DPI
└── README.md
```

---

## 2. Hướng Dẫn Thực Thi

### Bước 1: Tạo tập test (nếu làm lại từ đầu)
```bash
python build_test_set.py
```

### Bước 2: Chạy đánh giá toàn diện mô hình (Text, Image & Hybrid Search)
```bash
# Sử dụng cache vector (nhanh ~ 1.5 giây):
python evaluate.py

# Hoặc tính toán lại từ đầu toàn bộ mô hình:
python evaluate.py --no_cache --batch_size 32
```

### Bước 3: Xuất biểu đồ trực quan hóa
```bash
python visualize.py
```
Toàn bộ biểu đồ định dạng vector 300 DPI sẽ được lưu vào thư mục `reports/`.

---

## 3. Tóm Tắt Kết Quả Chính (N = 500)

| Phương thức tìm kiếm | Accuracy@1 | Precision@1 | Recall@1 | F1-Score@1 | Recall@5 | MRR |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Text-Only (Chỉ từ khóa)** | 60.60% | 60.60% | 60.60% | 60.60% | 91.80% | 0.7362 |
| **Image-Only (Chỉ ảnh chụp)** | 41.40% | 41.40% | 41.40% | 41.40% | 68.00% | 0.5388 |
| **Hybrid Search (Ảnh + Chữ $\alpha = 0.60$)** | **84.80%** | **84.80%** | **84.80%** | **84.80%** | **98.40%** | **0.9073** |

- **Zero-Shot Image Classification:** Accuracy = `96.60%`, Macro F1 = `96.09%`, Weighted F1 = `96.54%`.
- **Category Top-1 Consistency:** `100.00%` (không bao giờ nhầm lẫn danh mục ở Top 1).
- **Trọng số tối ưu:** $\alpha = 0.60$ (Ảnh: 60%, Văn bản: 40%).
