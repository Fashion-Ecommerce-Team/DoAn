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
│   ├── retrieval_metrics.png      # Biểu đồ so sánh Recall@K và MRR
│   ├── classification_metrics.png # Biểu đồ Precision, Recall, F1-Score theo danh mục
│   ├── confusion_matrix.png       # Ma trận nhầm lẫn (Confusion Matrix)
│   └── cmc_curve.png              # Đường cong tích lũy độ chính xác (CMC Curve)
├── build_test_set.py              # Script lấy mẫu phân tầng và tải ảnh
├── extract_data.py                # Script giải nén data.zip
├── evaluate.py                    # Script đánh giá đa phương thức (Recall@K, F1, Acc)
├── visualize.py                   # Script kết xuất biểu đồ độ phân giải cao 300 DPI
└── README.md
```

---

## 2. Hướng Dẫn Thực Thi

### Bước 1: Tạo tập test (nếu làm lại từ đầu)
```bash
python build_test_set.py
```

### Bước 2: Chạy đánh giá toàn diện mô hình
```bash
# Sử dụng cache vector (nhanh ~ 2 giây):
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

- **Độ chính xác phân loại Zero-Shot (Accuracy):** `96.60%`
- **Macro F1-Score:** `96.09%` | **Weighted F1-Score:** `96.54%`
- **Độ nhất quán danh mục Top-1 khi tìm kiếm:** `100.00%`
- **Text-to-Image Top-1 (Recall@1 / Acc@1):** `60.60%` | **F1@1:** `60.60%`
- **Text-to-Image Top-5 (Recall@5):** `91.80%`
- **Text-to-Image Top-10 (Recall@10):** `97.40%`
- **MRR (Mean Reciprocal Rank):** `0.7362`
