r"""
Benchmark & phân tích so sánh các cấu hình (chunk_size, overlap) cho Policy RAG
sử dụng đúng thuật toán TextChunkerUtil.java và mô hình bkai-foundation-models/vietnamese-bi-encoder.

So sánh 4 cấu hình:
  - (100, 15)
  - (150, 25)
  - (200, 35)
  - (200, 70)

Chạy:
  cd ai-service
  .\venv\Scripts\python.exe evaluation/evaluate_policy_chunking.py
"""

import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np

# Đảm bảo import được app.* từ ai-service
AI_SERVICE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(AI_SERVICE_DIR))

from app.bkai.model import BkaiBiEncoderModel  # noqa: E402
from pypdf import PdfReader  # noqa: E402

POLICIES_DIR = AI_SERVICE_DIR / "app" / "rag" / "data" / "policies"
REPORTS_DIR = AI_SERVICE_DIR / "evaluation" / "reports"
REPORTS_DIR.mkdir(parents=True, exist_ok=True)

CONFIGS: List[Tuple[int, int]] = [
    (100, 15),
    (150, 25),
    (200, 35),
    (200, 70),
]

# Tập 30 câu hỏi kiểm thử thực tế trên 2 tài liệu chính sách (Đổi trả & Giao hàng)
# Mỗi câu có:
#   - doc_id: tài liệu chứa đáp án
#   - query: câu hỏi tự nhiên của khách hàng
#   - required_facts: danh sách các cụm thông tin BẮT BUỘC phải cùng xuất hiện trong chunk
#     (mỗi phần tử là tuple các biến thể chấp nhận được — OR bên trong, AND giữa các phần tử)
EVAL_QUERIES = [
    # --- CHÍNH SÁCH ĐỔI TRẢ (15 câu) ---
    {
        "id": "R01",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Tôi có thể gửi yêu cầu đổi size hoặc trả hàng trong bao nhiêu ngày sau khi nhận hàng?",
        "required_facts": [("07 ngày", "7 ngày"), ("giao thành công",)],
    },
    {
        "id": "R02",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Ngày giao hàng để tính thời hạn đổi trả được xác định dựa vào đâu?",
        "required_facts": [("trạng thái vận chuyển",), ("biên bản bàn giao",)],
    },
    {
        "id": "R03",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Sản phẩm cần đáp ứng những điều kiện gì để được chấp nhận đổi trả?",
        "required_facts": [("nguyên tem",), ("chưa giặt",), ("chưa sử dụng",), ("mã đơn hàng",)],
    },
    {
        "id": "R04",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Nếu shop giao sai hàng hoặc sản phẩm bị lỗi thì tôi cần cung cấp bằng chứng gì?",
        "required_facts": [("lỗi do cửa hàng", "giao sai hàng"), ("ảnh hoặc video",)],
    },
    {
        "id": "R05",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Sản phẩm đã giặt hoặc đã sử dụng có được đổi trả do đổi ý không?",
        "required_facts": [("không hỗ trợ đổi trả",), ("đã sử dụng",), ("đã giặt",)],
    },
    {
        "id": "R06",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Hàng thanh lý ghi không đổi trả thì có ngoại lệ nào được hỗ trợ không?",
        "required_facts": [("thanh lý",), ("không đổi trả",), ("trừ trường hợp sản phẩm bị lỗi", "bị lỗi hoặc giao sai")],
    },
    {
        "id": "R07",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Quy trình yêu cầu đổi trả gồm mấy bước và shop phản hồi kiểm tra ban đầu mất bao lâu?",
        "required_facts": [("bước 1",), ("bước 2",), ("02 ngày làm việc",), ("bước 4",), ("03 ngày làm việc",)],
    },
    {
        "id": "R08",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Sau khi cửa hàng nhận lại hàng hoàn thì mất tối đa mấy ngày để kiểm tra thực tế và báo kết quả?",
        "required_facts": [("kiểm tra thực tế",), ("03 ngày làm việc",)],
    },
    {
        "id": "R09",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Phí vận chuyển đổi trả ai chịu nếu giao sai màu sai size so với khách tự đổi do nhầm size?",
        "required_facts": [("cửa hàng chịu phí",), ("nhầm size",), ("hai chiều",)],
    },
    {
        "id": "R10",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Nếu tôi chọn nhầm size muốn đổi sang size khác thì ai trả phí ship?",
        "required_facts": [("nhầm size",), ("khách hàng chịu phí vận chuyển hai chiều", "phí vận chuyển hai chiều")],
    },
    {
        "id": "R11",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Thời gian hoàn tiền sau khi hàng trả đạt điều kiện là bao lâu?",
        "required_facts": [("hoàn tiền",), ("07 ngày làm việc",)],
    },
    {
        "id": "R12",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Đơn thanh toán COD hoặc VietQR khi trả hàng sẽ được hoàn tiền bằng hình thức nào?",
        "required_facts": [("cod",), ("vietqr",), ("chuyển khoản ngân hàng",)],
    },
    {
        "id": "R13",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Nếu tôi muốn đổi size nhưng mẫu đó hết hàng trong kho thì cửa hàng xử lý thế nào?",
        "required_facts": [("tồn kho",), ("đổi mẫu khác hoặc hoàn tiền",)],
    },
    {
        "id": "R14",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Muốn gửi yêu cầu đổi trả thì liên hệ qua kênh nào và cần lưu ý gì về thông tin liên hệ?",
        "required_facts": [("liên hệ/hỗ trợ",), ("mã đơn hàng",), ("công bố chính thức",)],
    },
    {
        "id": "R15",
        "doc_id": "chinh_sach_doi_tra",
        "query": "Từ lúc gửi yêu cầu đổi trả đến lúc nhận tiền hoàn lại, các mốc thời gian kiểm tra ban đầu, kiểm tra thực tế và hoàn tiền như thế nào?",
        "required_facts": [("02 ngày làm việc",), ("03 ngày làm việc",), ("07 ngày làm việc",)],
    },

    # --- CHÍNH SÁCH GIAO HÀNG (15 câu) ---
    {
        "id": "S01",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Cửa hàng có giao hàng toàn quốc hay ra vùng hải đảo, vùng sâu không?",
        "required_facts": [("phạm vi việt nam",), ("hải đảo",), ("xác nhận riêng",)],
    },
    {
        "id": "S02",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Thời gian xác nhận và xử lý đơn hàng trước khi bàn giao vận chuyển là bao lâu?",
        "required_facts": [("01–02 ngày làm việc", "01-02 ngày làm việc"), ("không tính ngày nghỉ",)],
    },
    {
        "id": "S03",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Giao hàng nội thành thành phố lớn và các tỉnh khác mất dự kiến bao nhiêu ngày?",
        "required_facts": [("01–03 ngày làm việc", "01-03 ngày làm việc"), ("03–07 ngày làm việc", "03-07 ngày làm việc")],
    },
    {
        "id": "S04",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Những yếu tố nào có thể làm thời gian giao hàng bị chậm so với dự kiến?",
        "required_facts": [("thời tiết",), ("cao điểm mua sắm",)],
    },
    {
        "id": "S05",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Đơn hàng bao nhiêu tiền thì được miễn phí vận chuyển, dưới mức đó phí ship là bao nhiêu?",
        "required_facts": [("500.000",), ("miễn phí vận chuyển",), ("30.000",)],
    },
    {
        "id": "S06",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Phí vận chuyển cuối cùng được xác nhận ở bước nào khi đặt hàng?",
        "required_facts": [("bước thanh toán",), ("tuyến giao hàng đặc biệt",)],
    },
    {
        "id": "S07",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Shop hỗ trợ những phương thức thanh toán nào và lưu ý gì khi chuyển khoản VietQR?",
        "required_facts": [("cod",), ("vietqr",), ("đúng nội dung và số tiền",)],
    },
    {
        "id": "S08",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Tôi có thể xem trạng thái đơn hàng ở đâu và vì sao trạng thái vận đơn đôi khi cập nhật chậm?",
        "required_facts": [("tài khoản trên website",), ("đơn vị vận chuyển cung cấp",), ("cập nhật trễ",)],
    },
    {
        "id": "S09",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Khi nhận hàng cần kiểm tra gì và nếu thấy bao bì rách hoặc thiếu hàng thì phải làm sao?",
        "required_facts": [("bao bì rách",), ("thiếu hàng",), ("ghi nhận hình ảnh",), ("chính sách đổi trả",)],
    },
    {
        "id": "S10",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Nếu shipper không liên hệ được hoặc sai địa chỉ dẫn đến giao thất bại nhiều lần thì xử lý ra sao?",
        "required_facts": [("hoàn về",), ("giao thất bại",), ("phí phát sinh",)],
    },
    {
        "id": "S11",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Cung cấp sai địa chỉ giao hàng gây phát sinh chi phí thì ai phải chịu?",
        "required_facts": [("sai địa chỉ",), ("khách hàng chịu",)],
    },
    {
        "id": "S12",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Tôi muốn đổi địa chỉ giao hàng hoặc hủy đơn thì cần yêu cầu vào thời điểm nào?",
        "required_facts": [("trước khi đơn được bàn giao vận chuyển",), ("phát sinh phí",)],
    },
    {
        "id": "S13",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Khi có thắc mắc về phí giao hoặc tình trạng đơn hàng thì tôi liên hệ ở đâu và cần cung cấp gì?",
        "required_facts": [("liên hệ/hỗ trợ",), ("mã đơn hàng",)],
    },
    {
        "id": "S14",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Tổng thời gian từ lúc đặt đơn, xử lý đơn đến khi giao tới khu vực tỉnh khác là bao lâu?",
        "required_facts": [("01–02 ngày làm việc", "01-02 ngày làm việc"), ("03–07 ngày làm việc", "03-07 ngày làm việc")],
    },
    {
        "id": "S15",
        "doc_id": "chinh_sach_giao_hang",
        "query": "Mức miễn phí ship và các phương thức thanh toán COD/VietQR được quy định thế nào?",
        "required_facts": [("500.000",), ("30.000",), ("cod",), ("vietqr",)],
    },
]


