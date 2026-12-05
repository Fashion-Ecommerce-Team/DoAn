package ecommerce.contact.repository;

import ecommerce.contact.entity.ContactMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ContactMessageRepository extends JpaRepository<ContactMessage, Long> {

    @Query(
            value = """
                    SELECT c FROM ContactMessage c
                    LEFT JOIN FETCH c.user
                    LEFT JOIN FETCH c.repliedBy
                    WHERE (:status IS NULL OR c.status = :status)
                      AND (
                        :keyword IS NULL
                        OR LOWER(c.fullName) LIKE LOWER(CONCAT('%', :keyword, '%'))
                        OR LOWER(c.email) LIKE LOWER(CONCAT('%', :keyword, '%'))
                        OR LOWER(c.message) LIKE LOWER(CONCAT('%', :keyword, '%'))
                      )
                    ORDER BY c.createdAt DESC
                    """,
            countQuery = """
                    SELECT COUNT(c) FROM ContactMessage c
                    WHERE (:status IS NULL OR c.status = :status)
                      AND (
                        :keyword IS NULL
                        OR LOWER(c.fullName) LIKE LOWER(CONCAT('%', :keyword, '%'))
                        OR LOWER(c.email) LIKE LOWER(CONCAT('%', :keyword, '%'))
                        OR LOWER(c.message) LIKE LOWER(CONCAT('%', :keyword, '%'))
                      )
                    """
    )
    Page<ContactMessage> searchContacts(
            @Param("status") String status,
            @Param("keyword") String keyword,
            Pageable pageable
    );

    long countByStatus(String status);
}
