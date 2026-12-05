package ecommerce.contact.service;

import ecommerce.auth.service.EmailService;
import ecommerce.common.exception.BadRequestException;
import ecommerce.common.exception.ResourceNotFoundException;
import ecommerce.common.response.PageResponse;
import ecommerce.contact.dto.ContactMessageRequest;
import ecommerce.contact.dto.ContactMessageResponse;
import ecommerce.contact.dto.ContactReplyRequest;
import ecommerce.contact.entity.ContactMessage;
import ecommerce.contact.repository.ContactMessageRepository;
import ecommerce.notification.dto.NotificationRequest;
import ecommerce.notification.service.NotificationService;
import ecommerce.user.entity.User;
import ecommerce.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class ContactMessageService {

    private static final Logger log = LoggerFactory.getLogger(ContactMessageService.class);
    private static final Set<String> VALID_STATUSES = Set.of("NEW", "READ", "REPLIED", "CLOSED");

    private final ContactMessageRepository contactMessageRepository;
    private final UserRepository userRepository;
    private final EmailService emailService;
    private final NotificationService notificationService;

    public ContactMessageService(
            ContactMessageRepository contactMessageRepository,
            UserRepository userRepository,
            EmailService emailService,
            NotificationService notificationService
    ) {
        this.contactMessageRepository = contactMessageRepository;
        this.userRepository = userRepository;
        this.emailService = emailService;
        this.notificationService = notificationService;
    }

    @Transactional
    public ContactMessageResponse submitContact(ContactMessageRequest request, String currentUserEmail) {
        User sender = null;
        if (currentUserEmail != null && !currentUserEmail.isBlank()) {
            sender = userRepository.findByEmail(currentUserEmail.trim()).orElse(null);
        }

        String fullName = request.getFullName().trim();
        String email = request.getEmail().trim();
        String message = request.getMessage().trim();

        ContactMessage entity = ContactMessage.builder()
                .user(sender)
                .fullName(fullName)
                .email(email)
                .message(message)
                .status("NEW")
                .build();

        ContactMessage saved = contactMessageRepository.save(entity);

        boolean emailSent = emailService.sendContactNotificationToShop(fullName, email, message);

        ContactMessageResponse response = ContactMessageResponse.fromEntity(saved);
        response.setEmailSent(emailSent);
        return response;
    }

    @Transactional(readOnly = true)
    public PageResponse<ContactMessageResponse> getAdminContacts(int page, int size, String status, String search) {
        int pageNo = Math.max(page, 0);
        int pageSize = (size > 0 && size <= 100) ? size : 10;
        Pageable pageable = PageRequest.of(pageNo, pageSize);

        String normalizedStatus = null;
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status.trim())) {
            normalizedStatus = status.trim().toUpperCase();
        }
        String normalizedSearch = (search != null && !search.isBlank()) ? search.trim() : null;

        Page<ContactMessage> resultPage = contactMessageRepository.searchContacts(
                normalizedStatus,
                normalizedSearch,
                pageable
        );

        List<ContactMessageResponse> content = resultPage.getContent().stream()
                .map(ContactMessageResponse::fromEntity)
                .toList();

        return PageResponse.<ContactMessageResponse>builder()
                .content(content)
                .pageNo(resultPage.getNumber())
                .pageSize(resultPage.getSize())
                .totalElements(resultPage.getTotalElements())
                .totalPages(resultPage.getTotalPages())
                .last(resultPage.isLast())
                .build();
    }

    @Transactional(readOnly = true)
    public Map<String, Long> getContactStats() {
        long newCount = contactMessageRepository.countByStatus("NEW");
        long readCount = contactMessageRepository.countByStatus("READ");
        long repliedCount = contactMessageRepository.countByStatus("REPLIED");
        long closedCount = contactMessageRepository.countByStatus("CLOSED");
        long total = contactMessageRepository.count();

        Map<String, Long> stats = new LinkedHashMap<>();
        stats.put("total", total);
        stats.put("newCount", newCount);
        stats.put("readCount", readCount);
        stats.put("repliedCount", repliedCount);
        stats.put("closedCount", closedCount);
        return stats;
    }

    @Transactional
    public ContactMessageResponse getContactById(Long id) {
        ContactMessage contact = contactMessageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tin nhắn liên hệ với ID: " + id));

        if ("NEW".equalsIgnoreCase(contact.getStatus())) {
            contact.setStatus("READ");
            contact = contactMessageRepository.save(contact);
        }

        return ContactMessageResponse.fromEntity(contact);
    }

    @Transactional
    public ContactMessageResponse replyContact(Long id, ContactReplyRequest request, String adminEmail) {
        ContactMessage contact = contactMessageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tin nhắn liên hệ với ID: " + id));

        User adminUser = (adminEmail != null && !adminEmail.isBlank())
                ? userRepository.findByEmail(adminEmail.trim()).orElse(null)
                : null;

        String replyContent = request.getReply().trim();
        contact.setAdminReply(replyContent);
        contact.setRepliedBy(adminUser);
        contact.setRepliedAt(LocalDateTime.now());
        contact.setStatus("REPLIED");

        ContactMessage saved = contactMessageRepository.save(contact);

        boolean emailSent = emailService.sendContactReplyToCustomer(
                saved.getEmail(),
                saved.getFullName(),
                saved.getMessage(),
                replyContent
        );

        // Nếu người gửi là tài khoản đã đăng ký, đồng thời gửi thêm thông báo trên web
        User targetUser = saved.getUser();
        if (targetUser == null && saved.getEmail() != null) {
            targetUser = userRepository.findByEmail(saved.getEmail()).orElse(null);
        }
        if (targetUser != null) {
            try {
                NotificationRequest notifReq = new NotificationRequest();
                notifReq.setUserId(targetUser.getId());
                notifReq.setTitle("Phản hồi liên hệ từ SEEME®");
                notifReq.setMessage(replyContent);
                notifReq.setType("SYSTEM");
                notificationService.createNotification(notifReq);
            } catch (Exception ex) {
                log.warn("Không thể tạo thông báo in-app cho phản hồi liên hệ #{}: {}", saved.getId(), ex.getMessage());
            }
        }

        ContactMessageResponse response = ContactMessageResponse.fromEntity(saved);
        response.setEmailSent(emailSent);
        return response;
    }

    @Transactional
    public ContactMessageResponse updateStatus(Long id, String status) {
        if (status == null || status.isBlank()) {
            throw new BadRequestException("Trạng thái không hợp lệ");
        }
        String normalized = status.trim().toUpperCase();
        if (!VALID_STATUSES.contains(normalized)) {
            throw new BadRequestException("Trạng thái chỉ chấp nhận: NEW, READ, REPLIED, CLOSED");
        }

        ContactMessage contact = contactMessageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tin nhắn liên hệ với ID: " + id));

        contact.setStatus(normalized);
        ContactMessage saved = contactMessageRepository.save(contact);
        return ContactMessageResponse.fromEntity(saved);
    }

    @Transactional
    public void deleteContact(Long id) {
        ContactMessage contact = contactMessageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tin nhắn liên hệ với ID: " + id));
        contactMessageRepository.delete(contact);
    }
}
