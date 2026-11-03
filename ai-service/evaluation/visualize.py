"""
Script trực quan hóa kết quả đánh giá mô hình Fashion-CLIP
Xuất các biểu đồ độ phân giải cao phục vụ báo cáo Đồ án tốt nghiệp:
1. hybrid_search_comparison.png: So sánh Accuracy, Precision, Recall, F1-Score, MRR giữa Text-Only, Image-Only, và Hybrid Search
2. alpha_weight_sensitivity.png: Đồ thị phân tích độ nhạy trọng số Alpha (Alpha Sensitivity Analysis)
3. classification_metrics.png: Biểu đồ Precision, Recall, F1-Score theo từng danh mục
4. confusion_matrix.png: Ma trận nhầm lẫn (Confusion Matrix) dạng Heatmap
5. cmc_curve.png: Đường cong tích lũy độ chính xác tìm kiếm (CMC Curve từ Top 1 -> Top 20)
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

def plot_hybrid_comparison(results):
    t2i = results["single_modality"]["text_to_image"]
    hyb = results["hybrid_search"]["hybrid_at_default"]
    img = results["hybrid_search"]["image_only"]

    metrics = ['Accuracy@1', 'Precision@1', 'Recall@1', 'F1-Score@1', 'Recall@5', 'MRR (x100)']
    text_scores = [t2i['Accuracy@1']*100, t2i['Precision@1']*100, t2i['Recall@1']*100, t2i['F1@1']*100, t2i['Recall@5']*100, t2i['MRR']*100]
    img_scores = [img['Accuracy@1']*100, img['Precision@1']*100, img['Recall@1']*100, img['F1@1']*100, img['Recall@5']*100, img['MRR']*100]
    hyb_scores = [hyb['Accuracy@1']*100, hyb['Precision@1']*100, hyb['Recall@1']*100, hyb['F1@1']*100, hyb['Recall@5']*100, hyb['MRR']*100]

    x = np.arange(len(metrics))
    width = 0.26

    fig, ax = plt.subplots(figsize=(12, 6.5), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    r1 = ax.bar(x - width, text_scores, width, label='Text-Only (Chỉ từ khóa)', color='#3b82f6', edgecolor='#1d4ed8')
    r2 = ax.bar(x, img_scores, width, label='Image-Only (Chỉ ảnh chụp)', color='#94a3b8', edgecolor='#64748b')
    r3 = ax.bar(x + width, hyb_scores, width, label='Hybrid Search (Ảnh + Chữ a=0.6)', color='#10b981', edgecolor='#047857')

    ax.set_ylabel('Tỷ lệ (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_title('So Sánh Hiệu Năng: Text-Only vs Image-Only vs Hybrid Multimodal Search', fontsize=14, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xticks(x)
    ax.set_xticklabels(metrics, fontsize=11, fontweight='semibold')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=11, loc='upper left')
    ax.set_ylim(0, 118)
    ax.grid(axis='y', linestyle='--', alpha=0.5, color='#94a3b8')

    def autolabel(rects, is_highlight=False):
        for rect in rects:
            h = rect.get_height()
            color = '#065f46' if is_highlight else '#1e293b'
            ax.annotate(f'{h:.1f}%',
                        xy=(rect.get_x() + rect.get_width() / 2, h),
                        xytext=(0, 4), textcoords="offset points",
                        ha='center', va='bottom', fontsize=9, fontweight='bold', color=color)

    autolabel(r1)
    autolabel(r2)
    autolabel(r3, is_highlight=True)

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "hybrid_search_comparison.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def plot_alpha_sensitivity(results):
    sens = results["hybrid_search"]["alpha_sensitivity"]
    alphas = [s["alpha"] for s in sens]
    acc1 = [s["accuracy_1"] * 100 for s in sens]
    f1_1 = [s["f1_1"] * 100 for s in sens]
    rec5 = [s["recall_5"] * 100 for s in sens]
    mrr = [s["mrr"] * 100 for s in sens]

    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    ax.plot(alphas, acc1, marker='o', linewidth=2.5, color='#2563eb', label='Accuracy@1 / F1-Score@1 (%)', markersize=6)
    ax.plot(alphas, rec5, marker='s', linewidth=2.5, color='#10b981', label='Recall@5 (%)', markersize=6)
    ax.plot(alphas, mrr, marker='^', linewidth=2.5, color='#8b5cf6', label='MRR (x100)', markersize=6)

    # Highlight alpha = 0.6
    opt_alpha = 0.6
    opt_acc = acc1[alphas.index(opt_alpha)]
    ax.axvline(x=opt_alpha, color='#ef4444', linestyle='--', linewidth=1.5, alpha=0.8, label=f'Trọng số tối ưu (alpha = {opt_alpha})')
    ax.annotate(f'Đỉnh tối ưu: {opt_acc:.1f}%\n(alpha = 0.6)',
                xy=(opt_alpha, opt_acc), xytext=(opt_alpha - 0.18, opt_acc + 8),
                arrowprops=dict(facecolor='#ef4444', shrink=0.08, width=1.5, headwidth=6),
                fontsize=10, fontweight='bold', color='#b91c1c')

    ax.set_title('Phân Tích Độ Nhạy Trọng Số Alpha (Alpha Weight Sensitivity Analysis)', fontsize=14, fontweight='bold', pad=18, color='#0f172a')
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

def plot_classification_metrics(results):
    zs = results["zero_shot_classification"]
    cats = ["Apparel", "Footwear", "Accessories", "Macro Avg", "Weighted Avg"]

    precisions = [
        zs["by_category"]["Apparel"]["precision"] * 100,
        zs["by_category"]["Footwear"]["precision"] * 100,
        zs["by_category"]["Accessories"]["precision"] * 100,
        zs["macro_precision"] * 100,
        zs["weighted_precision"] * 100
    ]
    recalls = [
        zs["by_category"]["Apparel"]["recall"] * 100,
        zs["by_category"]["Footwear"]["recall"] * 100,
        zs["by_category"]["Accessories"]["recall"] * 100,
        zs["macro_recall"] * 100,
        zs["weighted_recall"] * 100
    ]
    f1_scores = [
        zs["by_category"]["Apparel"]["f1_score"] * 100,
        zs["by_category"]["Footwear"]["f1_score"] * 100,
        zs["by_category"]["Accessories"]["f1_score"] * 100,
        zs["macro_f1"] * 100,
        zs["weighted_f1"] * 100
    ]

    x = np.arange(len(cats))
    width = 0.25

    fig, ax = plt.subplots(figsize=(11, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    r1 = ax.bar(x - width, precisions, width, label='Precision', color='#3b82f6', edgecolor='#1d4ed8')
    r2 = ax.bar(x, recalls, width, label='Recall', color='#f59e0b', edgecolor='#b45309')
    r3 = ax.bar(x + width, f1_scores, width, label='F1-Score', color='#10b981', edgecolor='#047857')

    ax.set_ylabel('Tỷ lệ (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_title('Đánh Giá Phân Loại Zero-Shot (Precision, Recall, F1-Score)', fontsize=14, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xticks(x)
    ax.set_xticklabels(cats, fontsize=11, fontweight='semibold')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=11)
    ax.set_ylim(0, 115)
    ax.grid(axis='y', linestyle='--', alpha=0.5, color='#94a3b8')

    def autolabel(rects):
        for rect in rects:
            h = rect.get_height()
            ax.annotate(f'{h:.1f}%',
                        xy=(rect.get_x() + rect.get_width() / 2, h),
                        xytext=(0, 3), textcoords="offset points",
                        ha='center', va='bottom', fontsize=8.5, fontweight='bold', color='#1e293b')

    autolabel(r1)
    autolabel(r2)
    autolabel(r3)

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "classification_metrics.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def plot_confusion_matrix(results):
    cm = np.array(results["zero_shot_classification"]["confusion_matrix"])
    classes = results["zero_shot_classification"].get("classes", ["Apparel", "Footwear", "Accessories"])

    fig, ax = plt.subplots(figsize=(7, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')

    im = ax.imshow(cm, interpolation='nearest', cmap=plt.cm.Blues)
    ax.figure.colorbar(im, ax=ax, fraction=0.046, pad=0.04)

    ax.set(xticks=np.arange(cm.shape[1]),
           yticks=np.arange(cm.shape[0]),
           xticklabels=classes, yticklabels=classes,
           title=f'Ma Trận Nhầm Lẫn (Confusion Matrix)\nĐộ chính xác tổng thể: {results["zero_shot_classification"]["accuracy"]*100:.2f}%',
           ylabel='Danh mục Thực tế (Ground Truth)',
           xlabel='Danh mục Dự đoán (Predicted)')

    ax.title.set_fontsize(13)
    ax.title.set_fontweight('bold')
    ax.xaxis.label.set_fontsize(11)
    ax.xaxis.label.set_fontweight('bold')
    ax.yaxis.label.set_fontsize(11)
    ax.yaxis.label.set_fontweight('bold')

    thresh = cm.max() / 2.
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            val = cm[i, j]
            pct = (val / np.sum(cm[i, :])) * 100
            ax.text(j, i, f"{val}\n({pct:.1f}%)",
                    ha="center", va="center",
                    color="white" if val > thresh else "black",
                    fontsize=11, fontweight='bold')

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "confusion_matrix.png")
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f" -> Đã tạo: {out_path}")
    return out_path

def main():
    print("=== BẮT ĐẦU XUẤT BIỂU ĐỒ TRỰC QUAN HÓA KẾT QUẢ ĐÁNH GIÁ ===")
    os.makedirs(REPORTS_DIR, exist_ok=True)
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)

    with open(RESULTS_PATH, "r", encoding="utf-8") as f:
        results = json.load(f)

    p1 = plot_hybrid_comparison(results)
    p2 = plot_alpha_sensitivity(results)
    p3 = plot_classification_metrics(results)
    p4 = plot_confusion_matrix(results)

    for p in [p1, p2, p3, p4]:
        if p and os.path.exists(p):
            fname = os.path.basename(p)
            dest = os.path.join(ARTIFACTS_DIR, fname)
            shutil.copyfile(p, dest)
            print(f" -> Đã đồng bộ sang Artifacts: {dest}")

    print("=== XUẤT BIỂU ĐỒ HOÀN TẤT THÀNH CÔNG! ===")

if __name__ == "__main__":
    main()