def load_policy_texts() -> Dict[str, str]:
    docs: Dict[str, str] = {}
    for pdf_path in sorted(POLICIES_DIR.glob("*.pdf")):
        reader = PdfReader(str(pdf_path))
        pages = [page.extract_text() or "" for page in reader.pages]
        raw = "\n".join(pages)
        # Làm sạch giống TextExtractorUtil.cleanText
        cleaned = re.sub(r"[ \t]+", " ", raw)
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
        docs[pdf_path.stem] = cleaned
    return docs


def chunk_text_java_equivalent(full_text: str, chunk_size_words: int, overlap_words: int) -> List[Dict]:
    """Tái hiện chính xác thuật toán cắt theo từ của TextChunkerUtil.java."""
    if not full_text or not full_text.strip():
        return []
    tokens = [(m.start(), m.end()) for m in re.finditer(r"\S+", full_text)]
    if not tokens:
        return []

    result = []
    idx = 0
    start_tok = 0
    step = chunk_size_words - overlap_words

    while start_tok < len(tokens):
        end_tok = min(start_tok + chunk_size_words, len(tokens))
        char_start = tokens[start_tok][0]
        char_end = tokens[end_tok - 1][1]
        chunk_str = full_text[char_start:char_end].strip()
        result.append({
            "chunk_index": idx,
            "text": chunk_str,
            "char_start": char_start,
            "char_end": char_end,
            "word_count": end_tok - start_tok,
        })
        idx += 1
        if end_tok >= len(tokens):
            break
        start_tok += step
    return result


