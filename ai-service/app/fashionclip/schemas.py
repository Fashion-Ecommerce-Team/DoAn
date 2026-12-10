from pydantic import BaseModel, Field
from typing import List, Optional

# --- 1. Embedding Schemas ---
class TextEmbedRequest(BaseModel):
    text: str = Field(..., description="Văn bản hoặc từ khóa cần mã hóa", example="Áo thun oversize streetwear màu đen")

class TextEmbedResponse(BaseModel):
    success: bool = True
    text: str
    dimension: int = 512
    embedding: List[float]

class ImageUrlEmbedRequest(BaseModel):
    imageUrl: str = Field(..., description="Đường dẫn URL của hình ảnh cần mã hóa")

class ImageEmbedResponse(BaseModel):
    success: bool = True
    dimension: int = 512
    embedding: List[float]
    isFashion: bool = True
    fashionScore: Optional[float] = None
    nonFashionScore: Optional[float] = None

class ImageUrlBatchEmbedRequest(BaseModel):
    imageUrls: List[str] = Field(..., description="Danh sách URL hình ảnh cần mã hóa theo batch")
    batchSize: int = Field(default=32, ge=1, le=128, description="Kích thước batch đưa vào model")
    maxWorkers: int = Field(default=16, ge=1, le=64, description="Số luồng tải ảnh song song")
    useTta: bool = Field(default=False, description="Bật TTA 2 góc nhìn (chính xác hơn chút nhưng chậm gấp 2)")

class ImageUrlBatchItemResult(BaseModel):
    imageUrl: str
    success: bool
    embedding: Optional[List[float]] = None
    error: Optional[str] = None

class ImageUrlBatchEmbedResponse(BaseModel):
    success: bool = True
    dimension: int = 512
    total: int
    succeeded: int
    failed: int
    results: List[ImageUrlBatchItemResult]

# --- 2. Catalog & Search Schemas (Tương thích với Backend E-commerce) ---
class ProductItem(BaseModel):
    id: int
    name: str
    imageUrl: Optional[str] = None
    category: Optional[str] = None
    brand: Optional[str] = None

class SyncCatalogRequest(BaseModel):
    products: List[ProductItem]

class SyncCatalogResponse(BaseModel):
    success: bool = True
    message: str
    indexed_total: int

class SearchResultItem(BaseModel):
    productId: int
    similarity: float

class SearchResponse(BaseModel):
    success: bool = True
    message: str
    total: int
    results: List[SearchResultItem]

