package ecommerce.common.constant;

import lombok.Getter;

@Getter
public enum OrderStatus {
    PENDING,
    CONFIRMED,
    SHIPPED,
    COMPLETED,
    CANCELLED,
    RETURN_REQUESTED,
    RETURN_APPROVED,
    RETURN_SHIPPING,
    RETURN_COMPLETED;

    public boolean canCancel() {
        return this == PENDING || this == CONFIRMED;
    }

    /**
     * Luồng trạng thái hợp lệ:
     * - Mua hàng: PENDING -> CONFIRMED -> SHIPPED -> COMPLETED
     * - Hủy đơn: PENDING/CONFIRMED -> CANCELLED
     * - Hoàn hàng: COMPLETED -> RETURN_REQUESTED -> RETURN_APPROVED -> RETURN_SHIPPING -> RETURN_COMPLETED
     *   (Admin cũng có thể từ chối yêu cầu hoàn: RETURN_REQUESTED -> COMPLETED)
     * - Trạng thái cuối: CANCELLED, RETURN_COMPLETED
     */
    public boolean canTransitionTo(OrderStatus target) {
        if (target == null) {
            return false;
        }
        return switch (this) {
            case PENDING -> target == CONFIRMED || target == CANCELLED;
            case CONFIRMED -> target == SHIPPED || target == CANCELLED;
            case SHIPPED -> target == COMPLETED;
            case COMPLETED -> target == RETURN_REQUESTED;
            case RETURN_REQUESTED -> target == RETURN_APPROVED || target == COMPLETED;
            case RETURN_APPROVED -> target == RETURN_SHIPPING;
            case RETURN_SHIPPING -> target == RETURN_COMPLETED;
            case RETURN_COMPLETED, CANCELLED -> false;
        };
    }

    /**
     * Chuyển đổi an toàn từ chuỗi String sang OrderStatus (hỗ trợ không phân biệt
     * hoa thường)
     */
    public static OrderStatus fromString(String statusStr) {
        if (statusStr == null || statusStr.trim().isEmpty()) {
            return null;
        }
        for (OrderStatus status : OrderStatus.values()) {
            if (status.name().equalsIgnoreCase(statusStr.trim())) {
                return status;
            }
        }
        return null;
    }
}
