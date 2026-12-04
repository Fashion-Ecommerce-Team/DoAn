
package ecommerce.chat.repository;

import ecommerce.chat.entity.UserChatSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ChatSessionRepository
        extends JpaRepository<UserChatSession, Long> {

    List<UserChatSession> findByUserIdOrderByStartedAtDesc(Long userId);

    Optional<UserChatSession> findBySessionToken(String sessionToken);

    Optional<UserChatSession> findByIdAndUserId(
            Long id,
            Long userId
    );

    Optional<UserChatSession> findBySessionTokenAndUserId(
            String sessionToken,
            Long userId
    );
}
