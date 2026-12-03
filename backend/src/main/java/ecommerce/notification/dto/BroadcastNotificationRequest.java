package ecommerce.notification.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BroadcastNotificationRequest {

    @NotBlank(message = "Tiêu đề thông báo không được để trống")
    @Schema(description = "Tiêu đề thông báo toàn hệ thống", example = "Ra mắt bộ sưu tập mới")
    private String title;

    @NotBlank(message = "Nội dung thông báo không được để trống")
    @Schema(description = "Nội dung thông báo", example = "Khám phá bộ sưu tập mới với ưu đãi đến 30% trong tuần này!")
    private String message;

    @Schema(description = "Loại thông báo (SYSTEM, ORDER, PROMOTION, ACCOUNT)", example = "PROMOTION")
    private String type;
}
