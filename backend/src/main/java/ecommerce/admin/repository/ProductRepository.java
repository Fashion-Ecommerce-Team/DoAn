package ecommerce.admin.repository;

import ecommerce.admin.entity.Product;
import ecommerce.common.constant.EntityStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.query.Param;

@Repository("adminProductRepository")
public interface ProductRepository extends JpaRepository<Product, Long> {

    boolean existsBySlug(String slug);

    boolean existsBySlugAndIdNot(String slug, Long id);

    @Query("SELECT p FROM AdminProduct p WHERE " +
           "(:keyword IS NULL OR :keyword = '' OR LOWER(p.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) AND " +
           "(:categoryId IS NULL OR p.categoryId = :categoryId) AND " +
           "(:gender IS NULL OR :gender = '' OR UPPER(p.gender) = UPPER(:gender)) AND " +
           "(:status IS NULL OR p.status = :status) AND " +
           "(:minPrice IS NULL OR p.basePrice >= :minPrice) AND " +
           "(:maxPrice IS NULL OR p.basePrice <= :maxPrice)")
    Page<Product> findProductsByFilter(@Param("keyword") String keyword, 
                                       @Param("categoryId") Long categoryId, 
                                       @Param("gender") String gender,
                                       @Param("status") EntityStatus status,
                                       @Param("minPrice") BigDecimal minPrice,
                                       @Param("maxPrice") BigDecimal maxPrice,
                                       Pageable pageable);

    @Query(value = "SELECT p FROM AdminProduct p WHERE " +
           "(:keyword IS NULL OR :keyword = '' OR LOWER(p.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) AND " +
           "(:categoryId IS NULL OR p.categoryId = :categoryId) AND " +
           "(:gender IS NULL OR :gender = '' OR UPPER(p.gender) = UPPER(:gender)) AND " +
           "(:status IS NULL OR p.status = :status) AND " +
           "(:minPrice IS NULL OR p.basePrice >= :minPrice) AND " +
           "(:maxPrice IS NULL OR p.basePrice <= :maxPrice) " +
           "ORDER BY " +
           "CASE WHEN (SELECT COUNT(r.id) FROM AdminReview r WHERE r.productId = p.id AND UPPER(r.status) IN ('PUBLISHED', 'APPROVED', 'ACTIVE')) > 0 THEN 0 ELSE 1 END ASC, " +
           "(SELECT COALESCE(AVG(r.rating), 0.0) FROM AdminReview r WHERE r.productId = p.id AND UPPER(r.status) IN ('PUBLISHED', 'APPROVED', 'ACTIVE')) DESC, " +
           "(SELECT COUNT(r.id) FROM AdminReview r WHERE r.productId = p.id AND UPPER(r.status) IN ('PUBLISHED', 'APPROVED', 'ACTIVE')) DESC, " +
           "p.createdAt DESC",
           countQuery = "SELECT COUNT(p) FROM AdminProduct p WHERE " +
           "(:keyword IS NULL OR :keyword = '' OR LOWER(p.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) AND " +
           "(:categoryId IS NULL OR p.categoryId = :categoryId) AND " +
           "(:gender IS NULL OR :gender = '' OR UPPER(p.gender) = UPPER(:gender)) AND " +
           "(:status IS NULL OR p.status = :status) AND " +
           "(:minPrice IS NULL OR p.basePrice >= :minPrice) AND " +
           "(:maxPrice IS NULL OR p.basePrice <= :maxPrice)")
    Page<Product> findProductsByFilterOrderByRatingDesc(@Param("keyword") String keyword,
                                                        @Param("categoryId") Long categoryId,
                                                        @Param("gender") String gender,
                                                        @Param("status") EntityStatus status,
                                                        @Param("minPrice") BigDecimal minPrice,
                                                        @Param("maxPrice") BigDecimal maxPrice,
                                                        Pageable pageable);

    @Query(value = "SELECT p FROM AdminProduct p WHERE " +
           "(:keyword IS NULL OR :keyword = '' OR LOWER(p.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) AND " +
           "(:categoryId IS NULL OR p.categoryId = :categoryId) AND " +
           "(:gender IS NULL OR :gender = '' OR UPPER(p.gender) = UPPER(:gender)) AND " +
           "(:status IS NULL OR p.status = :status) AND " +
           "(:minPrice IS NULL OR p.basePrice >= :minPrice) AND " +
           "(:maxPrice IS NULL OR p.basePrice <= :maxPrice) " +
           "ORDER BY " +
           "CASE WHEN (SELECT COUNT(r.id) FROM AdminReview r WHERE r.productId = p.id AND UPPER(r.status) IN ('PUBLISHED', 'APPROVED', 'ACTIVE')) > 0 THEN 0 ELSE 1 END ASC, " +
           "(SELECT COALESCE(AVG(r.rating), 0.0) FROM AdminReview r WHERE r.productId = p.id AND UPPER(r.status) IN ('PUBLISHED', 'APPROVED', 'ACTIVE')) ASC, " +
           "(SELECT COUNT(r.id) FROM AdminReview r WHERE r.productId = p.id AND UPPER(r.status) IN ('PUBLISHED', 'APPROVED', 'ACTIVE')) DESC, " +
           "p.createdAt DESC",
           countQuery = "SELECT COUNT(p) FROM AdminProduct p WHERE " +
           "(:keyword IS NULL OR :keyword = '' OR LOWER(p.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) AND " +
           "(:categoryId IS NULL OR p.categoryId = :categoryId) AND " +
           "(:gender IS NULL OR :gender = '' OR UPPER(p.gender) = UPPER(:gender)) AND " +
           "(:status IS NULL OR p.status = :status) AND " +
           "(:minPrice IS NULL OR p.basePrice >= :minPrice) AND " +
           "(:maxPrice IS NULL OR p.basePrice <= :maxPrice)")
    Page<Product> findProductsByFilterOrderByRatingAsc(@Param("keyword") String keyword,
                                                       @Param("categoryId") Long categoryId,
                                                       @Param("gender") String gender,
                                                       @Param("status") EntityStatus status,
                                                       @Param("minPrice") BigDecimal minPrice,
                                                       @Param("maxPrice") BigDecimal maxPrice,
                                                       Pageable pageable);

    @Query(value = "SELECT p.id as id, p.name as name, p.base_price as price, SUM(od.quantity) as total_sold " +
            "FROM products p " +
            "JOIN product_variants pv ON p.id = pv.product_id " +
            "JOIN order_details od ON pv.id = od.product_variant_id " +
            "GROUP BY p.id, p.name, p.base_price " +
            "ORDER BY total_sold DESC " +
            "LIMIT 20", nativeQuery = true)
    List<Map<String, Object>> getTopSellingProducts();

    /** Sản phẩm chưa bị xóa và chưa có embedding SUCCESS nào. */
    @Query("SELECT p FROM AdminProduct p WHERE p.status <> ecommerce.common.constant.EntityStatus.DELETED AND " +
           "(:keyword IS NULL OR :keyword = '' OR LOWER(p.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) AND " +
           "NOT EXISTS (SELECT 1 FROM EmbeddingSyncLog l WHERE l.productId = p.id AND l.status = 'SUCCESS')")
    Page<Product> findProductsWithoutEmbedding(@Param("keyword") String keyword, Pageable pageable);

    @Query("SELECT p.id FROM AdminProduct p WHERE LOWER(p.name) LIKE LOWER(CONCAT('%', :kw, '%'))")
    List<Long> findIdsByKeyword(@Param("kw") String keyword);
}
