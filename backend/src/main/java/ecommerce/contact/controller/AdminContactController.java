package ecommerce.contact.controller;

import ecommerce.common.response.ApiResponse;
import ecommerce.common.response.PageResponse;
import ecommerce.common.util.SecurityUtils;
import ecommerce.contact.dto.ContactMessageResponse;
import ecommerce.contact.dto.ContactReplyRequest;
import ecommerce.contact.dto.ContactStatusRequest;
import ecommerce.contact.service.ContactMessageService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/contacts")
@Tag(name = "Admin Contacts", description = "APIs quản trị xem và phản hồi tin nhắn liên hệ của khách hàng")
public class AdminContactController {

    private final ContactMessageService contactMessageService;

    public AdminContactController(ContactMessageService contactMessageService) {
        this.contactMessageService = contactMessageService;
    }

    @GetMapping
    @Operation(summary = "Danh sách tin nhắn liên hệ (Admin)")
    public ResponseEntity<ApiResponse<PageResponse<ContactMessageResponse>>> getAllContacts(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search
    ) {
        PageResponse<ContactMessageResponse> response = contactMessageService.getAdminContacts(page, size, status, search);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách tin nhắn liên hệ thành công!", response));
    }

    @GetMapping("/stats")
    @Operation(summary = "Thống kê số lượng tin nhắn liên hệ theo trạng thái (Admin)")
    public ResponseEntity<ApiResponse<Map<String, Long>>> getContactStats() {
        return ResponseEntity.ok(ApiResponse.success("Lấy thống kê liên hệ thành công!", contactMessageService.getContactStats()));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Xem chi tiết tin nhắn liên hệ (tự động chuyển NEW -> READ)")
    public ResponseEntity<ApiResponse<ContactMessageResponse>> getContactById(@PathVariable Long id) {
        ContactMessageResponse response = contactMessageService.getContactById(id);
        return ResponseEntity.ok(ApiResponse.success("Lấy chi tiết tin nhắn liên hệ thành công!", response));
    }

    @PostMapping("/{id}/reply")
    @Operation(summary = "Gửi phản hồi tới khách hàng qua email (và thông báo web nếu có tài khoản)")
    public ResponseEntity<ApiResponse<ContactMessageResponse>> replyContact(
            @PathVariable Long id,
            @Valid @RequestBody ContactReplyRequest request
    ) {
        String adminEmail = SecurityUtils.getCurrentUserEmail();
        ContactMessageResponse response = contactMessageService.replyContact(id, request, adminEmail);
        String msg = Boolean.TRUE.equals(response.getEmailSent())
                ? "Đã lưu phản hồi và gửi email tới khách hàng thành công!"
                : "Đã lưu phản hồi thành công (email SMTP chưa gửi được, vui lòng kiểm tra cấu hình SMTP).";
        return ResponseEntity.ok(ApiResponse.success(msg, response));
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Cập nhật trạng thái xử lý tin nhắn liên hệ")
    public ResponseEntity<ApiResponse<ContactMessageResponse>> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody ContactStatusRequest request
    ) {
        ContactMessageResponse response = contactMessageService.updateStatus(id, request.getStatus());
        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái thành công!", response));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Xóa tin nhắn liên hệ")
    public ResponseEntity<ApiResponse<Void>> deleteContact(@PathVariable Long id) {
        contactMessageService.deleteContact(id);
        return ResponseEntity.ok(ApiResponse.success("Đã xóa tin nhắn liên hệ thành công!", null));
    }
}
