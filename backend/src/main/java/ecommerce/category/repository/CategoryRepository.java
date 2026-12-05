package ecommerce.category.repository;

import ecommerce.category.entity.Category;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository("categoryCatalogRepository")
public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findByStatusOrderByNameAsc(String status);

    @Query(
            value = """
                    SELECT c.*
                    FROM categories c
                    LEFT JOIN (
                        SELECT p.category_id,
                               COUNT(p.id) AS product_count,
                               COALESCE(SUM(p.view_count), 0) AS total_views
                        FROM products p
                        WHERE p.status = 'ACTIVE' AND p.deleted_at IS NULL
                        GROUP BY p.category_id
                    ) prod_stats ON prod_stats.category_id = c.id
                    LEFT JOIN (
                        SELECT p.category_id,
                               COALESCE(SUM(od.quantity), 0) AS total_sold
                        FROM order_details od
                        INNER JOIN orders o ON o.id = od.order_id AND o.status <> 'CANCELLED'
                        INNER JOIN product_variants pv ON pv.id = od.product_variant_id
                        INNER JOIN products p ON p.id = pv.product_id
                        WHERE p.status = 'ACTIVE' AND p.deleted_at IS NULL
                        GROUP BY p.category_id
                    ) sales_stats ON sales_stats.category_id = c.id
                    WHERE c.status = 'ACTIVE'
                    ORDER BY
                        COALESCE(sales_stats.total_sold, 0) DESC,
                        COALESCE(prod_stats.total_views, 0) DESC,
                        COALESCE(prod_stats.product_count, 0) DESC,
                        c.name ASC
                    LIMIT :limit
                    """,
            nativeQuery = true
    )
    List<Category> findFeaturedCategories(@Param("limit") int limit);

    Optional<Category> findBySlug(String slug);

    Optional<Category> findBySlugAndStatus(String slug, String status);

    boolean existsBySlug(String slug);
}
