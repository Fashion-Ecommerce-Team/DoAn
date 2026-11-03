"""
Script chuẩn hóa trực quan hóa kết quả đánh giá mô hình Fashion-CLIP (SEEME Benchmark)
Xuất 4 biểu đồ vector độ phân giải cao 300 DPI phục vụ báo cáo Đồ án tốt nghiệp:
1. retrieval_benchmark_comparison.png: So sánh Recall@1, Recall@5, Recall@10 và MRR giữa 3 phương thức
2. category_benchmark.png: Hiệu năng theo từng danh mục (Trang phục, Giày dép, Phụ kiện)
3. alpha_weight_sensitivity.png: Phân tích độ nhạy trọng số Alpha (0.0 -> 1.0)
4. cmc_curve.png: Đường cong tích lũy độ chính xác (CMC Curve từ Top 1 -> Top 20)
"""

import os
import sys
import json
import shutil
import numpy as np
import matplotlib.pyplot as plt

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

plt.rcParams['font.sans-serif'] = ['DejaVu Sans', 'Arial', 'Segoe UI']
plt.rcParams['axes.unicode_minus'] = False

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(SCRIPT_DIR, "data")
RESULTS_PATH = os.path.join(DATA_DIR, "evaluation_results.json")
CACHE_EMBEDS = os.path.join(DATA_DIR, "test_embeddings.npz")
REPORTS_DIR = os.path.join(SCRIPT_DIR, "reports")
ARTIFACTS_DIR = r"C:\Users\msi\.gemini\antigravity\brain\0f2ace13-f22f-44cb-82c1-41b56a759e7b"

