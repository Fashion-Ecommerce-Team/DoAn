package ecommerce.contact.controller;

import ecommerce.common.response.ApiResponse;
import ecommerce.common.util.SecurityUtils;
import ecommerce.contact.dto.ContactMessageRequest;
import ecommerce.contact.dto.ContactMessageResponse;
import ecommerce.contact.service.ContactMessageService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/contacts")
@Tag(name = "Contacts", description = "API gửi tin nhắn liên hệ từ khách hàng")
public class ContactController {

    private final ContactMessageService contactMessageService;

    public ContactController(ContactMessageService contactMessageService) {
        this.contactMessageService = contactMessageService;
    }

    @PostMapping
    @Operation(summary = "Gửi tin nhắn liên hệ mới (khách vãng lai hoặc đã đăng nhập)")
    public ResponseEntity<ApiResponse<ContactMessageResponse>> submitContact(
            @Valid @RequestBody ContactMessageRequest request
    ) {
        String currentUserEmail = SecurityUtils.getCurrentUserEmail();
        ContactMessageResponse response = contactMessageService.submitContact(request, currentUserEmail);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(
                        "Đã gửi tin nhắn thành công! Đội ngũ CSKH SEEME sẽ phản hồi sớm nhất.",
                        response
                ));
    }
}
