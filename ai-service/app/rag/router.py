
from fastapi import APIRouter, HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.models.chat_schemas import ChatRequest, ChatResponse
from app.rag.llm import chat_with_function_calling
from app.rag.product_sync import sync_products
from app.rag.vector_store import get_collection_info

from app.rag.documents.document_sync import (
    sync_policy_documents
)

from app.rag.chat_history_client import (
    create_chat_session,
    check_active_session,
    get_recent_messages,
    save_chat_turn
)

router = APIRouter(
    prefix="/api/v1/ai",
    tags=["RAG Chatbot"]
)

# JWT Bearer cho Swagger UI
# auto_error=False: cho phép chat khi chưa đăng nhập
bearer_scheme = HTTPBearer(
    scheme_name="JWT Bearer",
    description="Nhập JWT của tài khoản đã đăng nhập.",
    auto_error=False
)


@router.get("/rag/products-info")
def get_rag_products_info():
    try:
        info = get_collection_info()
        return {
            "success": True,
            **info
        }
    except Exception as e:
        print(f"[PRODUCT RAG INFO ERROR] {e}")
        return {
            "success": False,
            "exists": False,
            "points_count": 0,
            "status": "error",
            "error": str(e)
        }


@router.post("/rag/sync-products")
def sync_rag_products():
    try:
        total = sync_products()

        return {
            "success": True,
            "message": "Đồng bộ sản phẩm vào Qdrant thành công.",
            "total": total
        }

    except Exception as e:
        print(f"[PRODUCT SYNC ERROR] {e}")

        raise HTTPException(
            status_code=503,
            detail="Không thể đồng bộ sản phẩm."
        )


@router.post("/rag/sync-policies")
def sync_rag_policies():
    try:
        total = sync_policy_documents()

        return {
            "success": True,
            "message": "Đồng bộ tài liệu chính sách thành công.",
            "total": total
        }

    except Exception as e:
        print(f"[POLICY SYNC ERROR] {e}")

        raise HTTPException(
            status_code=503,
            detail="Không thể đồng bộ tài liệu chính sách."
        )


@router.post("/chat", response_model=ChatResponse)
def chat(
    request: ChatRequest,
    credentials: HTTPAuthorizationCredentials | None = Security(
        bearer_scheme
    )
):
    try:
        # Lấy JWT từ Swagger hoặc Frontend
        access_token = None

        if credentials:
            access_token = credentials.credentials

        message = request.message.strip()
        session_id = request.session_id
        history = []

        # Kiểm tra câu hỏi
        if not message:
            raise HTTPException(
                status_code=422,
                detail="Câu hỏi không được để trống."
            )

        # Không cho phép truy cập phiên khi chưa đăng nhập
        if session_id is not None and not access_token:
            raise HTTPException(
                status_code=401,
                detail="Vui lòng đăng nhập."
            )

        # Xử lý lịch sử đối với người dùng đã đăng nhập
        if access_token:

            # Tạo phiên hội thoại mới
            if session_id is None:

                session = create_chat_session(
                    access_token=access_token,
                    title=message
                )

                session_id = session["id"]

            else:

                # Kiểm tra quyền sở hữu và trạng thái phiên
                check_active_session(
                    session_id=session_id,
                    access_token=access_token
                )

            # Lấy 20 tin nhắn gần nhất
            history = get_recent_messages(
                session_id=session_id,
                access_token=access_token
            )

        print(f"[CHAT SESSION] {session_id}")
        print(f"[CHAT HISTORY] {len(history)} messages")

        # Gemini Function Calling
        reply = chat_with_function_calling(
            message=message,
            access_token=access_token,
            history=history
        )

        # Lưu câu hỏi và câu trả lời
        if access_token and session_id is not None:

            save_chat_turn(
                session_id=session_id,
                access_token=access_token,
                message=message,
                reply=reply
            )

            print("[CHAT HISTORY] Saved successfully")

        return ChatResponse(
            success=True,
            message="Chatbot trả lời thành công!",
            reply=reply,
            session_id=session_id
        )

    except HTTPException:
        raise

    except Exception as e:
        print(f"[CHAT ERROR] {type(e).__name__}: {e}")
        err_text = str(e)

        if "GEMINI_API_KEY" in err_text:
            detail = "Chưa cấu hình GEMINI_API_KEY trong file ai-service/.env."
        elif "API_KEY_INVALID" in err_text or "API key not valid" in err_text:
            detail = "GEMINI_API_KEY không hợp lệ. Vui lòng kiểm tra lại trong ai-service/.env."
        elif "429" in err_text or "RESOURCE_EXHAUSTED" in err_text or "quota" in err_text.lower():
            detail = "Gemini API tạm hết hạn mức (quota). Vui lòng thử lại sau."
        elif "404" in err_text and "model" in err_text.lower():
            detail = "Model Gemini cấu hình không tồn tại. Vui lòng kiểm tra GEMINI_MODEL trong ai-service/.env."
        else:
            detail = "Chatbot tạm thời không khả dụng."

        raise HTTPException(
            status_code=503,
            detail=detail
        )
