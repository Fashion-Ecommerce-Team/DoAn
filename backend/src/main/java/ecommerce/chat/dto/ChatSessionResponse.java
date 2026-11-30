
package ecommerce.chat.dto;

import java.time.LocalDateTime;

public record ChatSessionResponse(

        Long id,
        Long userId,
        String sessionToken,
        String title,
        Integer messageCount,
        Integer totalTokens,
        String status,
        LocalDateTime startedAt,
        LocalDateTime endedAt

) {
}
