
package ecommerce.chat.repository;

import ecommerce.chat.entity.UserChatMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ChatMessageRepository
        extends JpaRepository<UserChatMessage, Long> {

    List<UserChatMessage> findBySessionIdOrderByIdAsc(Long sessionId);

    List<UserChatMessage> findTop20BySessionIdOrderByIdDesc(
            Long sessionId
    );

    long countBySessionId(Long sessionId);
}