def normalize_for_match(s: str) -> str:
    return re.sub(r"\s+", " ", s.lower().replace("–", "-").replace("—", "-")).strip()


def fact_coverage(chunk_text: str, required_facts: List[Tuple[str, ...]]) -> float:
    norm = normalize_for_match(chunk_text)
    matched = 0
    for variants in required_facts:
        if any(normalize_for_match(v) in norm for v in variants):
            matched += 1
    return matched / len(required_facts) if required_facts else 0.0


def evaluate_config(
    model: BkaiBiEncoderModel,
    docs: Dict[str, str],
    query_embeddings: np.ndarray,
    chunk_size: int,
    overlap: int,
) -> Dict:
    all_chunks = []
    total_source_words = 0

    for doc_id, text in docs.items():
        total_source_words += len(re.findall(r"\S+", text))
        chunks = chunk_text_java_equivalent(text, chunk_size, overlap)
        for c in chunks:
            c["doc_id"] = doc_id
            all_chunks.append(c)

    chunk_texts = [c["text"] for c in all_chunks]

    # Đo độ dài token thật bằng BKAI tokenizer (không truncate để thấy bao nhiêu chunk vượt 256)
    model._load_model()
    raw_token_lens = [
        len(model._tokenizer.encode(t, truncation=False, add_special_tokens=True))
        for t in chunk_texts
    ]
    truncated_chunks = sum(1 for n in raw_token_lens if n > 256)
    truncation_rate = (truncated_chunks / len(raw_token_lens)) * 100.0 if raw_token_lens else 0.0
    overflow_tokens = sum(max(0, n - 256) for n in raw_token_lens)

    # Đo thời gian batch embedding toàn bộ chunks bằng BKAI Bi-Encoder
    t0 = time.perf_counter()
    chunk_vecs = np.array(model.embed_texts(chunk_texts), dtype=np.float32)
    embed_ms = (time.perf_counter() - t0) * 1000.0

    # Tính cosine similarity (vectors đã L2-normalize sẵn trong BkaiBiEncoderModel)
    t_q0 = time.perf_counter()
    sim_matrix = query_embeddings @ chunk_vecs.T  # shape: (num_queries, num_chunks)
    query_ms = (time.perf_counter() - t_q0) * 1000.0

    hits_at_1 = 0
    hits_at_3 = 0
    hits_at_5 = 0
    mrr_sum = 0.0
    top1_completeness_list = []
    best3_completeness_list = []
    top1_sim_correct = []
    doc_acc_at_1 = 0

    per_query_details = []

    for qi, q in enumerate(EVAL_QUERIES):
        scores = sim_matrix[qi]
        ranked_indices = np.argsort(-scores)

        # Kiểm tra độ chính xác tài liệu ở Top-1
        top1_chunk = all_chunks[ranked_indices[0]]
        if top1_chunk["doc_id"] == q["doc_id"]:
            doc_acc_at_1 += 1

        # Tính độ phủ thông tin (fact completeness) của từng chunk
        top1_cov = (
            fact_coverage(top1_chunk["text"], q["required_facts"])
            if top1_chunk["doc_id"] == q["doc_id"]
            else 0.0
        )
        top1_completeness_list.append(top1_cov)

        # Độ phủ gộp trên top-3 chunks cùng tài liệu
        top3_texts = " ".join(
            all_chunks[idx]["text"]
            for idx in ranked_indices[:3]
            if all_chunks[idx]["doc_id"] == q["doc_id"]
        )
        best3_completeness_list.append(fact_coverage(top3_texts, q["required_facts"]))

        # Tìm hạng đầu tiên của chunk chứa ĐẦY ĐỦ 100% thông tin cần thiết (full hit)
        first_hit_rank = None
        for rank, idx in enumerate(ranked_indices, start=1):
            c = all_chunks[idx]
            if c["doc_id"] == q["doc_id"] and fact_coverage(c["text"], q["required_facts"]) == 1.0:
                first_hit_rank = rank
                break

        if first_hit_rank is not None:
            mrr_sum += 1.0 / first_hit_rank
            if first_hit_rank == 1:
                hits_at_1 += 1
                top1_sim_correct.append(float(scores[ranked_indices[0]]))
            if first_hit_rank <= 3:
                hits_at_3 += 1
            if first_hit_rank <= 5:
                hits_at_5 += 1

        per_query_details.append({
            "id": q["id"],
            "first_hit_rank": first_hit_rank,
            "top1_completeness": round(top1_cov, 3),
            "top1_score": round(float(scores[ranked_indices[0]]), 4),
        })

    n_q = len(EVAL_QUERIES)
    total_chunk_words = sum(c["word_count"] for c in all_chunks)
    redundancy_ratio = total_chunk_words / total_source_words if total_source_words else 1.0
    vector_kb = (len(all_chunks) * 768 * 4) / 1024.0  # float32 768d

    return {
        "config": f"({chunk_size}, {overlap})",
        "chunk_size_words": chunk_size,
        "overlap_words": overlap,
        "overlap_pct": round((overlap / chunk_size) * 100.0, 1),
        "total_chunks": len(all_chunks),
        "redundancy_ratio": round(redundancy_ratio, 3),
        "avg_tokens": round(float(np.mean(raw_token_lens)), 1),
        "max_tokens": int(max(raw_token_lens)),
        "truncated_chunks": truncated_chunks,
        "truncation_rate_pct": round(truncation_rate, 1),
        "overflow_tokens": overflow_tokens,
        "recall_at_1_pct": round((hits_at_1 / n_q) * 100.0, 2),
        "recall_at_3_pct": round((hits_at_3 / n_q) * 100.0, 2),
        "recall_at_5_pct": round((hits_at_5 / n_q) * 100.0, 2),
        "mrr": round(mrr_sum / n_q, 4),
        "doc_accuracy_at_1_pct": round((doc_acc_at_1 / n_q) * 100.0, 2),
        "top1_completeness_pct": round(float(np.mean(top1_completeness_list)) * 100.0, 2),
        "top3_completeness_pct": round(float(np.mean(best3_completeness_list)) * 100.0, 2),
        "avg_top1_cosine_hit": round(float(np.mean(top1_sim_correct)), 4) if top1_sim_correct else 0.0,
        "embed_time_ms": round(embed_ms, 1),
        "query_time_ms": round(query_ms, 3),
        "vector_storage_kb": round(vector_kb, 2),
        "per_query": per_query_details,
    }


