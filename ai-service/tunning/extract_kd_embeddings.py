import io
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
import requests
import torch
from PIL import Image
from requests.adapters import HTTPAdapter
from transformers import CLIPModel, CLIPProcessor

if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.dirname(SCRIPT_DIR)
EVAL_DATA_DIR = os.path.join(AI_SERVICE_DIR, "evaluation", "data")
TUNING_DATA_DIR = os.path.join(SCRIPT_DIR, "data")

STYLES_CSV = os.path.join(EVAL_DATA_DIR, "styles.csv")
IMAGES_CSV = os.path.join(EVAL_DATA_DIR, "images.csv")
TEST_JSON_PATH = os.path.join(EVAL_DATA_DIR, "test_dataset.json")

TRAIN_JSON_PATH = os.path.join(TUNING_DATA_DIR, "train_dataset.json")
VAL_JSON_PATH = os.path.join(TUNING_DATA_DIR, "val_dataset.json")
SPLIT_SUMMARY_PATH = os.path.join(TUNING_DATA_DIR, "dataset_split_summary.json")
OUT_NPZ_PATH = os.path.join(TUNING_DATA_DIR, "kd_real_embeddings.npz")
OLD_FAKE_CACHE_PATH = os.path.join(TUNING_DATA_DIR, "kd_teacher_cache.npz")

MODEL_NAME = "patrickjohncyh/fashion-clip"


def build_teacher_caption(row: dict) -> str:
    title = str(row.get("productDisplayName", "")).strip()
    gender = str(row.get("gender", "")).strip()
    colour = str(row.get("baseColour", "")).strip()
    article = str(row.get("articleType", "")).strip()
    sub_cat = str(row.get("subCategory", "")).strip()
    master_cat = str(row.get("masterCategory", "")).strip()
    usage = str(row.get("usage", "")).strip()
    season = str(row.get("season", "")).strip()

    attr_part = " ".join(x for x in [gender, colour, article] if x and x != "nan")
    meta_part = ", ".join(x for x in [sub_cat, master_cat, usage, season] if x and x != "nan")
    return f"{title} - {attr_part} ({meta_part})".strip()


def build_student_query(row: dict) -> str:
    title = str(row.get("productDisplayName", "")).strip()
    colour = str(row.get("baseColour", "")).strip()
    article = str(row.get("articleType", "")).strip()
    return f"{title} {colour} {article}".strip()


def make_http_session() -> requests.Session:
    session = requests.Session()
    adapter = HTTPAdapter(pool_connections=48, pool_maxsize=64, max_retries=2)
    session.mount("http://", adapter)
    session.mount("https://", adapter)
    session.headers.update({
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        )
    })
    return session


def download_image(session: requests.Session, url: str) -> Optional[Image.Image]:
    if not url or not isinstance(url, str):
        return None
    target_url = url.strip()
    if target_url.startswith("http://assets.myntassets.com"):
        target_url = target_url.replace("http://assets.myntassets.com", "https://assets.myntassets.com")
    try:
        resp = session.get(target_url, timeout=12)
        if resp.status_code != 200 or len(resp.content) <= 1000:
            return None
        img = Image.open(io.BytesIO(resp.content)).convert("RGB")
        img.load()
        return img
    except Exception:
        return None


def l2_norm_tensor(t: torch.Tensor) -> torch.Tensor:
    return t / t.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-12)


