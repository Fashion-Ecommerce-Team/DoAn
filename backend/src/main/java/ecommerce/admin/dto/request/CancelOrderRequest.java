package ecommerce.admin.dto.request;

import jakarta.validation.constraints.Size;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class CancelOrderRequest {
    @Size(max = 500, message = "Lý do hủy tối đa 500 ký tự")
    private String reason;
}