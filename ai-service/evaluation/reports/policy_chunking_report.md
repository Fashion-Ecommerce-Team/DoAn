# Báo cáo Thực nghiệm So sánh Thông số Chunking (Policy RAG)

- **Mô hình Embedding**: `bkai-foundation-models/vietnamese-bi-encoder` (768 chiều, `max_length = 256` tokens)
- **Thuật toán cắt đoạn**: Sliding window theo từ khoảng trắng (`TextChunkerUtil.java`)
- **Tập tài liệu kiểm thử**: 2 tài liệu chính sách (`chinh_sach_doi_tra.pdf` — 578 từ, `chinh_sach_giao_hang.pdf` — 599 từ; tổng 1.177 từ)
- **Tập truy vấn đánh giá**: 30 câu hỏi tiếng Việt có gán nhãn thông tin đáp án chuẩn (15 câu Đổi trả, 15 câu Giao hàng)

---

## 1. Bảng tổng hợp các chỉ số đánh giá

### Bảng 1A: Chỉ số chất lượng truy xuất (Retrieval Quality)

| Cấu hình `(chunk_size, overlap)` | Recall@1 (%) | Recall@3 (%) | Recall@5 (%) | **MRR** | Doc Acc@1 (%) | Top-1 Đủ ý (%) | Top-3 Đủ ý (%) | Cosine TB (Top-1 đúng) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `(100, 15)` | **73.33%** | 83.33% | 86.67% | 0.7861 | **96.67%** | **79.44%** | 95.56% | **0.5021** |
| `(150, 25)` | 63.33% | 83.33% | 83.33% | 0.7319 | 93.33% | 71.39% | 92.78% | 0.4602 |
| **`(200, 35)` (Đề xuất)** | 70.00% | **90.00%** | **93.33%** | **0.8067** | **96.67%** | 79.17% | **96.11%** | 0.4677 |
| `(200, 70)` | 66.67% | **90.00%** | 90.00% | 0.7762 | 93.33% | 74.33% | 95.00% | 0.4541 |

### Bảng 1B: Chỉ số cấu trúc, ngưỡng Token BKAI & Chi phí tài nguyên

| Cấu hình `(chunk_size, overlap)` | Tỷ lệ Overlap (%) | Tổng số Chunk | Hệ số trùng lặp | Avg Tokens | Max Tokens | Chunk > 256 tokens | Thời gian Embed (ms) | Dung lượng Vector (KB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `(100, 15)` | 15.0% | 14 | **1.15x** | 123.5 | 139 | 0 / 14 (0.0%) | 2359.6 | 42.0 |
| `(150, 25)` | 16.7% | 10 | 1.17x | 176.3 | 207 | 0 / 10 (0.0%) | 2509.6 | 30.0 |
| **`(200, 35)` (Đề xuất)** | **17.5%** | **8** | 1.18x | **218.5** | 268 | 2 / 8 (25.0%, dư tối đa 12 tok) | 2181.0 | **24.0** |
| `(200, 70)` | 35.0% | 9 | 1.42x | 234.8 | 268 | 2 / 9 (22.2%, dư tối đa 12 tok) | **2149.4** | 27.0 |

---

## 2. Kết luận lựa chọn cấu hình `(200, 35)`

1. **Đạt chất lượng truy xuất tổng thể cao nhất**: dẫn đầu về **MRR (0.8067)**, **Recall@3 (90.00%)**, **Recall@5 (93.33%)**, **Doc Accuracy@1 (96.67%)** và **Top-3 Completeness (96.11%)** — phù hợp trực tiếp với pipeline RAG lấy Top-3/Top-5 đoạn đưa vào LLM.
2. **Tối ưu tài nguyên lưu trữ nhất**: chỉ sinh **8 chunks (24 KB)** — giảm **42.9%** số vector so với `(100, 15)` (14 chunks) và **20%** so với `(150, 25)` (10 chunks), giữ hệ số trùng lặp ở mức thấp (**1.18x**).
3. **Hiệu quả hơn `(200, 70)`**: khi tăng overlap từ 35 lên 70 từ (35%), độ trùng lặp tăng vọt lên **1.42x** nhưng **Recall@1 giảm 3.33%** và **MRR giảm 0.0305** do nhiễu chéo ngữ nghĩa giữa các chunk liền kề.
4. **Phù hợp cửa sổ ngữ cảnh BKAI (`max_length = 256`)**: độ dài trung bình **218.5 tokens** (~85% trần 256). Một số ít đoạn nhiều số/ký hiệu đạt 268 tokens (dư nhẹ 12 tokens) — có thể cải tiến ở giai đoạn sau bằng cắt đoạn theo token của tokenizer thay vì số từ.

![Biểu đồ so sánh 4 cấu hình chunking](./policy_chunking_comparison.png)
