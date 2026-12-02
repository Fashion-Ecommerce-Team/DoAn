package ecommerce.admin.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

/** Body dùng chung cho PATCH /{id}/status. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class StatusRequest {
    @NotBlank(message = "Trạng thái không được để trống")
    @Size(max = 50, message = "Trạng thái tối đa 50 ký tự")
    private String status;
}