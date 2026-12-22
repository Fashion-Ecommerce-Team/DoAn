from contextlib import asynccontextmanager
import time

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.logging import logger
from app.core.exceptions import (
    AIServiceException,
    ai_service_exception_handler,
    global_exception_handler,
)

# FashionCLIP
from app.fashionclip.router import router as fashionclip_router
from app.fashionclip.model import get_fashion_clip_model

# BKAI Embedding
from app.bkai.router import router as bkai_router

# Chatbot RAG
from app.rag.router import router as rag_router
from app.rag.embedding import embed_text
from app.rag.documents.document_embedding import embed_document


def warmup_rag_models():
    total_start = time.perf_counter()

    # Warm-up MiniLM dùng cho RAG sản phẩm
    try:
        start = time.perf_counter()
        logger.info("[WARMUP] Đang làm nóng MiniLM...")
        embed_text("Áo sơ mi nam")
        logger.info(
            f"[WARMUP] MiniLM đã sẵn sàng: "
            f"{time.perf_counter() - start:.3f}s"
        )
    except Exception as e:
        logger.warning(f"[WARMUP ERROR] MiniLM: {e}")

    # Warm-up BKAI dùng cho RAG chính sách
    try:
        start = time.perf_counter()
        logger.info("[WARMUP] Đang làm nóng BKAI...")
        embed_document("Chính sách đổi trả sản phẩm")
        logger.info(
            f"[WARMUP] BKAI đã sẵn sàng: "
            f"{time.perf_counter() - start:.3f}s"
        )
    except Exception as e:
        logger.warning(f"[WARMUP ERROR] BKAI: {e}")

    logger.info(
        f"[WARMUP] Tổng thời gian warm-up RAG: "
        f"{time.perf_counter() - total_start:.3f}s"
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(
        "Khởi động AI Service... "
        "Đang làm nóng mô hình Fashion-CLIP."
    )

    get_fashion_clip_model()

    # Làm nóng hai model embedding của chatbot trước khi nhận request
    warmup_rag_models()

    yield

    logger.info(
        "AI Service đang tắt và giải phóng tài nguyên."
    )


app = FastAPI(
    title=settings.PROJECT_NAME,
    description=(
        "Multimodal Fashion Search, "
        "BKAI Embedding & RAG Chatbot Service"
    ),
    version=settings.VERSION,
    lifespan=lifespan,
)


# ==========================================
# CORS
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# EXCEPTION HANDLERS
# ==========================================

app.add_exception_handler(
    AIServiceException,
    ai_service_exception_handler
)

app.add_exception_handler(
    Exception,
    global_exception_handler
)


# ==========================================
# FASHIONCLIP ROUTERS
# ==========================================

app.include_router(
    fashionclip_router,
    prefix="/api/v1/fashionclip",
    tags=["Fashion-CLIP"]
)

app.include_router(
    fashionclip_router,
    prefix="/api/v1/ai",
    tags=["Legacy Backend Compatibility"]
)

app.include_router(
    fashionclip_router,
    tags=["Root Compatibility"]
)


# ==========================================
# BKAI EMBEDDING ROUTERS
# ==========================================

app.include_router(
    bkai_router,
    prefix="/api/v1/bkai",
    tags=["BKAI Policy Embedding"]
)

app.include_router(
    bkai_router,
    prefix="/api/v1/embedding",
    tags=["Text Embedding"]
)


# ==========================================
# RAG CHATBOT ROUTER
# ==========================================

app.include_router(
    rag_router
)


# ==========================================
# HEALTH CHECK
# ==========================================

@app.get("/health", tags=["Health"])
def health_check():
    model = get_fashion_clip_model()

    return {
        "status": "UP",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "fashionclip_model": model.model_name,
        "fashionclip_dimension": settings.VECTOR_DIMENSION,
        "hybrid_image_weight": settings.HYBRID_IMAGE_WEIGHT,
        "kd_projection_loaded": model.kd_img_proj is not None,
        "tuning_params": {
            "lambda_img": settings.TUNING_LAMBDA_IMG,
            "beta_img": settings.TUNING_BETA_IMG,
            "k_svd": settings.TUNING_K_SVD,
        },
        "bkai_model": settings.BKAI_MODEL_NAME,
        "bkai_dimension": settings.BKAI_VECTOR_DIMENSION,
        "device": model.device,
        "indexed_products": len(model.product_vectors),
    }


# ==========================================
# ROOT
# ==========================================

@app.get("/", tags=["Root"])
def root():
    return {
        "message": (
            f"{settings.PROJECT_NAME} đang hoạt động!"
        ),
        "docs_url": "/docs",
        "modules": [
            "fashionclip",
            "bkai-bi-encoder",
            "rag-chatbot"
        ],
    }
