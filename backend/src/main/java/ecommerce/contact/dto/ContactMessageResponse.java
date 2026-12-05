package ecommerce.contact.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;
import ecommerce.contact.entity.ContactMessage;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ContactMessageResponse {

    private Long id;
    private Long userId;
    private String fullName;
    private String email;
    private String message;
    private String status;
    private String adminReply;
    private Long repliedById;
    private String repliedByName;

    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private LocalDateTime repliedAt;

    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private LocalDateTime createdAt;

    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private LocalDateTime updatedAt;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Boolean emailSent;

    public static ContactMessageResponse fromEntity(ContactMessage entity) {
        if (entity == null) {
            return null;
        }
        return ContactMessageResponse.builder()
                .id(entity.getId())
                .userId(entity.getUser() != null ? entity.getUser().getId() : null)
                .fullName(entity.getFullName())
                .email(entity.getEmail())
                .message(entity.getMessage())
                .status(entity.getStatus())
                .adminReply(entity.getAdminReply())
                .repliedById(entity.getRepliedBy() != null ? entity.getRepliedBy().getId() : null)
                .repliedByName(entity.getRepliedBy() != null ? entity.getRepliedBy().getFullName() : null)
                .repliedAt(entity.getRepliedAt())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
