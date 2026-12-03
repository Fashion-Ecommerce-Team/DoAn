package ecommerce.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SaveChatTurnRequest(

        @NotBlank
        @Size(max = 2000)
        String message,

        @NotBlank
        @Size(max = 16000)
        String reply

) {
}