"""
Script trực quan hóa kết quả đánh giá mô hình Fashion-CLIP
Xuất các biểu đồ độ phân giải cao phục vụ báo cáo Đồ án tốt nghiệp:
1. retrieval_metrics.png: So sánh Recall@K và MRR giữa Text-to-Image và Image-to-Text
2. classification_metrics.png: Biểu đồ Precision, Recall, F1-Score theo từng danh mục
3. confusion_matrix.png: Ma trận nhầm lẫn (Confusion Matrix) dạng Heatmap
4. cmc_curve.png: Đường cong lũy tiến độ chính xác tìm kiếm (CMC Curve từ Top 1 -> Top 20)
"""

import os
import sys
import json
import shutil
import numpy as np
import matplotlib.pyplot as plt

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

# Đặt font chuẩn tránh lỗi hiển thị tiếng Việt trên Windows matplotlib
plt.rcParams['font.sans-serif'] = ['DejaVu Sans', 'Arial', 'Segoe UI']
plt.rcParams['axes.unicode_minus'] = False

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(SCRIPT_DIR, "data")
RESULTS_PATH = os.path.join(DATA_DIR, "evaluation_results.json")
CACHE_EMBEDS = os.path.join(DATA_DIR, "test_embeddings.npz")
REPORTS_DIR = os.path.join(SCRIPT_DIR, "reports")
ARTIFACTS_DIR = r"C:\Users\msi\.gemini\antigravity\brain\0f2ace13-f22f-44cb-82c1-41b56a759e7b"

def plot_retrieval_metrics(results):
    t2i = results["retrieval"]["text_to_image"]
    i2t = results["retrieval"]["image_to_text"]

    metrics = ['Recall@1 (Acc@1)', 'Recall@5', 'Recall@10', 'Recall@20', 'MRR (x100)']
    t2i_scores = [t2i['Recall@1']*100, t2i['Recall@5']*100, t2i['Recall@10']*100, t2i['Recall@20']*100, t2i['MRR']*100]
    i2t_scores = [i2t['Recall@1']*100, i2t['Recall@5']*100, i2t['Recall@10']*100, i2t['Recall@20']*100, i2t['MRR']*100]

    x = np.arange(len(metrics))
    width = 0.35

    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    rects1 = ax.bar(x - width/2, t2i_scores, width, label='Text-to-Image (Tìm ảnh từ văn bản)', color='#2563eb', edgecolor='#1e40af', alpha=0.9)
    rects2 = ax.bar(x + width/2, i2t_scores, width, label='Image-to-Text (Tìm mô tả từ ảnh)', color='#10b981', edgecolor='#047857', alpha=0.9)

    ax.set_ylabel('Tỷ lệ (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_title('Hiệu Năng Truy Xuất Đa Phương Thức Của Fashion-CLIP (N = 500)', fontsize=14, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xticks(x)
    ax.set_xticklabels(metrics, fontsize=11, fontweight='semibold')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=11)
    ax.set_ylim(0, 115)
    ax.grid(axis='y', linestyle='--', alpha=0.5, color='#94a3b8')

    def autolabel(rects):
        for rect in rects:
            height = rect.get_height()
            ax.annotate(f'{height:.1f}%',
                        xy=(rect.get_x() + rect.get_width() / 2, height),
                        xytext=(0, 4), textcoords="offset points",
                        ha='center', va='bottom', fontsize=10, fontweight='bold', color='#334155')

    autolabel(rects1)
    autolabel(rects2)

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "retrieval_metrics.png")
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

def plot_cmc_curve():
    """Vẽ đường cong tích lũy độ chính xác (CMC Curve) từ K=1 đến K=20."""
    if not os.path.exists(CACHE_EMBEDS):
        return None

    cache = np.load(CACHE_EMBEDS)
    img_v = cache["image_vectors"]
    txt_v = cache["text_vectors"]

    sim_t2i = np.dot(txt_v, img_v.T)
    sim_i2t = np.dot(img_v, txt_v.T)

    num_samples = len(img_v)
    k_range = list(range(1, 21))

    ranked_t2i = np.argsort(-sim_t2i, axis=1)
    ranked_i2t = np.argsort(-sim_i2t, axis=1)

    t2i_cmc = []
    i2t_cmc = []

    for k in k_range:
        hit_t2i = sum(1 for i in range(num_samples) if i in ranked_t2i[i, :k])
        hit_i2t = sum(1 for i in range(num_samples) if i in ranked_i2t[i, :k])
        t2i_cmc.append((hit_t2i / num_samples) * 100)
        i2t_cmc.append((hit_i2t / num_samples) * 100)

    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#f8fafc')

    ax.plot(k_range, t2i_cmc, marker='o', linewidth=2.5, color='#2563eb', label='Text-to-Image (T2I)', markersize=5)
    ax.plot(k_range, i2t_cmc, marker='s', linewidth=2.5, color='#10b981', label='Image-to-Text (I2T)', markersize=5)

    ax.set_title('Đường Cong Tích Lũy Độ Chính Xác Tìm Kiếm (CMC Curve)', fontsize=14, fontweight='bold', pad=18, color='#0f172a')
    ax.set_xlabel('Hạng K (Rank K)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_ylabel('Recall@K (%)', fontsize=12, fontweight='bold', color='#1e293b')
    ax.set_xticks(k_range)
    ax.set_ylim(50, 102)
    ax.grid(True, linestyle='--', alpha=0.5, color='#94a3b8')
    ax.legend(frameon=True, facecolor='white', edgecolor='#cbd5e1', fontsize=11, loc='lower right')

    # Chú thích điểm K=1, K=5, K=10
    for key_k in [1, 5, 10]:
        idx = key_k - 1
        ax.annotate(f"{t2i_cmc[idx]:.1f}%", (key_k, t2i_cmc[idx]), textcoords="offset points", xytext=(-10, 8), fontweight='bold', color='#1e40af', fontsize=9)
        ax.annotate(f"{i2t_cmc[idx]:.1f}%", (key_k, i2t_cmc[idx]), textcoords="offset points", xytext=(8, -12), fontweight='bold', color='#047857', fontsize=9)

    plt.tight_layout()
    out_path = os.path.join(REPORTS_DIR, "cmc_curve.png")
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

    p1 = plot_retrieval_metrics(results)
    p2 = plot_classification_metrics(results)
    p3 = plot_confusion_matrix(results)
    p4 = plot_cmc_curve()

    # Sao chép các ảnh vào thư mục Artifacts để nhúng vào UI chat
    for p in [p1, p2, p3, p4]:
        if p and os.path.exists(p):
            fname = os.path.basename(p)
            dest = os.path.join(ARTIFACTS_DIR, fname)
            shutil.copyfile(p, dest)
            print(f" -> Đã đồng bộ sang Artifacts: {dest}")

    print("=== XUẤT BIỂU ĐỒ HOÀN TẤT THÀNH CÔNG! ===")

if __name__ == "__main__":
    main()
