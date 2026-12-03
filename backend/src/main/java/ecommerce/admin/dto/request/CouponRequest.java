package ecommerce.admin.dto.request;

import jakarta.validation.constraints.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CouponRequest {
    @NotBlank(message = "Mã giảm giá không được để trống")
    @Size(min = 3, max = 50, message = "Mã giảm giá từ 3 đến 50 ký tự")
    @Pattern(regexp = "^[A-Za-z0-9_-]+$", message = "Mã giảm giá chỉ gồm chữ, số, '-' và '_'")
    private String code;

    @Size(max = 500, message = "Mô tả tối đa 500 ký tự")
    private String description;

    @NotBlank(message = "Loại giảm giá không được để trống")
    @Pattern(regexp = "PERCENT|PERCENTAGE|FIXED|FIXED_AMOUNT", message = "Loại giảm giá không hợp lệ (PERCENT hoặc FIXED)")
    private String discountType;

    @NotNull(message = "Giá trị giảm không được để trống")
    @DecimalMin(value = "0.0", inclusive = false, message = "Giá trị giảm phải lớn hơn 0")
    private BigDecimal discountValue;

    @DecimalMin(value = "0.0", message = "Giá trị đơn tối thiểu không được âm")
    private BigDecimal minOrderValue;

    @DecimalMin(value = "0.0", message = "Mức giảm tối đa không được âm")
    private BigDecimal maxDiscountAmount;

    @Min(value = 0, message = "Giới hạn lượt dùng không được âm")
    private Integer usageLimit;

    private LocalDateTime startDate;
    private LocalDateTime endDate;

    @Pattern(regexp = "ACTIVE|INACTIVE|EXPIRED", message = "Trạng thái không hợp lệ")
    private String status;
}