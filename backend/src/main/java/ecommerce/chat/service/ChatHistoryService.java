
package ecommerce.chat.service;

import ecommerce.chat.entity.UserChatMessage;
import ecommerce.chat.entity.UserChatSession;

import ecommerce.chat.dto.ChatMessageResponse;
import ecommerce.chat.dto.ChatSessionResponse;
import ecommerce.chat.dto.CreateChatSessionRequest;
import ecommerce.chat.dto.SaveChatTurnRequest;

import ecommerce.chat.repository.ChatMessageRepository;
import ecommerce.chat.repository.ChatSessionRepository;

import jakarta.persistence.EntityManager;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

@Service
public class ChatHistoryService {

    private final ChatSessionRepository sessionRepository;
    private final ChatMessageRepository messageRepository;
    private final EntityManager entityManager;

    public ChatHistoryService(
            ChatSessionRepository sessionRepository,
            ChatMessageRepository messageRepository,
            EntityManager entityManager
    ) {
        this.sessionRepository = sessionRepository;
        this.messageRepository = messageRepository;
        this.entityManager = entityManager;
    }

    // 1. Tạo phiên hội thoại mới
    @Transactional
    public ChatSessionResponse createSession(
            Long userId,
            CreateChatSessionRequest request
    ) {
        UserChatSession session = new UserChatSession();

        session.setUserId(userId);
        session.setSessionToken(UUID.randomUUID().toString());

        String title = request.title();

        session.setTitle(
                title == null || title.isBlank()
                        ? "Cuộc trò chuyện mới"
                        : title.trim()
        );

        session.setMessageCount(0);
        session.setTotalTokens(0);
        session.setStatus("ACTIVE");

        UserChatSession savedSession =
                sessionRepository.saveAndFlush(session);

        entityManager.refresh(savedSession);

        return toSessionResponse(savedSession);
    }

    // 2. Lấy danh sách phiên hội thoại của người dùng
    @Transactional(readOnly = true)
    public List<ChatSessionResponse> getSessionsByUserId(
            Long userId
    ) {
        return sessionRepository
                .findByUserIdOrderByStartedAtDesc(userId)
                .stream()
                .map(this::toSessionResponse)
                .toList();
    }

    // 3. Lấy toàn bộ lịch sử tin nhắn của một phiên
    @Transactional(readOnly = true)
    public List<ChatMessageResponse> getMessages(
            Long userId,
            Long sessionId
    ) {
        getOwnedSession(userId, sessionId);

        return messageRepository
                .findBySessionIdOrderByIdAsc(sessionId)
                .stream()
                .map(this::toMessageResponse)
                .toList();
    }

    // 4. Lấy 20 tin nhắn gần nhất làm ngữ cảnh cho AI
    @Transactional(readOnly = true)
    public List<ChatMessageResponse> getRecentMessages(
            Long userId,
            Long sessionId
    ) {
        getOwnedSession(userId, sessionId);

        List<UserChatMessage> messages = new ArrayList<>(
                messageRepository
                        .findTop20BySessionIdOrderByIdDesc(sessionId)
        );

        Collections.reverse(messages);

        return messages.stream()
                .map(this::toMessageResponse)
                .toList();
    }

    // 5. Kết thúc phiên hội thoại
    @Transactional
    public ChatSessionResponse endSession(
            Long userId,
            Long sessionId
    ) {
        UserChatSession session =
                getOwnedSession(userId, sessionId);

        if (!"ENDED".equals(session.getStatus())) {

            session.setStatus("ENDED");
            session.setEndedAt(LocalDateTime.now());

            sessionRepository.save(session);
        }

        return toSessionResponse(session);
    }

    // 6. Lưu câu hỏi và câu trả lời của chatbot
    @Transactional
    public ChatSessionResponse saveChatTurn(
            Long userId,
            Long sessionId,
            SaveChatTurnRequest request
    ) {
        UserChatSession session =
                getOwnedSession(userId, sessionId);

        // Khóa bản ghi khi cập nhật phiên hội thoại
        entityManager.refresh(
                session,
                jakarta.persistence.LockModeType.PESSIMISTIC_WRITE
        );

        // Không cho phép lưu vào phiên đã kết thúc
        if (!"ACTIVE".equals(session.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Phiên hội thoại đã kết thúc"
            );
        }

        // Lưu câu hỏi của người dùng
        UserChatMessage userMessage = new UserChatMessage();

        userMessage.setSessionId(sessionId);
        userMessage.setRole("user");
        userMessage.setContent(request.message().trim());
        userMessage.setTokensUsed(0);

        messageRepository.save(userMessage);

        // Lưu câu trả lời của chatbot
        UserChatMessage assistantMessage = new UserChatMessage();

        assistantMessage.setSessionId(sessionId);
        assistantMessage.setRole("assistant");
        assistantMessage.setContent(request.reply().trim());
        assistantMessage.setTokensUsed(0);

        messageRepository.save(assistantMessage);

        messageRepository.flush();

        // Cập nhật số lượng tin nhắn
        session.setMessageCount(
                Math.toIntExact(
                        messageRepository.countBySessionId(sessionId)
                )
        );

        sessionRepository.save(session);

        return toSessionResponse(session);
    }

    // 7. Kiểm tra quyền sở hữu phiên hội thoại
    private UserChatSession getOwnedSession(
            Long userId,
            Long sessionId
    ) {
        return sessionRepository
                .findByIdAndUserId(sessionId, userId)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Không tìm thấy phiên hội thoại"
                        )
                );
    }

    // 8. Chuyển ChatSession Entity sang DTO
    private ChatSessionResponse toSessionResponse(
            UserChatSession session
    ) {
        return new ChatSessionResponse(
                session.getId(),
                session.getUserId(),
                session.getSessionToken(),
                session.getTitle(),
                session.getMessageCount(),
                session.getTotalTokens(),
                session.getStatus(),
                session.getStartedAt(),
                session.getEndedAt()
        );
    }

    // 9. Chuyển ChatMessage Entity sang DTO
    private ChatMessageResponse toMessageResponse(
            UserChatMessage message
    ) {
        return new ChatMessageResponse(
                message.getId(),
                message.getSessionId(),
                message.getRole(),
                message.getContent(),
                message.getTokensUsed(),
                message.getCreatedAt()
        );
    }
}