def save_chart(results: List[Dict], out_path: Path):
    try:
        import matplotlib.pyplot as plt
    except ImportError:
        print("Matplotlib chưa được cài, bỏ qua xuất biểu đồ PNG.")
        return

    labels = [r["config"] for r in results]
    x = np.arange(len(labels))

    fig, axes = plt.subplots(1, 3, figsize=(16, 4.8), dpi=160)
    fig.suptitle(
        "So sánh hiệu năng các cấu hình (chunk_size, overlap) trên BKAI Bi-Encoder (768d, max_length=256)",
        fontsize=12,
        fontweight="bold",
        y=1.02,
    )

    # Panel 1: Recall@1, Recall@3, Top-1 Completeness (%)
    w = 0.25
    ax = axes[0]
    r1 = [r["recall_at_1_pct"] for r in results]
    r3 = [r["recall_at_3_pct"] for r in results]
    c1 = [r["top1_completeness_pct"] for r in results]
    b1 = ax.bar(x - w, r1, width=w, label="Recall@1 (%)", color="#0099FF")
    b2 = ax.bar(x, r3, width=w, label="Recall@3 (%)", color="#10b981")
    b3 = ax.bar(x + w, c1, width=w, label="Top-1 Completeness (%)", color="#6366f1")
    ax.set_title("Độ chính xác & Đầy đủ ngữ cảnh", fontsize=10, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontweight="bold")
    ax.set_ylim(0, 115)
    ax.set_ylabel("%")
    ax.grid(axis="y", linestyle="--", alpha=0.4)
    ax.legend(fontsize=8, loc="lower right")
    for bars in (b1, b2, b3):
        for bar in bars:
            h = bar.get_height()
            ax.text(bar.get_x() + bar.get_width() / 2, h + 1.5, f"{h:.0f}", ha="center", va="bottom", fontsize=7.5)

    # Panel 2: MRR & Max/Avg Tokens vs 256 limit
    ax = axes[1]
    mrr_vals = [r["mrr"] * 100 for r in results]
    colors = ["#94a3b8", "#38bdf8", "#0099FF", "#f59e0b"]
    bars = ax.bar(x, mrr_vals, width=0.5, color=colors)
    ax.set_title("MRR × 100 (Chất lượng xếp hạng)", fontsize=10, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontweight="bold")
    ax.set_ylim(0, 110)
    ax.set_ylabel("MRR × 100")
    ax.grid(axis="y", linestyle="--", alpha=0.4)
    for bar, r in zip(bars, results):
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width() / 2, h + 1.5, f"{r['mrr']:.3f}", ha="center", va="bottom", fontsize=8.5, fontweight="bold")

    # Panel 3: Chi phí lưu trữ (Số chunk) & Hệ số trùng lặp (Redundancy)
    ax = axes[2]
    chunk_counts = [r["total_chunks"] for r in results]
    redundancies = [r["redundancy_ratio"] for r in results]
    bars = ax.bar(x, chunk_counts, width=0.48, color="#0ea5e9", alpha=0.85, label="Số lượng Chunk")
    ax.set_title("Chi phí lưu trữ & Trùng lặp (Redundancy)", fontsize=10, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontweight="bold")
    ax.set_ylabel("Tổng số Chunk", color="#0284c7")
    ax.set_ylim(0, max(chunk_counts) * 1.35)
    ax.grid(axis="y", linestyle="--", alpha=0.4)
    for bar in bars:
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width() / 2, h + 0.3, f"{int(h)}", ha="center", va="bottom", fontsize=8.5, fontweight="bold", color="#0369a1")

    ax2 = ax.twinx()
    ax2.plot(x, redundancies, color="#ef4444", marker="o", linewidth=2, label="Hệ số trùng lặp (x)")
    ax2.set_ylabel("Hệ số trùng lặp (lần)", color="#dc2626")
    ax2.set_ylim(0.9, max(redundancies) * 1.2)
    for xi, rv in zip(x, redundancies):
        ax2.text(xi, rv + 0.03, f"{rv:.2f}x", ha="center", va="bottom", fontsize=8, color="#dc2626", fontweight="bold")

    plt.tight_layout()
    plt.savefig(out_path, bbox_inches="tight")
    plt.close()
    print(f"Đã lưu biểu đồ: {out_path}")


