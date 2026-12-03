
package ecommerce.chat.controller;

import ecommerce.chat.dto.ChatMessageResponse;
import ecommerce.chat.dto.ChatSessionResponse;
import ecommerce.chat.dto.CreateChatSessionRequest;
import ecommerce.chat.dto.SaveChatTurnRequest;
import ecommerce.chat.service.ChatHistoryService;
import ecommerce.security.CustomUserDetails;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/chat")
public class ChatHistoryController {

    private final ChatHistoryService chatHistoryService;

    public ChatHistoryController(
            ChatHistoryService chatHistoryService
    ) {
        this.chatHistoryService = chatHistoryService;
    }

    // 1. Tạo phiên hội thoại
    @PostMapping("/sessions")
    public ResponseEntity<ChatSessionResponse> createSession(
            @AuthenticationPrincipal CustomUserDetails currentUser,
            @Valid @RequestBody CreateChatSessionRequest request
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(chatHistoryService.createSession(
                        currentUser.getUserId(),
                        request
                ));
    }

    // 2. Lấy danh sách phiên hội thoại
    @GetMapping("/sessions")
    public ResponseEntity<List<ChatSessionResponse>> getSessions(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                chatHistoryService.getSessionsByUserId(
                        currentUser.getUserId()
                )
        );
    }

    // 3. Lấy toàn bộ lịch sử tin nhắn
    @GetMapping("/sessions/{sessionId}/messages")
    public ResponseEntity<List<ChatMessageResponse>> getMessages(
            @AuthenticationPrincipal CustomUserDetails currentUser,
            @PathVariable Long sessionId
    ) {
        return ResponseEntity.ok(
                chatHistoryService.getMessages(
                        currentUser.getUserId(),
                        sessionId
                )
        );
    }

    // 4. Lấy lịch sử gần nhất cho AI
    @GetMapping("/sessions/{sessionId}/messages/recent")
    public ResponseEntity<List<ChatMessageResponse>> getRecentMessages(
            @AuthenticationPrincipal CustomUserDetails currentUser,
            @PathVariable Long sessionId
    ) {
        return ResponseEntity.ok(
                chatHistoryService.getRecentMessages(
                        currentUser.getUserId(),
                        sessionId
                )
        );
    }

    // 5. Kết thúc phiên hội thoại
    @PatchMapping("/sessions/{sessionId}/end")
    public ResponseEntity<ChatSessionResponse> endSession(
            @AuthenticationPrincipal CustomUserDetails currentUser,
            @PathVariable Long sessionId
    ) {
        return ResponseEntity.ok(
                chatHistoryService.endSession(
                        currentUser.getUserId(),
                        sessionId
                )
        );
    }

    // 6. Lưu một lượt hội thoại
    @PostMapping("/sessions/{sessionId}/turns")
    public ResponseEntity<ChatSessionResponse> saveChatTurn(
            @AuthenticationPrincipal CustomUserDetails currentUser,
            @PathVariable Long sessionId,
            @Valid @RequestBody SaveChatTurnRequest request
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(chatHistoryService.saveChatTurn(
                        currentUser.getUserId(),
                        sessionId,
                        request
                ));
    }
}