class FallbackPool:
    """Kho mẫu dự phòng cùng danh mục (tách biệt hoàn toàn khỏi Train/Val/Test hiện tại)."""

    def __init__(self, excluded_ids: set):
        self.excluded_ids = set(excluded_ids)
        self.pools: Dict[str, List[dict]] = {}
        self._loaded = False

    def _ensure_loaded(self):
        if self._loaded:
            return
        df_styles = pd.read_csv(STYLES_CSV, on_bad_lines="skip")
        df_images = pd.read_csv(IMAGES_CSV, on_bad_lines="skip")
        df_images["id"] = df_images["filename"].str.replace(".jpg", "", regex=False).astype(int, errors="ignore")
        df = pd.merge(df_styles, df_images, on="id", how="inner")
        df = df.dropna(subset=["productDisplayName", "link", "masterCategory", "articleType", "baseColour"])
        df = df[df["masterCategory"].isin(["Apparel", "Footwear", "Accessories"])]
        df = df[~df["id"].isin(self.excluded_ids)]

        for cat in ["Apparel", "Footwear", "Accessories"]:
            sub = df[df["masterCategory"] == cat].sample(frac=1.0, random_state=777)
            self.pools[cat] = sub.to_dict(orient="records")
        self._loaded = True

    def pop_valid_replacement(self, category: str, session: requests.Session) -> Tuple[dict, Image.Image]:
        self._ensure_loaded()
        pool = self.pools.get(category, [])
        while pool:
            row = pool.pop(0)
            rid = int(row["id"])
            if rid in self.excluded_ids:
                continue
            img = download_image(session, row.get("link", ""))
            self.excluded_ids.add(rid)
            if img is not None:
                row["teacher_caption"] = build_teacher_caption(row)
                row["student_query"] = build_student_query(row)
                return row, img
        raise RuntimeError(f"Hết mẫu dự phòng hợp lệ cho danh mục {category}")