def main():
    docs = load_policy_texts()
    print(f"Đã nạp {len(docs)} tài liệu chính sách:")
    for doc_id, text in docs.items():
        wc = len(re.findall(r"\S+", text))
        print(f"  - {doc_id}: {wc} từ, {len(text)} ký tự")

    model = BkaiBiEncoderModel()
    # Warm-up model 1 lần để đo thời gian embed giữa các cấu hình công bằng
    print("Đang nạp và warm-up mô hình BKAI Bi-Encoder...")
    model.embed_text("Khởi động mô hình BKAI")

    query_texts = [q["query"] for q in EVAL_QUERIES]
    query_embeddings = np.array(model.embed_texts(query_texts), dtype=np.float32)

    results = []
    for chunk_size, overlap in CONFIGS:
        res = evaluate_config(model, docs, query_embeddings, chunk_size, overlap)
        results.append(res)

    print("\n=== BẢNG KẾT QUẢ SO SÁNH CÁC CẤU HÌNH (CHUNK_SIZE, OVERLAP) ===")
    header = (
        f"{'Cấu hình':<11} | {'Chunks':>6} | {'Trùng lặp':>9} | {'Avg/Max Tok':>11} | "
        f"{'Trunc%':>6} | {'R@1%':>6} | {'R@3%':>6} | {'MRR':>6} | {'Top1-Full%':>10} | {'Embed(ms)':>9}"
    )
    print(header)
    print("-" * len(header))
    for r in results:
        print(
            f"{r['config']:<11} | {r['total_chunks']:>6} | {r['redundancy_ratio']:>8.2f}x | "
            f"{r['avg_tokens']:>5.1f}/{r['max_tokens']:<5} | {r['truncation_rate_pct']:>5.1f}% | "
            f"{r['recall_at_1_pct']:>5.1f}% | {r['recall_at_3_pct']:>5.1f}% | {r['mrr']:>6.4f} | "
            f"{r['top1_completeness_pct']:>9.1f}% | {r['embed_time_ms']:>9.1f}"
        )

    json_path = REPORTS_DIR / "policy_chunking_results.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "model": model.model_name,
                "max_length_tokens": 256,
                "num_documents": len(docs),
                "num_queries": len(EVAL_QUERIES),
                "results": results,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )
    print(f"\nĐã lưu kết quả JSON: {json_path}")

    chart_path = REPORTS_DIR / "policy_chunking_comparison.png"
    save_chart(results, chart_path)


if __name__ == "__main__":
    main()
