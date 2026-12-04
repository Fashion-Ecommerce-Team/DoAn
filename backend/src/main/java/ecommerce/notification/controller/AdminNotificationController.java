package ecommerce.notification.controller;

import ecommerce.common.response.ApiResponse;
import ecommerce.common.response.PageResponse;
import ecommerce.notification.dto.BroadcastNotificationRequest;
import ecommerce.notification.dto.NotificationRequest;
import ecommerce.notification.dto.NotificationResponse;
import ecommerce.notification.service.NotificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/notifications")
@Tag(name = "Admin Notifications", description = "APIs quản trị gửi thông báo từ trang web tới người dùng")
public class AdminNotificationController {

    private final NotificationService notificationService;

    public AdminNotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    @Operation(summary = "Danh sách thông báo gần đây (Admin)")
    public ResponseEntity<ApiResponse<PageResponse<NotificationResponse>>> getAllNotifications(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        PageResponse<NotificationResponse> response = notificationService.getAllNotifications(page, size);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách thông báo thành công!", response));
    }

    @PostMapping("/broadcast")
    @Operation(summary = "Gửi thông báo tới toàn bộ người dùng")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> broadcastNotification(
            @Valid @RequestBody BroadcastNotificationRequest request) {
        int sentCount = notificationService.broadcastNotification(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(
                        "Đã gửi thông báo thành công tới " + sentCount + " người dùng!",
                        Map.of("sentCount", sentCount)
                ));
    }

    @PostMapping("/send")
    @Operation(summary = "Gửi thông báo tới một người dùng cụ thể")
    public ResponseEntity<ApiResponse<NotificationResponse>> sendToUser(
            @Valid @RequestBody NotificationRequest request) {
        NotificationResponse response = notificationService.createNotification(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Đã gửi thông báo tới người dùng thành công!", response));
    }
}
