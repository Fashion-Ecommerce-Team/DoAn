package ecommerce.admin.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class UserRoleRequest {
    @NotNull(message = "Vai trò không được để trống")
    private Long roleId;
}