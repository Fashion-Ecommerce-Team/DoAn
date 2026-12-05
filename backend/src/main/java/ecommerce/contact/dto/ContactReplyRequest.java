package ecommerce.contact.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ContactReplyRequest {

    @NotBlank(message = "Vui lòng nhập nội dung phản hồi")
    @Size(max = 4000, message = "Nội dung phản hồi không được vượt quá 4000 ký tự")
    private String reply;
}
