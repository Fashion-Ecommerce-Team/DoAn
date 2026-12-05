package ecommerce.product.repository;

import ecommerce.product.dto.ProductFilterRequest;
import ecommerce.product.entity.Product;
import ecommerce.product.service.SemanticQueryParser;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class ProductSpecification {

    public static Specification<Product> filter(ProductFilterRequest filter) {
        return filter(filter, true);
    }

    public static Specification<Product> filterWithoutKeyword(ProductFilterRequest filter) {
        return filter(filter, false);
    }

    private static String normalizeNoAccent(String input) {
        if (input == null) {
            return "";
        }
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .trim();
        return normalized.replaceAll("[^a-z0-9]+", " ").trim();
    }

    private static String escapeLike(String value) {
        return value
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    private static Specification<Product> filter(ProductFilterRequest filter, boolean includeKeyword) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            String status = (filter.getStatus() != null && !filter.getStatus().isBlank())
                    ? filter.getStatus()
                    : "ACTIVE";
            predicates.add(cb.equal(root.get("status"), status));
            predicates.add(cb.isNull(root.get("deletedAt")));

            // Tìm kiếm thông thường theo tên sản phẩm (SQL thuần, không dùng Fashion-CLIP):
            // Tách theo từng từ (AND) và hỗ trợ gõ không dấu (khớp cả name lẫn slug)
            if (filter.getName() != null && !filter.getName().isBlank()) {
                String[] rawTokens = filter.getName().trim().split("\\s+");
                for (String rawToken : rawTokens) {
                    if (rawToken.isBlank()) {
                        continue;
                    }
                    String lowerToken = escapeLike(rawToken.toLowerCase(Locale.ROOT));
                    String slugToken = normalizeNoAccent(rawToken).replaceAll("\\s+", "-");

                    Predicate matchName = cb.like(cb.lower(root.get("name")), "%" + lowerToken + "%", '\\');
                    if (!slugToken.isBlank()) {
                        String escapedSlugToken = escapeLike(slugToken);
                        Predicate matchSlug = cb.like(cb.lower(root.get("slug")), "%" + escapedSlugToken + "%", '\\');
                        predicates.add(cb.or(matchName, matchSlug));
                    } else {
                        predicates.add(matchName);
                    }
                }
            }

            if (includeKeyword && filter.getKeyword() != null && !filter.getKeyword().isBlank()) {
                var catJoin = root.join("category", JoinType.LEFT);
                var brandJoin = root.join("brand", JoinType.LEFT);

                SemanticQueryParser.ParsedQuery parsed = SemanticQueryParser.parse(filter.getKeyword());
                for (SemanticQueryParser.Concept concept : parsed.concepts()) {
                    if (concept.genderCode() != null) {
                        predicates.add(cb.equal(cb.upper(root.get("gender")), concept.genderCode()));
                        continue;
                    }
                    List<Predicate> termPredicates = new ArrayList<>();
                    for (String term : concept.terms()) {
                        String pattern = "%" + term.toLowerCase(Locale.ROOT) + "%";
                        termPredicates.add(cb.like(cb.lower(root.get("name")), pattern));
                        termPredicates.add(cb.like(cb.lower(root.get("description")), pattern));
                        termPredicates.add(cb.like(cb.lower(catJoin.get("name")), pattern));
                        termPredicates.add(cb.like(cb.lower(brandJoin.get("name")), pattern));
                    }
                    predicates.add(cb.or(termPredicates.toArray(new Predicate[0])));
                }
            }

            if (filter.getCategoryId() != null) {
                predicates.add(cb.equal(root.get("category").get("id"), filter.getCategoryId()));
            } else if (filter.getCategorySlug() != null && !filter.getCategorySlug().isBlank()) {
                predicates.add(cb.equal(root.get("category").get("slug"), filter.getCategorySlug().trim()));
            }

            if (filter.getBrandId() != null) {
                predicates.add(cb.equal(root.get("brand").get("id"), filter.getBrandId()));
            } else if (filter.getBrandSlug() != null && !filter.getBrandSlug().isBlank()) {
                predicates.add(cb.equal(root.get("brand").get("slug"), filter.getBrandSlug().trim()));
            }

            // 5. Gender filter (hỗ trợ cả MEN/WOMEN/BOYS/GIRLS/UNISEX và giá trị cũ MALE/FEMALE)
            if (filter.getGender() != null && !filter.getGender().isBlank()) {
                String g = filter.getGender().trim().toUpperCase(Locale.ROOT);
                if ("MEN".equals(g) || "MALE".equals(g)) {
                    predicates.add(cb.upper(root.get("gender")).in("MEN", "MALE"));
                } else if ("WOMEN".equals(g) || "FEMALE".equals(g)) {
                    predicates.add(cb.upper(root.get("gender")).in("WOMEN", "FEMALE"));
                } else {
                    predicates.add(cb.equal(cb.upper(root.get("gender")), g));
                }
            }

            if (filter.getMinPrice() != null) {
                predicates.add(cb.greaterThanOrEqualTo(
                        cb.coalesce(root.get("discountPrice"), root.get("basePrice")),
                        filter.getMinPrice()
                ));
            }

            if (filter.getMaxPrice() != null) {
                predicates.add(cb.lessThanOrEqualTo(
                        cb.coalesce(root.get("discountPrice"), root.get("basePrice")),
                        filter.getMaxPrice()
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
