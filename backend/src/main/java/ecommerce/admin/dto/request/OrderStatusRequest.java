package ecommerce.admin.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class OrderStatusRequest {
    @NotBlank(message = "Trạng thái đơn hàng không được để trống")
    private String status;

    @Size(max = 500, message = "Ghi chú tối đa 500 ký tự")
    private String note;

    @Size(max = 500, message = "Lý do tối đa 500 ký tự")
    private String reason;

    public String resolveNote() {
        return note != null ? note : reason;
    }
}