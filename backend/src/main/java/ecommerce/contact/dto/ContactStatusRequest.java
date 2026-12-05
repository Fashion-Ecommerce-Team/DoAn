package ecommerce.contact.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ContactStatusRequest {

    @NotBlank(message = "Trạng thái không được để trống")
    private String status;
}
