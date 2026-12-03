
package ecommerce.chat.dto;

import java.time.LocalDateTime;

public record ChatMessageResponse(

        Long id,
        Long sessionId,
        String role,
        String content,
        Integer tokensUsed,
        LocalDateTime createdAt

) {
}
