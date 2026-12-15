package ecommerce.order.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class ReturnOrderRequest {

    @NotBlank(message = "Lý do hoàn hàng không được để trống")
    @Size(max = 500, message = "Lý do hoàn hàng không được vượt quá 500 ký tự")
    private String reason;

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }
}