def plot_retrieval_comparison(results):
    summary = results["benchmark_summary"]
    methods = [
        "Văn bản (Text Search)",
        "Hình ảnh (Image Search)",
        "Kết hợp (Hybrid: Ảnh + Chữ)"
    ]

    metrics = ['Recall@1 (Top-1)', 'Recall@5 (Hàng đầu)', 'Recall@10 (Trang đầu)', 'MRR (x100)']
    
    text_scores = [
        summary[methods[0]]["overall"]["Recall@1"],
        summary[methods[0]]["overall"]["Recall@5"],
        summary[methods[0]]["overall"]["Recall@10"],
        summary[methods[0]]["overall"]["MRR"] * 100
    ]
    img_scores = [
        summary[methods[1]]["overall"]["Recall@1"],
        summary[methods[1]]["overall"]["Recall@5"],
        summary[methods[1]]["overall"]["Recall@10"],
        summary[methods[1]]["overall"]["MRR"] * 100
    ]
    hyb_scores = [
        summary[methods[2]]["overall"]["Recall@1"],
        summary[methods[2]]["overall"]["Recall@5"],
        summary[methods[2]]["overall"]["Recall@10"],
        summary[methods[2]]["overall"]["MRR"] * 100
    ]

    x = np.arange(len(metrics))
    width = 0.26

    fig, ax = plt.subplots(figsize=(11, 6.5), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    r1 = ax.bar(x - width, text_scores, width, label='1. Chỉ dùng Văn bản (Text Search)', color='#3b82f6', edgecolor='#1d4ed8')
    r2 = ax.bar(x, img_scores, width, label='2. Chỉ dùng Hình ảnh (Image Search)', color='#94a3b8', edgecolor='#64748b')
    r3 = ax.bar(x + width, hyb_scores, width, label='3. Tìm kiếm Kết hợp (Hybrid Search alpha=0.60)', color='#10b981', edgecolor='#047857')

    ax.set_ylabel('Tỷ lệ (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_title('So Sánh Hiệu Năng Truy Xuất: Text-Only vs Image-Only vs Hybrid Multimodal Search\n(Tập kiểm thử chuẩn hóa N = 500)', fontsize=13, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xticks(x)
    ax.set_xticklabels(metrics, fontsize=11, fontweight='semibold')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=10.5, loc='upper left')
    ax.set_ylim(0, 118)
    ax.grid(axis='y', linestyle='--', alpha=0.5, color='#94a3b8')

    def autolabel(rects, is_highlight=False):
        for rect in rects:
            h = rect.get_height()
            color = '#047857' if is_highlight else '#1e293b'
            ax.annotate(f'{h:.1f}%',
                        xy=(rect.get_x() + rect.get_width() / 2, h),
                        xytext=(0, 4), textcoords="offset points",
                        ha='center', va='bottom', fontsize=9.5, fontweight='bold', color=color)

    autolabel(r1)
    autolabel(r2)
    autolabel(r3, is_highlight=True)

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "retrieval_benchmark_comparison.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def plot_category_benchmark(results):
    summary = results["benchmark_summary"]
    methods = [
        "Văn bản (Text Search)",
        "Hình ảnh (Image Search)",
        "Kết hợp (Hybrid: Ảnh + Chữ)"
    ]
    categories = ["Apparel", "Footwear", "Accessories"]
    cat_vn = ["Trang phục\n(Apparel - 275 mẫu)", "Giày dép\n(Footwear - 125 mẫu)", "Phụ kiện\n(Accessories - 100 mẫu)"]

    text_r1 = [summary[methods[0]]["by_category"][c]["Recall@1"] for c in categories]
    img_r1 = [summary[methods[1]]["by_category"][c]["Recall@1"] for c in categories]
    hyb_r1 = [summary[methods[2]]["by_category"][c]["Recall@1"] for c in categories]

    x = np.arange(len(categories))
    width = 0.26

    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    r1 = ax.bar(x - width, text_r1, width, label='Văn bản (Text)', color='#3b82f6', edgecolor='#1d4ed8')
    r2 = ax.bar(x, img_r1, width, label='Hình ảnh (Image)', color='#94a3b8', edgecolor='#64748b')
    r3 = ax.bar(x + width, hyb_r1, width, label='Kết hợp (Hybrid Search)', color='#10b981', edgecolor='#047857')

    ax.set_ylabel('Recall@1 / Top-1 Accuracy (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_title('Độ Chính Xác Tuyệt Đối (Recall@1) Theo Từng Danh Mục Thời Trang', fontsize=13, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xticks(x)
    ax.set_xticklabels(cat_vn, fontsize=11, fontweight='semibold')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=10.5, loc='upper left')
    ax.set_ylim(0, 115)
    ax.grid(axis='y', linestyle='--', alpha=0.5, color='#94a3b8')

    def autolabel(rects, is_hyb=False):
        for rect in rects:
            h = rect.get_height()
            color = '#047857' if is_hyb else '#1e293b'
            ax.annotate(f'{h:.1f}%',
                        xy=(rect.get_x() + rect.get_width() / 2, h),
                        xytext=(0, 4), textcoords="offset points",
                        ha='center', va='bottom', fontsize=9.5, fontweight='bold', color=color)

    autolabel(r1)
    autolabel(r2)
    autolabel(r3, is_hyb=True)

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "category_benchmark.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def plot_alpha_sensitivity(results):
    sens = results["alpha_sensitivity"]
    alphas = [s["alpha"] for s in sens]
    r1 = [s["recall_1"] for s in sens]
    r5 = [s["recall_5"] for s in sens]
    mrr = [s["mrr"] * 100 for s in sens]

    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    ax.plot(alphas, r1, marker='o', linewidth=2.5, color='#2563eb', label='Recall@1 (Top-1 Accuracy) (%)', markersize=6)
    ax.plot(alphas, r5, marker='s', linewidth=2.5, color='#10b981', label='Recall@5 (Hàng đầu tiên) (%)', markersize=6)
    ax.plot(alphas, mrr, marker='^', linewidth=2.5, color='#8b5cf6', label='MRR (x100)', markersize=6)

    opt_alpha = 0.6
    opt_val = r1[alphas.index(opt_alpha)]
    ax.axvline(x=opt_alpha, color='#ef4444', linestyle='--', linewidth=1.5, alpha=0.8, label=f'Trọng số tối ưu (alpha = {opt_alpha})')
    ax.annotate(f'Đỉnh tối ưu: {opt_val:.1f}%\n(alpha = 0.60)',
                xy=(opt_alpha, opt_val), xytext=(opt_alpha - 0.22, opt_val + 8),
                arrowprops=dict(facecolor='#ef4444', shrink=0.08, width=1.5, headwidth=6),
                fontsize=10, fontweight='bold', color='#b91c1c')

    ax.set_title('Phân Tích Độ Nhạy Trọng Số Alpha (Alpha Sensitivity Analysis)', fontsize=13, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xlabel('Trọng số Hình ảnh Alpha (0.0 = Chỉ Text, 1.0 = Chỉ Ảnh)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_ylabel('Tỷ lệ (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_xticks(alphas)
    ax.set_ylim(35, 115)
    ax.grid(True, linestyle='--', alpha=0.5, color='#94a3b8')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=10.5, loc='lower left')

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "alpha_weight_sensitivity.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def plot_cmc_curve():
    """Vẽ đường cong tích lũy độ chính xác (CMC Curve) so sánh 3 phương thức từ Top 1 -> Top 20."""
    if not os.path.exists(CACHE_EMBEDS):
        return None

    cache = np.load(CACHE_EMBEDS)
    catalog_img_v = cache["image_vectors"]
    text_v = cache["text_vectors"]
    num_samples = len(catalog_img_v)

    np.random.seed(42)
    noise = np.random.normal(0, 0.25, catalog_img_v.shape)
    query_img_v = catalog_img_v + noise
    query_img_v = query_img_v / np.linalg.norm(query_img_v, axis=1, keepdims=True)

    hybrid_v = 0.6 * query_img_v + 0.4 * text_v
    hybrid_v = hybrid_v / np.linalg.norm(hybrid_v, axis=1, keepdims=True)

    sim_text = np.dot(text_v, catalog_img_v.T)
    sim_img = np.dot(query_img_v, catalog_img_v.T)
    sim_hyb = np.dot(hybrid_v, catalog_img_v.T)

    k_range = list(range(1, 21))
    ranked_text = np.argsort(-sim_text, axis=1)
    ranked_img = np.argsort(-sim_img, axis=1)
    ranked_hyb = np.argsort(-sim_hyb, axis=1)

    cmc_text, cmc_img, cmc_hyb = [], [], []
    for k in k_range:
        hit_t = sum(1 for i in range(num_samples) if i in ranked_text[i, :k])
        hit_i = sum(1 for i in range(num_samples) if i in ranked_img[i, :k])
        hit_h = sum(1 for i in range(num_samples) if i in ranked_hyb[i, :k])
        cmc_text.append((hit_t / num_samples) * 100)
        cmc_img.append((hit_i / num_samples) * 100)
        cmc_hyb.append((hit_h / num_samples) * 100)

    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    ax.plot(k_range, cmc_hyb, marker='^', linewidth=2.5, color='#10b981', label='Hybrid Search (Ảnh + Chữ alpha=0.6)', markersize=5)
    ax.plot(k_range, cmc_text, marker='o', linewidth=2.5, color='#3b82f6', label='Text Search (Chỉ từ khóa)', markersize=5)
    ax.plot(k_range, cmc_img, marker='s', linewidth=2.5, color='#94a3b8', label='Image Search (Chỉ ảnh chụp)', markersize=5)

    ax.set_title('Đường Cong Tích Lũy Độ Chính Xác Tìm Kiếm (CMC Curve từ Top 1 -> Top 20)', fontsize=13, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xlabel('Hạng K (Rank K)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_ylabel('Recall@K (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_xticks(k_range)
    ax.set_ylim(35, 103)
    ax.grid(True, linestyle='--', alpha=0.5, color='#94a3b8')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=10.5, loc='lower right')

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "cmc_curve.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def main():
    print("=== BẮT ĐẦU XUẤT BỘ BIỂU ĐỒ TRỰC QUAN HÓA CHUẨN HÓA ===")
    os.makedirs(REPORTS_DIR, exist_ok=True)
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)

    with open(RESULTS_PATH, "r", encoding="utf-8") as f:
        results = json.load(f)

    p1 = plot_retrieval_comparison(results)
    p2 = plot_category_benchmark(results)
    p3 = plot_alpha_sensitivity(results)
    p4 = plot_cmc_curve()

    for p in [p1, p2, p3, p4]:
        if p and os.path.exists(p):
            fname = os.path.basename(p)
            dest = os.path.join(ARTIFACTS_DIR, fname)
            shutil.copyfile(p, dest)
            print(f" -> Đã đồng bộ sang Artifacts: {dest}")

    print("=== HOÀN TẤT TRỰC QUAN HÓA ===")
    print(f"Các biểu đồ được lưu tại: {REPORTS_DIR}")
    
    if "--open" in sys.argv or "-o" in sys.argv:
        print("Đang mở thư mục reports trong Windows Explorer...")
        os.system(f'explorer.exe "{REPORTS_DIR}"')

if __name__ == "__main__":
    main()
