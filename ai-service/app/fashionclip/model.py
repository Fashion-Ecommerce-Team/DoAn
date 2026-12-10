import io
import os
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
import requests
from requests.adapters import HTTPAdapter
import numpy as np
import torch
from PIL import Image
from typing import List, Dict, Optional, Tuple
from transformers import CLIPProcessor, CLIPModel

from app.core.config import settings
from app.core.logging import logger
from app.fashionclip.schemas import ProductItem, SearchResultItem

class FashionClipModel:
    """Quản lý nạp model Fashion-CLIP, sinh vector embedding 512 chiều và tìm kiếm tương đồng."""

    def __init__(self, model_name: Optional[str] = None):
        self.model_name = model_name or settings.FASHION_CLIP_MODEL_NAME
        logger.info(f"Đang nạp mô hình Fashion-CLIP: {self.model_name}...")

        if settings.DEVICE == "auto":
            self.device = "cuda" if torch.cuda.is_available() else "cpu"
        else:
            self.device = settings.DEVICE

        self.model = CLIPModel.from_pretrained(self.model_name).to(self.device)
        self.processor = CLIPProcessor.from_pretrained(self.model_name)
        self.model.eval()
        logger.info(f"Fashion-CLIP đã sẵn sàng trên thiết bị: {self.device}")

        # Pooled HTTP session cho tải ảnh đa luồng tốc độ cao
        self._http_session = requests.Session()
        adapter = HTTPAdapter(pool_connections=32, pool_maxsize=64, max_retries=1)
        self._http_session.mount("http://", adapter)
        self._http_session.mount("https://", adapter)
        self._http_session.headers.update({
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        })

        # Optional tuned KD projection weights (lambda=0.001, beta=0.80, k_svd=384)
        self.kd_img_proj: Optional[np.ndarray] = None
        self.kd_txt_proj: Optional[np.ndarray] = None
        self._load_kd_projection_weights()

        # In-memory vector store: productId -> 512-dim vector float32
        self.product_vectors: Dict[int, np.ndarray] = {}
        self.product_metadata: Dict[int, ProductItem] = {}
        self._load_cache()

        # Zero-shot fashion domain guard prompt vectors (lazy-cached)
        self._fashion_prompt_vecs: Optional[np.ndarray] = None
        self._non_fashion_prompt_vecs: Optional[np.ndarray] = None

    def _load_kd_projection_weights(self):
        """Tự động nạp trọng số projection sau tuning (kd_projection_weights.npz) nếu tồn tại."""
        kd_path = settings.KD_WEIGHTS_FILE
        if not kd_path or not os.path.exists(kd_path):
            return
        try:
            data = np.load(kd_path)
            if "img_proj_weight" in data and "txt_proj_weight" in data:
                self.kd_img_proj = data["img_proj_weight"].astype(np.float32)
                self.kd_txt_proj = data["txt_proj_weight"].astype(np.float32)
                logger.info(f"Đã nạp trọng số Fashion-CLIP tuning từ: {kd_path}")
        except Exception as e:
            logger.warning(f"Không thể nạp trọng số tuning ({kd_path}): {e}")

    def _apply_projection(self, vec: np.ndarray, proj: Optional[np.ndarray]) -> np.ndarray:
        if proj is None:
            return vec
        projected = proj @ vec
        norm = np.linalg.norm(projected)
        if norm > 0:
            projected = projected / norm
        return projected.astype(np.float32)

    def _load_cache(self):
        """Tải các vector embeddings đã tính toán sẵn từ file cache (.npz)"""
        cache_path = settings.CACHE_FILE
        if os.path.exists(cache_path):
            try:
                data = np.load(cache_path, allow_pickle=True)
                ids = data["ids"]
                vectors = data["vectors"]
                for pid, vec in zip(ids, vectors):
                    self.product_vectors[int(pid)] = vec
                logger.info(f"Đã nạp {len(self.product_vectors)} embeddings sản phẩm từ cache: {cache_path}")
            except Exception as e:
                logger.warning(f"Không thể nạp cache: {e}")

    def _save_cache(self):
        """Lưu trữ vector embeddings xuống file cache (.npz) để khởi động nhanh"""
        try:
            cache_path = settings.CACHE_FILE
            ids = np.array(list(self.product_vectors.keys()))
            vectors = np.array(list(self.product_vectors.values()))
            np.savez_compressed(cache_path, ids=ids, vectors=vectors)
            logger.info(f"Đã lưu cache {len(ids)} vector sản phẩm tại: {cache_path}")
        except Exception as e:
            logger.error(f"Lỗi khi lưu cache vector: {e}")

    def encode_text(self, text: str) -> np.ndarray:
        """Trích xuất vector đặc trưng 512 chiều từ văn bản, đã chuẩn hóa L2."""
        if not text or not text.strip():
            return np.zeros(settings.VECTOR_DIMENSION, dtype=np.float32)

        inputs = self.processor(text=[text.strip()], return_tensors="pt", padding=True, truncation=True)
        inputs = {k: v.to(self.device) for k, v in inputs.items()}
        with torch.no_grad():
            out = self.model.get_text_features(**inputs)
            feat = out.pooler_output if hasattr(out, "pooler_output") else out
            feat = feat / feat.norm(p=2, dim=-1, keepdim=True)
            vec = feat.cpu().numpy()[0].astype(np.float32)
            return self._apply_projection(vec, self.kd_txt_proj)

    def encode_image(self, image: Image.Image, use_tta: bool = True) -> np.ndarray:
        """Trích xuất vector đặc trưng 512 chiều từ ảnh PIL, đã chuẩn hóa L2."""
        if image.mode != "RGB":
            image = image.convert("RGB")

        views = [image]
        if use_tta and min(image.size) >= 64:
            w, h = image.size
            crop_ratio = 0.86
            dx, dy = int(w * (1.0 - crop_ratio) / 2), int(h * (1.0 - crop_ratio) / 2)
            if w - 2 * dx >= 32 and h - 2 * dy >= 32:
                views.append(image.crop((dx, dy, w - dx, h - dy)))

        inputs = self.processor(images=views, return_tensors="pt")
        inputs = {k: v.to(self.device) for k, v in inputs.items()}
        with torch.no_grad():
            out = self.model.get_image_features(**inputs)
            feat = out.pooler_output if hasattr(out, "pooler_output") else out
            feat = feat / feat.norm(p=2, dim=-1, keepdim=True)
            if feat.shape[0] > 1:
                combined = 0.65 * feat[0] + 0.35 * feat[1]
                combined = combined / combined.norm(p=2, dim=-1, keepdim=True)
                vec = combined.cpu().numpy().astype(np.float32)
            else:
                vec = feat.cpu().numpy()[0].astype(np.float32)
            return self._apply_projection(vec, self.kd_img_proj)

    def _apply_projection_batch(self, mat: np.ndarray, proj: Optional[np.ndarray]) -> np.ndarray:
        if proj is None or mat.size == 0:
            return mat
        projected = mat @ proj.T
        norms = np.linalg.norm(projected, axis=-1, keepdims=True)
        norms = np.where(norms > 0, norms, 1.0)
        return (projected / norms).astype(np.float32)

    def _autocast_ctx(self):
        if self.device == "cuda":
            return torch.amp.autocast("cuda", dtype=torch.float16)
        return nullcontext()

    def encode_images_batch(
        self,
        images: List[Image.Image],
        batch_size: int = 32,
        use_tta: bool = False
    ) -> np.ndarray:
        """Trích xuất vector 512 chiều theo batch (tối ưu tốc độ GPU/CPU)."""
        if not images:
            return np.zeros((0, settings.VECTOR_DIMENSION), dtype=np.float32)

        rgb_images = [img.convert("RGB") if img.mode != "RGB" else img for img in images]
        all_vecs: List[np.ndarray] = []

        with torch.inference_mode(), self._autocast_ctx():
            for start in range(0, len(rgb_images), batch_size):
                chunk = rgb_images[start:start + batch_size]
                inputs = self.processor(images=chunk, return_tensors="pt")
                inputs = {k: v.to(self.device) for k, v in inputs.items()}
                out = self.model.get_image_features(**inputs)
                feat = out.pooler_output if hasattr(out, "pooler_output") else out
                feat = feat.float()
                feat = feat / feat.norm(p=2, dim=-1, keepdim=True)

                if use_tta:
                    crops = []
                    for img in chunk:
                        w, h = img.size
                        crop_ratio = 0.86
                        dx, dy = int(w * (1.0 - crop_ratio) / 2), int(h * (1.0 - crop_ratio) / 2)
                        if min(w, h) >= 64 and w - 2 * dx >= 32 and h - 2 * dy >= 32:
                            crops.append(img.crop((dx, dy, w - dx, h - dy)))
                        else:
                            crops.append(img)
                    crop_inputs = self.processor(images=crops, return_tensors="pt")
                    crop_inputs = {k: v.to(self.device) for k, v in crop_inputs.items()}
                    crop_out = self.model.get_image_features(**crop_inputs)
                    crop_feat = crop_out.pooler_output if hasattr(crop_out, "pooler_output") else crop_out
                    crop_feat = crop_feat.float()
                    crop_feat = crop_feat / crop_feat.norm(p=2, dim=-1, keepdim=True)
                    feat = 0.65 * feat + 0.35 * crop_feat
                    feat = feat / feat.norm(p=2, dim=-1, keepdim=True)

                all_vecs.append(feat.cpu().numpy().astype(np.float32))

        mat = np.vstack(all_vecs)
        return self._apply_projection_batch(mat, self.kd_img_proj)

    def _download_single_url(self, idx_url: Tuple[int, str]) -> Tuple[int, str, Optional[Image.Image], Optional[str]]:
        idx, url = idx_url
        try:
            img = self.load_image_from_url(url)
            return idx, url, img, None
        except Exception as e:
            return idx, url, None, str(e)

    def embed_image_urls_batch(
        self,
        urls: List[str],
        batch_size: int = 32,
        max_workers: int = 16,
        use_tta: bool = False
    ) -> List[Dict]:
        """Tải ảnh đa luồng từ danh sách URL và mã hóa theo batch."""
        if not urls:
            return []

        workers = min(max_workers, max(1, len(urls)))
        results: List[Optional[Dict]] = [None] * len(urls)
        ok_indices: List[int] = []
        ok_images: List[Image.Image] = []

        with ThreadPoolExecutor(max_workers=workers) as executor:
            for idx, url, img, err in executor.map(self._download_single_url, enumerate(urls)):
                if img is not None:
                    ok_indices.append(idx)
                    ok_images.append(img)
                else:
                    results[idx] = {
                        "imageUrl": url,
                        "success": False,
                        "embedding": None,
                        "error": err or "Không thể tải ảnh",
                    }

        if ok_images:
            vectors = self.encode_images_batch(ok_images, batch_size=batch_size, use_tta=use_tta)
            for idx, vec in zip(ok_indices, vectors):
                results[idx] = {
                    "imageUrl": urls[idx],
                    "success": True,
                    "embedding": vec.tolist(),
                    "error": None,
                }

        return [r for r in results if r is not None]

    def load_image_from_bytes(self, data: bytes) -> Image.Image:
        """Chuyển đổi dữ liệu nhị phân (bytes) thành đối tượng PIL Image."""
        return Image.open(io.BytesIO(data))

    def load_image_from_url(self, url: str) -> Image.Image:
        """Tải hình ảnh từ đường dẫn URL bằng session pool."""
        target_url = url.strip()
        if target_url.startswith("http://assets.myntassets.com"):
            target_url = target_url.replace("http://assets.myntassets.com", "https://assets.myntassets.com")
        resp = self._http_session.get(target_url, timeout=15)
        resp.raise_for_status()
        img = Image.open(io.BytesIO(resp.content))
        img.load()
        return img

    def sync_catalog(self, products: List[ProductItem]) -> int:
        """Đồng bộ và tính toán vector cho toàn bộ danh mục sản phẩm."""
        count = 0
        for p in products:
            self.product_metadata[p.id] = p
            if p.id in self.product_vectors:
                continue

            vector = None
            if p.imageUrl:
                try:
                    img = self.load_image_from_url(p.imageUrl)
                    vector = self.encode_image(img)
                except Exception as e:
                    logger.warning(f"Lỗi tải ảnh sản phẩm {p.id}: {e}")

            if vector is None:
                desc = f"{p.name} {p.category or ''} {p.brand or ''}".strip()
                vector = self.encode_text(desc)

            self.product_vectors[p.id] = vector
            count += 1

        if count > 0:
            self._save_cache()
        return len(self.product_vectors)

    def search_by_vector(
        self,
        query_vector: np.ndarray,
        candidate_ids: Optional[List[int]] = None,
        top_k: int = 20
    ) -> List[SearchResultItem]:
        """Tính Cosine Similarity giữa query_vector và kho vector sản phẩm."""
        if not self.product_vectors:
            return []

        if candidate_ids is not None and len(candidate_ids) > 0:
            candidate_set = set(candidate_ids)
            target_ids = [pid for pid in self.product_vectors.keys() if pid in candidate_set]
        else:
            target_ids = list(self.product_vectors.keys())

        if not target_ids:
            return []

        mat = np.array([self.product_vectors[pid] for pid in target_ids], dtype=np.float32)
        sims = np.dot(mat, query_vector)

        top_indices = np.argsort(-sims)[:top_k]
        results = []
        for idx in top_indices:
            score = float(sims[idx])
            score_clamped = max(0.0, min(1.0, (score + 1.0) / 2.0))
            results.append(SearchResultItem(productId=target_ids[idx], similarity=round(score_clamped, 4)))

        return results

    def _ensure_domain_prompts(self):
        """Mã hóa một lần các prompt zero-shot để nhận diện ảnh thuộc miền thời trang hay ngoài miền."""
        if self._fashion_prompt_vecs is not None and self._non_fashion_prompt_vecs is not None:
            return

        fashion_prompts = [
            "a photo of fashion clothing, shirt, t-shirt, polo, jacket, hoodie, sweater, dress, skirt, pants, jeans, shorts, or apparel",
            "a photo of shoes, sneakers, sandals, heels, boots, flip flops, or footwear",
            "a photo of a fashion accessory, wristwatch, handbag, backpack, wallet, sunglasses, cap, hat, belt, tie, scarf, or jewelry",
        ]
        non_fashion_prompts = [
            "a photo of a motorcycle, scooter, car, truck, bicycle, or vehicle",
            "a photo of food, drink, meal, fruit, vegetable, or dish",
            "a photo of an animal, dog, cat, bird, fish, or wildlife",
            "a photo of a building, house, street landscape, mountain, tree, or nature scenery",
            "a photo of a smartphone, laptop, computer, camera, television, or electronic device",
            "a photo of furniture, chair, table, sofa, bed, or home appliance",
        ]

        self._fashion_prompt_vecs = np.stack([self.encode_text(p) for p in fashion_prompts], axis=0)
        self._non_fashion_prompt_vecs = np.stack([self.encode_text(p) for p in non_fashion_prompts], axis=0)

    def check_fashion_domain(self, image_vec: np.ndarray, margin_threshold: float = -0.015) -> Tuple[bool, float, float]:
        """Kiểm tra zero-shot xem ảnh có thuộc miền thời trang/phụ kiện hay là vật thể ngoài miền (xe cộ, động vật, đồ ăn...)."""
        try:
            self._ensure_domain_prompts()
            f_score = float(np.max(self._fashion_prompt_vecs @ image_vec))
            nf_score = float(np.max(self._non_fashion_prompt_vecs @ image_vec))
            is_fashion = (f_score - nf_score) >= margin_threshold
            return is_fashion, round(f_score, 4), round(nf_score, 4)
        except Exception as e:
            logger.warning(f"Lỗi kiểm tra miền thời trang (mặc định cho phép): {e}")
            return True, 0.0, 0.0

    def search_by_image(self, image: Image.Image, candidate_ids: Optional[List[int]] = None, top_k: int = 20) -> List[SearchResultItem]:
        query_vec = self.encode_image(image)
        is_fashion, f_score, nf_score = self.check_fashion_domain(query_vec)
        if not is_fashion:
            logger.info(f"Bỏ qua ảnh ngoài miền thời trang (fashion={f_score}, non_fashion={nf_score})")
            return []
        return self.search_by_vector(query_vec, candidate_ids, top_k)

    def search_by_text(self, text: str, candidate_ids: Optional[List[int]] = None, top_k: int = 20) -> List[SearchResultItem]:
        query_vec = self.encode_text(text)
        return self.search_by_vector(query_vec, candidate_ids, top_k)

    def search_hybrid(
        self,
        image: Optional[Image.Image],
        text: Optional[str],
        image_weight: float = settings.HYBRID_IMAGE_WEIGHT,
        candidate_ids: Optional[List[int]] = None,
        top_k: int = 20
    ) -> List[SearchResultItem]:
        img_vec = self.encode_image(image) if image is not None else None
        if img_vec is not None:
            is_fashion, f_score, nf_score = self.check_fashion_domain(img_vec)
            if not is_fashion:
                logger.info(f"Bỏ qua tìm kiếm hybrid vì ảnh ngoài miền thời trang (fashion={f_score}, non_fashion={nf_score})")
                return []
        txt_vec = self.encode_text(text) if (text and text.strip()) else None

        if img_vec is not None and txt_vec is not None:
            w_img = float(image_weight)
            w_txt = 1.0 - w_img
            hybrid_vec = w_img * img_vec + w_txt * txt_vec
            norm = np.linalg.norm(hybrid_vec)
            if norm > 0:
                hybrid_vec = hybrid_vec / norm
            query_vec = hybrid_vec
        elif img_vec is not None:
            query_vec = img_vec
        elif txt_vec is not None:
            query_vec = txt_vec
        else:
            return []

        return self.search_by_vector(query_vec, candidate_ids, top_k)

# Global Singleton
_fashion_clip_model: Optional[FashionClipModel] = None

def get_fashion_clip_model() -> FashionClipModel:
    global _fashion_clip_model
    if _fashion_clip_model is None:
        _fashion_clip_model = FashionClipModel()
    return _fashion_clip_model

