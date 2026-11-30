
import os
import httpx

from dotenv import load_dotenv
from fastapi import HTTPException

load_dotenv()

SPRING_BOOT_URL = os.getenv(
    "SPRING_BOOT_URL",
    "http://localhost:8080"
).rstrip("/")


def request_backend(method, path, access_token, **kwargs):
    headers = {
        "Authorization": f"Bearer {access_token}"
    }

    try:
        response = httpx.request(
            method=method,
            url=f"{SPRING_BOOT_URL}{path}",
            headers=headers,
            timeout=15.0,
            **kwargs
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=503,
            detail="Không thể kết nối hệ thống lịch sử hội thoại."
        )

    if response.status_code in (401, 403, 404, 409):
        raise HTTPException(
            status_code=response.status_code,
            detail="Không thể truy cập hoặc cập nhật phiên hội thoại."
        )

    if not response.is_success:
        raise HTTPException(
            status_code=502,
            detail="Hệ thống lịch sử hội thoại gặp lỗi."
        )

    return response.json()


# 1. Tạo phiên hội thoại mới
def create_chat_session(
    access_token: str,
    title: str
) -> dict:

    return request_backend(
        "POST",
        "/api/v1/chat/sessions",
        access_token,
        json={"title": title[:100]}
    )


# 2. Kiểm tra trạng thái phiên hội thoại
def check_active_session(
    session_id: int,
    access_token: str
):
    sessions = request_backend(
        "GET",
        "/api/v1/chat/sessions",
        access_token
    )

    session = next(
        (
            item for item in sessions
            if item.get("id") == session_id
        ),
        None
    )

    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Không tìm thấy phiên hội thoại."
        )

    if session.get("status") != "ACTIVE":
        raise HTTPException(
            status_code=409,
            detail="Phiên hội thoại đã kết thúc."
        )


# 3. Lấy 20 tin nhắn gần nhất
def get_recent_messages(
    session_id: int,
    access_token: str
) -> list[dict]:

    return request_backend(
        "GET",
        f"/api/v1/chat/sessions/{session_id}/messages/recent",
        access_token
    )


# 4. Lưu câu hỏi và câu trả lời
def save_chat_turn(
    session_id: int,
    access_token: str,
    message: str,
    reply: str
) -> dict:

    return request_backend(
        "POST",
        f"/api/v1/chat/sessions/{session_id}/turns",
        access_token,
        json={
            "message": message,
            "reply": reply
        }
    )
