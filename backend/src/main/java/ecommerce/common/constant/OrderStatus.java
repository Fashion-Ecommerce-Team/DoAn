package ecommerce.common.constant;

import lombok.Getter;

@Getter
public enum OrderStatus {
    PENDING,
    CONFIRMED,
    SHIPPED,
    COMPLETED,
    CANCELLED;

    public boolean canCancel() {
        return this == PENDING || this == CONFIRMED;
    }

    /**
     * Luong trang thai hop le: PENDING -> CONFIRMED -> SHIPPED -> COMPLETED.
     * CANCELLED chi tu PENDING/CONFIRMED. COMPLETED va CANCELLED la trang thai cuoi.
     */
    public boolean canTransitionTo(OrderStatus target) {
        if (target == null) {
            return false;
        }
        return switch (this) {
            case PENDING -> target == CONFIRMED || target == CANCELLED;
            case CONFIRMED -> target == SHIPPED || target == CANCELLED;
            case SHIPPED -> target == COMPLETED;
            case COMPLETED, CANCELLED -> false;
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
