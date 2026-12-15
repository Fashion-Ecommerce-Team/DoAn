package ecommerce.admin.repository;
import ecommerce.admin.entity.Review;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;

@Repository("adminReviewRepository")
public interface ReviewRepository extends JpaRepository<Review, Long>, JpaSpecificationExecutor<Review> {

    @Query("SELECT r.productId, AVG(r.rating), COUNT(r.id) FROM AdminReview r " +
           "WHERE r.productId IN :productIds AND UPPER(r.status) IN ('PUBLISHED', 'APPROVED', 'ACTIVE') " +
           "GROUP BY r.productId")
    List<Object[]> findRatingStatsByProductIds(@Param("productIds") Collection<Long> productIds);
}
