
import os
from functools import lru_cache

from dotenv import load_dotenv
from qdrant_client import QdrantClient, models

from app.rag.embedding import MODEL_NAME, get_vector_size

load_dotenv()

COLLECTION = os.getenv(
    "QDRANT_COLLECTION",
    "fashion_rag_products"
)


@lru_cache(maxsize=1)
def get_qdrant_client():
    return QdrantClient(
        url=os.getenv(
            "QDRANT_URL",
            "http://127.0.0.1:6333"
        ),
        timeout=30
    )


def ensure_collection():
    client = get_qdrant_client()

    if not client.collection_exists(COLLECTION):
        client.create_collection(
            collection_name=COLLECTION,
            vectors_config=models.VectorParams(
                size=get_vector_size(),
                distance=models.Distance.COSINE
            )
        )

    else:
        info = client.get_collection(COLLECTION)
        actual_size = info.config.params.vectors.size

        if actual_size != get_vector_size():
            raise RuntimeError(
                "Kích thước vector không khớp với collection. "
                "Hãy kiểm tra embedding model."
            )


def upsert_products(points):
    ensure_collection()

    if not points:
        return

    get_qdrant_client().upsert(
        collection_name=COLLECTION,
        points=points,
        wait=True
    )


def search_products(vector, top_k=5, query_filter=None):
    # Không kiểm tra collection mỗi lần tìm kiếm.
    # Collection phải được tạo trước khi chatbot truy vấn.

    result = get_qdrant_client().query_points(
        collection_name=COLLECTION,
        query=vector,
        query_filter=query_filter,
        limit=top_k,
        with_payload=True
    )

    return result.points


def get_collection_info() -> dict:
    client = get_qdrant_client()

    if not client.collection_exists(COLLECTION):
        return {
            "exists": False,
            "collection": COLLECTION,
            "model": MODEL_NAME,
            "vector_size": 384,
            "distance": "Cosine",
            "points_count": 0,
            "status": "not_created"
        }

    info = client.get_collection(COLLECTION)
    vectors_cfg = info.config.params.vectors
    vector_size = getattr(vectors_cfg, "size", 384)
    distance = getattr(vectors_cfg, "distance", "Cosine")
    status_val = getattr(info.status, "value", str(info.status))
    distance_val = getattr(distance, "value", str(distance))

    return {
        "exists": True,
        "collection": COLLECTION,
        "model": MODEL_NAME,
        "vector_size": vector_size,
        "distance": distance_val,
        "points_count": info.points_count or 0,
        "status": status_val
    }