def encode_split(
    split_name: str,
    items: List[dict],
    model: CLIPModel,
    processor: CLIPProcessor,
    device: str,
    session: requests.Session,
    fallback_pool: FallbackPool,
    chunk_size: int = 256,
    batch_size: int = 64,
    partial_path: Optional[str] = None,
) -> Tuple[List[dict], np.ndarray, np.ndarray, np.ndarray, int]:
    t0 = time.time()
    n_total = len(items)
    updated_items = [dict(it) for it in items]

    img_vecs = np.zeros((n_total, 512), dtype=np.float32)
    txt_vecs = np.zeros((n_total, 512), dtype=np.float32)
    teacher_txt_vecs = np.zeros((n_total, 512), dtype=np.float32)
    replaced_count = 0

    start_idx = 0
    if partial_path and os.path.exists(partial_path):
        try:
            pdata = np.load(partial_path, allow_pickle=True)
            done_n = int(pdata["done_n"])
            if done_n > 0 and done_n <= n_total and int(pdata["n_total"]) == n_total:
                img_vecs[:done_n] = pdata["img_vecs"][:done_n]
                txt_vecs[:done_n] = pdata["txt_vecs"][:done_n]
                teacher_txt_vecs[:done_n] = pdata["teacher_txt_vecs"][:done_n]
                saved_items = json.loads(str(pdata["items_json"]))
                if len(saved_items) == n_total:
                    updated_items = saved_items
                    start_idx = done_n
                    replaced_count = int(pdata["replaced_count"])
                    print(f"[{split_name}] Khôi phục checkpoint tại {start_idx}/{n_total}")
        except Exception as e:
            print(f"[{split_name}] Bỏ qua checkpoint lỗi ({e}), chạy lại từ đầu")
            start_idx = 0

    with ThreadPoolExecutor(max_workers=24) as executor:
        for chunk_start in range(start_idx, n_total, chunk_size):
            chunk_end = min(chunk_start + chunk_size, n_total)
            chunk_urls = [updated_items[i]["link"] for i in range(chunk_start, chunk_end)]
            downloaded = list(executor.map(lambda u: download_image(session, u), chunk_urls))

            chunk_images: List[Image.Image] = []
            for offset, im in enumerate(downloaded):
                idx = chunk_start + offset
                if im is None:
                    cat = updated_items[idx]["masterCategory"]
                    rep_row, rep_img = fallback_pool.pop_valid_replacement(cat, session)
                    updated_items[idx] = rep_row
                    chunk_images.append(rep_img)
                    replaced_count += 1
                    fail_ratio = replaced_count / max(1, chunk_end)
                    if chunk_end >= 100 and fail_ratio > 0.15:
                        raise RuntimeError(
                            f"[{split_name}] Tỷ lệ lỗi tải ảnh quá 15% ({replaced_count}/{chunk_end}), dừng để kiểm tra mạng."
                        )
                else:
                    chunk_images.append(im)

            chunk_texts = [str(updated_items[i]["productDisplayName"]).strip() for i in range(chunk_start, chunk_end)]
            chunk_teacher_texts = [
                str(updated_items[i].get("teacher_caption") or build_teacher_caption(updated_items[i])).strip()
                for i in range(chunk_start, chunk_end)
            ]

            with torch.inference_mode():
                for b0 in range(0, len(chunk_images), batch_size):
                    b1 = min(b0 + batch_size, len(chunk_images))
                    g0, g1 = chunk_start + b0, chunk_start + b1

                    inp_i = processor(images=chunk_images[b0:b1], return_tensors="pt")
                    inp_i = {k: v.to(device) for k, v in inp_i.items()}
                    fi = model.get_image_features(**inp_i)
                    fi = fi.pooler_output if hasattr(fi, "pooler_output") else fi
                    fi = l2_norm_tensor(fi.float())
                    img_vecs[g0:g1] = fi.cpu().numpy().astype(np.float32)

                    inp_t = processor(text=chunk_texts[b0:b1], return_tensors="pt", padding=True, truncation=True)
                    inp_t = {k: v.to(device) for k, v in inp_t.items()}
                    ft = model.get_text_features(**inp_t)
                    ft = ft.pooler_output if hasattr(ft, "pooler_output") else ft
                    ft = l2_norm_tensor(ft.float())
                    txt_vecs[g0:g1] = ft.cpu().numpy().astype(np.float32)

                    inp_tt = processor(text=chunk_teacher_texts[b0:b1], return_tensors="pt", padding=True, truncation=True)
                    inp_tt = {k: v.to(device) for k, v in inp_tt.items()}
                    ftt = model.get_text_features(**inp_tt)
                    ftt = ftt.pooler_output if hasattr(ftt, "pooler_output") else ftt
                    ftt = l2_norm_tensor(ftt.float())
                    teacher_txt_vecs[g0:g1] = ftt.cpu().numpy().astype(np.float32)

            if partial_path and (chunk_end % 512 == 0 or chunk_end == n_total):
                np.savez(
                    partial_path,
                    done_n=np.array(chunk_end, dtype=np.int32),
                    n_total=np.array(n_total, dtype=np.int32),
                    replaced_count=np.array(replaced_count, dtype=np.int32),
                    img_vecs=img_vecs,
                    txt_vecs=txt_vecs,
                    teacher_txt_vecs=teacher_txt_vecs,
                    items_json=np.array(json.dumps(updated_items, ensure_ascii=False)),
                )

            elapsed = time.time() - t0
            done_since_resume = chunk_end - start_idx
            speed = done_since_resume / max(0.1, elapsed)
            eta = (n_total - chunk_end) / max(0.1, speed)
            if chunk_end % 512 == 0 or chunk_end == n_total or chunk_end <= chunk_size:
                print(
                    f"[{split_name}] {chunk_end}/{n_total} mẫu | thay thế={replaced_count} | "
                    f"tốc độ={speed:.1f} mẫu/s | còn ~{eta/60:.1f} phút",
                    flush=True,
                )

    return updated_items, img_vecs, txt_vecs, teacher_txt_vecs, replaced_count


