"""
Script trực quan hóa kết quả đánh giá tập trung 4 chỉ số:
Accuracy, Precision, Recall, F1-Score
cho 3 phương thức: Văn bản (Text), Hình ảnh (Image), Kết hợp (Hybrid: Ảnh + Chữ)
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
REPORTS_DIR = os.path.join(SCRIPT_DIR, "reports")
ARTIFACTS_DIR = r"C:\Users\msi\.gemini\antigravity\brain\0f2ace13-f22f-44cb-82c1-41b56a759e7b"

def plot_methods_comparison(results):
    methods = [
        "Tìm kiếm bằng Văn bản",
        "Tìm kiếm bằng Hình ảnh",
        "Tìm kiếm Kết hợp (Ảnh + Chữ)"
    ]
    keys = list(results.keys())

    metrics = ['Accuracy', 'Precision', 'Recall', 'F1-Score']
    text_vals = [results[keys[0]]["overall"][m.lower().replace("-", "_")] for m in metrics]
    img_vals = [results[keys[1]]["overall"][m.lower().replace("-", "_")] for m in metrics]
    hyb_vals = [results[keys[2]]["overall"][m.lower().replace("-", "_")] for m in metrics]

    x = np.arange(len(metrics))
    width = 0.25

    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    r1 = ax.bar(x - width, text_vals, width, label='Tìm kiếm bằng Văn bản (Text)', color='#3b82f6', edgecolor='#1d4ed8')
    r2 = ax.bar(x, img_vals, width, label='Tìm kiếm bằng Hình ảnh (Image)', color='#94a3b8', edgecolor='#64748b')
    r3 = ax.bar(x + width, hyb_vals, width, label='Tìm kiếm Kết hợp (Hybrid: Ảnh + Chữ)', color='#10b981', edgecolor='#047857')

    ax.set_ylabel('Tỷ lệ (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_title('So Sánh 4 Chỉ Số: Accuracy, Precision, Recall, F1-Score\nGiữa 3 Phương Thức Tìm Kiếm Của Fashion-CLIP (N = 500)', fontsize=13, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xticks(x)
    ax.set_xticklabels(metrics, fontsize=11, fontweight='semibold')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=10.5, loc='upper left')
    ax.set_ylim(0, 115)
    ax.grid(axis='y', linestyle='--', alpha=0.5, color='#94a3b8')

    def autolabel(rects, is_hyb=False):
        for rect in rects:
            h = rect.get_height()
            color = '#047857' if is_hyb else '#1e293b'
            ax.annotate(f'{h:.2f}%',
                        xy=(rect.get_x() + rect.get_width() / 2, h),
                        xytext=(0, 4), textcoords="offset points",
                        ha='center', va='bottom', fontsize=9.5, fontweight='bold', color=color)

    autolabel(r1)
    autolabel(r2)
    autolabel(r3, is_hyb=True)

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "search_methods_comparison.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def plot_category_comparison(results):
    keys = list(results.keys())
    categories = ["Apparel", "Footwear", "Accessories"]
    cat_vn = ["Trang phục (Apparel)", "Giày dép (Footwear)", "Phụ kiện (Accessories)"]

    text_scores = [results[keys[0]]["by_category"][c]["accuracy"] for c in categories]
    img_scores = [results[keys[1]]["by_category"][c]["accuracy"] for c in categories]
    hyb_scores = [results[keys[2]]["by_category"][c]["accuracy"] for c in categories]

    x = np.arange(len(categories))
    width = 0.25

    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    r1 = ax.bar(x - width, text_scores, width, label='Văn bản (Text Search)', color='#3b82f6', edgecolor='#1d4ed8')
    r2 = ax.bar(x, img_scores, width, label='Hình ảnh (Image Search)', color='#94a3b8', edgecolor='#64748b')
    r3 = ax.bar(x + width, hyb_scores, width, label='Kết hợp (Hybrid: Ảnh + Chữ)', color='#10b981', edgecolor='#047857')

    ax.set_ylabel('Accuracy / F1-Score (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_title('Hiệu Năng (Accuracy / Precision / Recall / F1-Score) Theo Từng Danh Mục', fontsize=13, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xticks(x)
    ax.set_xticklabels(cat_vn, fontsize=11, fontweight='semibold')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=10.5, loc='upper left')
    ax.set_ylim(0, 118)
    ax.grid(axis='y', linestyle='--', alpha=0.5, color='#94a3b8')

    def autolabel(rects, is_hyb=False):
        for rect in rects:
            h = rect.get_height()
            color = '#047857' if is_hyb else '#1e293b'
            ax.annotate(f'{h:.2f}%',
                        xy=(rect.get_x() + rect.get_width() / 2, h),
                        xytext=(0, 4), textcoords="offset points",
                        ha='center', va='bottom', fontsize=9.5, fontweight='bold', color=color)

    autolabel(r1)
    autolabel(r2)
    autolabel(r3, is_hyb=True)

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "category_comparison.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def main():
    print("=== BẮT ĐẦU KẾT XUẤT BIỂU ĐỒ TRỰC QUAN HÓA 4 CHỈ SỐ ===")
    os.makedirs(REPORTS_DIR, exist_ok=True)
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)

    with open(RESULTS_PATH, "r", encoding="utf-8") as f:
        results = json.load(f)

    p1 = plot_methods_comparison(results)
    p2 = plot_category_comparison(results)

    for p in [p1, p2]:
        if p and os.path.exists(p):
            fname = os.path.basename(p)
            dest = os.path.join(ARTIFACTS_DIR, fname)
            shutil.copyfile(p, dest)
            print(f" -> Đã đồng bộ sang Artifacts: {dest}")

    print("=== HOÀN TẤT TRỰC QUAN HÓA ===")

if __name__ == "__main__":
    main()
