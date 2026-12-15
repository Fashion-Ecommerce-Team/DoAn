package ecommerce.admin;

import ecommerce.admin.entity.Product;
import ecommerce.admin.entity.Review;
import ecommerce.admin.entity.User;
import ecommerce.admin.repository.ProductRepository;
import ecommerce.admin.repository.ReviewRepository;
import ecommerce.admin.repository.UserRepository;
import ecommerce.common.constant.EntityStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.TestPropertySource;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:testdb;MODE=MariaDB;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect"
})
class AdminProductRatingTest {

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private ReviewRepository reviewRepository;

    @Autowired
    private UserRepository userRepository;

    private Product pHigh;
    private Product pMid;
    private Product pLow;
    private Product pNoReview;

    @BeforeEach
    void setUp() {
        reviewRepository.deleteAll();
        productRepository.deleteAll();
        userRepository.deleteAll();

        User u1 = userRepository.save(User.builder().email("u1@test.com").fullName("User 1").status("ACTIVE").build());
        User u2 = userRepository.save(User.builder().email("u2@test.com").fullName("User 2").status("ACTIVE").build());
        User u3 = userRepository.save(User.builder().email("u3@test.com").fullName("User 3").status("ACTIVE").build());

        pHigh = productRepository.save(Product.builder()
                .name("Áo Đánh Giá Cao").slug("ao-cao").basePrice(new BigDecimal("300000"))
                .gender("UNISEX").status(EntityStatus.ACTIVE).viewCount(10).build());
        pMid = productRepository.save(Product.builder()
                .name("Áo Đánh Giá Trung Bình").slug("ao-tb").basePrice(new BigDecimal("300000"))
                .gender("UNISEX").status(EntityStatus.ACTIVE).viewCount(10).build());
        pLow = productRepository.save(Product.builder()
                .name("Áo Đánh Giá Thấp").slug("ao-thap").basePrice(new BigDecimal("300000"))
                .gender("UNISEX").status(EntityStatus.ACTIVE).viewCount(10).build());
        pNoReview = productRepository.save(Product.builder()
                .name("Áo Chưa Có Đánh Giá").slug("ao-chua-dg").basePrice(new BigDecimal("300000"))
                .gender("UNISEX").status(EntityStatus.ACTIVE).viewCount(10).build());

        // pHigh: avg 5.0
        reviewRepository.save(Review.builder().userId(u1.getId()).productId(pHigh.getId()).rating(5).status("PUBLISHED").build());
        reviewRepository.save(Review.builder().userId(u2.getId()).productId(pHigh.getId()).rating(5).status("ACTIVE").build());

        // pMid: avg 3.5 (hidden 1-star review must be ignored)
        reviewRepository.save(Review.builder().userId(u1.getId()).productId(pMid.getId()).rating(4).status("PUBLISHED").build());
        reviewRepository.save(Review.builder().userId(u2.getId()).productId(pMid.getId()).rating(3).status("APPROVED").build());
        reviewRepository.save(Review.builder().userId(u3.getId()).productId(pMid.getId()).rating(1).status("HIDDEN").build());

        // pLow: avg 1.5
        reviewRepository.save(Review.builder().userId(u1.getId()).productId(pLow.getId()).rating(1).status("PUBLISHED").build());
        reviewRepository.save(Review.builder().userId(u2.getId()).productId(pLow.getId()).rating(2).status("PUBLISHED").build());
    }

    @Test
    void findProductsByFilterOrderByRatingDesc_ordersHighestFirstAndUnreviewedLast() {
        Page<Product> page = productRepository.findProductsByFilterOrderByRatingDesc(
                null, null, null, null, null, null, PageRequest.of(0, 10));

        List<Long> ids = page.getContent().stream().map(Product::getId).toList();
        assertEquals(List.of(pHigh.getId(), pMid.getId(), pLow.getId(), pNoReview.getId()), ids);
        assertEquals(4, page.getTotalElements());
    }

    @Test
    void findProductsByFilterOrderByRatingAsc_ordersLowestFirstAndUnreviewedLast() {
        Page<Product> page = productRepository.findProductsByFilterOrderByRatingAsc(
                null, null, null, null, null, null, PageRequest.of(0, 10));

        List<Long> ids = page.getContent().stream().map(Product::getId).toList();
        assertEquals(List.of(pLow.getId(), pMid.getId(), pHigh.getId(), pNoReview.getId()), ids);
        assertEquals(4, page.getTotalElements());
    }

    @Test
    void findRatingStatsByProductIds_ignoresHiddenReviews() {
        List<Object[]> rows = reviewRepository.findRatingStatsByProductIds(
                List.of(pHigh.getId(), pMid.getId(), pLow.getId(), pNoReview.getId()));
        Map<Long, double[]> map = rows.stream().collect(Collectors.toMap(
                r -> ((Number) r[0]).longValue(),
                r -> new double[]{((Number) r[1]).doubleValue(), ((Number) r[2]).doubleValue()}
        ));

        assertEquals(5.0, map.get(pHigh.getId())[0], 0.01);
        assertEquals(2.0, map.get(pHigh.getId())[1], 0.01);

        assertEquals(3.5, map.get(pMid.getId())[0], 0.01);
        assertEquals(2.0, map.get(pMid.getId())[1], 0.01);

        assertEquals(1.5, map.get(pLow.getId())[0], 0.01);
        assertEquals(2.0, map.get(pLow.getId())[1], 0.01);

        assertNull(map.get(pNoReview.getId()));
    }
}