def main():
    t_all = time.time()
    with open(TRAIN_JSON_PATH, "r", encoding="utf-8") as f:
        train_items = json.load(f)
    with open(VAL_JSON_PATH, "r", encoding="utf-8") as f:
        val_items = json.load(f)
    # Chỉ đọc ID từ test_dataset.json để khẳng định bất biến Zero Data Leakage
    with open(TEST_JSON_PATH, "r", encoding="utf-8") as f:
        test_ids = {int(x["id"]) for x in json.load(f)}

    train_ids = {int(x["id"]) for x in train_items}
    val_ids = {int(x["id"]) for x in val_items}
    assert len(train_ids & val_ids) == 0, "Trùng ID giữa Train và Val!"
    assert len(train_ids & test_ids) == 0, "Trùng ID giữa Train và Test!"
    assert len(val_ids & test_ids) == 0, "Trùng ID giữa Val và Test!"
    print(f"Xác minh Zero ID Overlap: Train={len(train_ids)}, Val={len(val_ids)}, Test={len(test_ids)}")

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Đang nạp mô hình {MODEL_NAME} trên thiết bị {device}...", flush=True)
    model = CLIPModel.from_pretrained(MODEL_NAME).to(device)
    processor = CLIPProcessor.from_pretrained(MODEL_NAME)
    model.eval()

    session = make_http_session()
    fallback_pool = FallbackPool(excluded_ids=(train_ids | val_ids | test_ids))

    val_partial = os.path.join(TUNING_DATA_DIR, "kd_partial_val.npz")
    train_partial = os.path.join(TUNING_DATA_DIR, "kd_partial_train.npz")

    val_items_ok, val_img, val_txt, val_teacher_txt, val_rep = encode_split(
        "Validation", val_items, model, processor, device, session, fallback_pool, partial_path=val_partial
    )
    train_items_ok, train_img, train_txt, train_teacher_txt, train_rep = encode_split(
        "Train", train_items, model, processor, device, session, fallback_pool, partial_path=train_partial
    )

    new_train_ids = {int(x["id"]) for x in train_items_ok}
    new_val_ids = {int(x["id"]) for x in val_items_ok}
    assert len(new_train_ids) == len(train_items_ok)
    assert len(new_val_ids) == len(val_items_ok)
    assert len(new_train_ids & new_val_ids) == 0
    assert len(new_train_ids & test_ids) == 0
    assert len(new_val_ids & test_ids) == 0

    if train_rep > 0:
        with open(TRAIN_JSON_PATH, "w", encoding="utf-8") as f:
            json.dump(train_items_ok, f, ensure_ascii=False, indent=2)
    if val_rep > 0:
        with open(VAL_JSON_PATH, "w", encoding="utf-8") as f:
            json.dump(val_items_ok, f, ensure_ascii=False, indent=2)

    np.savez_compressed(
        OUT_NPZ_PATH,
        train_ids=np.array([int(x["id"]) for x in train_items_ok], dtype=np.int64),
        val_ids=np.array([int(x["id"]) for x in val_items_ok], dtype=np.int64),
        train_img=train_img,
        train_txt=train_txt,
        train_teacher_txt=train_teacher_txt,
        val_img=val_img,
        val_txt=val_txt,
        val_teacher_txt=val_teacher_txt,
    )

    for tmp_p in (val_partial, train_partial, OLD_FAKE_CACHE_PATH):
        if os.path.exists(tmp_p):
            os.remove(tmp_p)
            print(f"Đã dọn file tạm/cũ: {tmp_p}")

    # Cập nhật summary nếu có thay thế mẫu ảnh hỏng
    if os.path.exists(SPLIT_SUMMARY_PATH):
        with open(SPLIT_SUMMARY_PATH, "r", encoding="utf-8") as f:
            summary = json.load(f)
        summary["real_embeddings_extracted"] = True
        summary["replaced_broken_images"] = {"train": train_rep, "validation": val_rep}
        with open(SPLIT_SUMMARY_PATH, "w", encoding="utf-8") as f:
            json.dump(summary, f, ensure_ascii=False, indent=2)

    print(
        f"Hoàn tất trích xuất đặc trưng thật trong {(time.time() - t_all)/60:.2f} phút! "
        f"Lưu tại: {OUT_NPZ_PATH}",
        flush=True,
    )


if __name__ == "__main__":
    main()
