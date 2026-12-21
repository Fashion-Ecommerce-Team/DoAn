package ecommerce.admin.service.impl;

import ecommerce.admin.dto.request.ProductRequest;
import ecommerce.admin.dto.response.ProductResponse;
import ecommerce.admin.dto.response.ProductImageResponse;
import ecommerce.admin.dto.response.ProductVariantResponse;
import ecommerce.admin.entity.Product;
import ecommerce.common.constant.EntityStatus;
import ecommerce.admin.repository.ProductRepository;
import ecommerce.admin.repository.ProductImageRepository;
import ecommerce.admin.repository.ProductVariantRepository;
import ecommerce.admin.repository.ReviewRepository;
import ecommerce.admin.service.ProductService;
import ecommerce.common.response.PageResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import ecommerce.common.exception.ResourceNotFoundException;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.text.Normalizer;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class ProductServiceImpl implements ProductService {
    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;
    private final ProductVariantRepository productVariantRepository;
    private final ReviewRepository reviewRepository;
    private final ecommerce.admin.service.EmbeddingSyncService embeddingSyncService;

    @Override
    public PageResponse<ProductResponse> getAllProducts(
            String keyword, 
            Long categoryId, 
            String gender, 
            EntityStatus status, 
            java.math.BigDecimal minPrice, 
            java.math.BigDecimal maxPrice, 
            String ratingSort,
            int page, 
            int size) {
        String normalizedRatingSort = ratingSort != null ? ratingSort.trim().toUpperCase() : "";
        Page<Product> productPage;
        if ("HIGHEST".equals(normalizedRatingSort) || "DESC".equals(normalizedRatingSort)) {
            Pageable unsortedPageable = ecommerce.common.util.PageUtil.pageRequest(page, size);
            productPage = productRepository.findProductsByFilterOrderByRatingDesc(
                    keyword, categoryId, gender, status, minPrice, maxPrice, unsortedPageable);
        } else if ("LOWEST".equals(normalizedRatingSort) || "ASC".equals(normalizedRatingSort)) {
            Pageable unsortedPageable = ecommerce.common.util.PageUtil.pageRequest(page, size);
            productPage = productRepository.findProductsByFilterOrderByRatingAsc(
                    keyword, categoryId, gender, status, minPrice, maxPrice, unsortedPageable);
        } else {
            Pageable pageable = ecommerce.common.util.PageUtil.pageRequest(
                page, size, Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
            productPage = productRepository.findProductsByFilter(
                    keyword, categoryId, gender, status, minPrice, maxPrice, pageable);
        }

        List<Long> productIds = productPage.getContent().stream().map(Product::getId).toList();
        Map<Long, double[]> ratingStatsMap = loadRatingStats(productIds);

        List<ProductResponse> content = productPage.getContent().stream().map(p -> {
            ProductResponse res = mapToResponse(p);
            double[] stats = ratingStatsMap.get(p.getId());
            if (stats != null) {
                res.setAverageRating(Math.round(stats[0] * 10.0) / 10.0);
                res.setReviewCount((long) stats[1]);
            } else {
                res.setAverageRating(0.0);
                res.setReviewCount(0L);
            }
            List<ProductImageResponse> images = productImageRepository.findByProductId(p.getId()).stream().map(img -> {
                ProductImageResponse iRes = new ProductImageResponse();
                iRes.setId(img.getId());
                iRes.setUrl(img.getImageUrl());
                iRes.setImageUrl(img.getImageUrl());
                iRes.setIsPrimary(img.getIsPrimary());
                iRes.setDisplayOrder(img.getDisplayOrder());
                return iRes;
            }).toList();
            res.setImages(images);
            return res;
        }).toList();

        return PageResponse.<ProductResponse>builder()
                .content(content)
                .pageNo(productPage.getNumber())
                .pageSize(productPage.getSize())
                .totalElements(productPage.getTotalElements())
                .totalPages(productPage.getTotalPages())
                .last(productPage.isLast())
                .build();
    }

    private Map<Long, double[]> loadRatingStats(List<Long> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return Collections.emptyMap();
        }
        Map<Long, double[]> map = new HashMap<>();
        List<Object[]> rows = reviewRepository.findRatingStatsByProductIds(productIds);
        if (rows != null) {
            for (Object[] row : rows) {
                if (row != null && row.length >= 3 && row[0] != null) {
                    Long prodId = ((Number) row[0]).longValue();
                    double avg = row[1] != null ? ((Number) row[1]).doubleValue() : 0.0;
                    double count = row[2] != null ? ((Number) row[2]).doubleValue() : 0.0;
                    map.put(prodId, new double[]{avg, count});
                }
            }
        }
        return map;
    }

    @Override
    public ProductResponse getProductById(Long id) {
        Product p = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm"));
        ProductResponse response = mapToResponse(p);
        Map<Long, double[]> ratingStatsMap = loadRatingStats(List.of(id));
        double[] stats = ratingStatsMap.get(id);
        if (stats != null) {
            response.setAverageRating(Math.round(stats[0] * 10.0) / 10.0);
            response.setReviewCount((long) stats[1]);
        } else {
            response.setAverageRating(0.0);
            response.setReviewCount(0L);
        }

        List<ProductImageResponse> images = productImageRepository.findByProductId(id).stream().map(img -> {
            ProductImageResponse res = new ProductImageResponse();
            res.setId(img.getId());
            res.setUrl(img.getImageUrl());
            res.setIsPrimary(img.getIsPrimary());
            res.setDisplayOrder(img.getDisplayOrder());
            return res;
        }).collect(Collectors.toList());
        response.setImages(images);

        List<ProductVariantResponse> variants = productVariantRepository.findByProductId(id).stream().map(var -> {
            ProductVariantResponse res = new ProductVariantResponse();
            res.setId(var.getId());
            res.setSize(var.getSize());
            res.setColor(var.getColor());
            res.setStock(var.getStockQuantity());
            res.setStatus(EntityStatus.ACTIVE.equals(var.getStatus()));
            return res;
        }).collect(Collectors.toList());
        response.setVariants(variants);

        return response;
    }

    @Override
    public ProductResponse createProduct(ProductRequest request) {
        Product p = Product.builder()
                .categoryId(request.getCategoryId())
                .brandId(request.getBrandId())
                .name(formatName(request.getName()))
                .slug(generateUniqueSlug(request.getName(), null))
                .description(request.getDescription())
                .shortDescription(request.getShortDescription())
                .basePrice(request.getBasePrice())
                .discountPrice(request.getDiscountPrice())
                .gender(request.getGender() != null ? request.getGender() : "UNISEX") // Default gender to "UNISEX" if
                                                                                      // not provided
                .tags(request.getTags())
                .viewCount(0)
                .status(EntityStatus.ACTIVE)

                .build();
        return mapToResponse(productRepository.save(p));
    }

    @Override
    public ProductResponse updateProduct(Long id, ProductRequest request) {
        Product p = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm"));
        p.setCategoryId(request.getCategoryId());
        p.setBrandId(request.getBrandId());
        String newName = formatName(request.getName());
        if (!newName.equals(p.getName()) || p.getSlug() == null || p.getSlug().isBlank()) {
            p.setSlug(generateUniqueSlug(newName, p.getId()));
        }
        p.setName(newName);
        p.setDescription(request.getDescription());
        p.setShortDescription(request.getShortDescription());
        p.setBasePrice(request.getBasePrice());
        p.setDiscountPrice(request.getDiscountPrice());
        if (request.getGender() != null && !request.getGender().isBlank()) {
            p.setGender(request.getGender());
        }
        p.setTags(request.getTags());

        p.setUpdatedAt(LocalDateTime.now());
        Product saved = productRepository.save(p);
        syncPayloadQuietly(saved.getId());
        return mapToResponse(saved);
    }

    @Override
    public void toggleProductStatus(Long id) {
        Product p = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm"));
        EntityStatus newStatus = EntityStatus.ACTIVE.equals(p.getStatus())
                ? EntityStatus.INACTIVE
                : EntityStatus.ACTIVE;
        p.setStatus(newStatus);
        p.setUpdatedAt(LocalDateTime.now());
        productRepository.save(p);
        if (newStatus == EntityStatus.ACTIVE) {
            syncProductQuietly(id);
        } else {
            syncPayloadQuietly(id);
        }
    }

    @Override
    public void deleteProduct(Long id) {
        Product p = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm"));
        p.setDeletedAt(LocalDateTime.now());
        p.setStatus(EntityStatus.DELETED);
        productRepository.save(p);
        try {
            embeddingSyncService.deleteProduct(id);
        } catch (Exception ex) {
            org.slf4j.LoggerFactory.getLogger(ProductServiceImpl.class)
                    .warn("Không thể xóa embedding của sản phẩm {}: {}", id, ex.getMessage());
        }
    }

    private void syncProductQuietly(Long productId) {
        try {
            embeddingSyncService.syncProduct(productId);
        } catch (Exception ex) {
            org.slf4j.LoggerFactory.getLogger(ProductServiceImpl.class)
                    .warn("Không thể đồng bộ FashionCLIP cho sản phẩm {}: {}", productId, ex.getMessage());
        }
    }

    private void syncPayloadQuietly(Long productId) {
        try {
            embeddingSyncService.refreshProductPayload(productId);
        } catch (Exception ex) {
            org.slf4j.LoggerFactory.getLogger(ProductServiceImpl.class)
                    .warn("Không thể cập nhật payload embedding của sản phẩm {}: {}", productId, ex.getMessage());
        }
    }

    private ProductResponse mapToResponse(Product p) {
        ProductResponse res = new ProductResponse();
        res.setId(p.getId());
        res.setCategoryId(p.getCategoryId());
        res.setBrandId(p.getBrandId());
        res.setName(p.getName());
        res.setSlug(p.getSlug());
        res.setDescription(p.getDescription());
        res.setShortDescription(p.getShortDescription());
        res.setBasePrice(p.getBasePrice());
        res.setDiscountPrice(p.getDiscountPrice());
        res.setGender(p.getGender());
        res.setTags(p.getTags());
        res.setViewCount(p.getViewCount());
        res.setStatus(p.getStatus() != null ? p.getStatus().name() : null);
        res.setUpdatedAt(p.getUpdatedAt());
        res.setCreatedAt(p.getCreatedAt());
        return res;
    }

    /** Slug không chứa timestamp; nếu trùng sẽ thêm hậu tố -2, -3, ... */
    private String generateUniqueSlug(String name, Long excludeId) {
        String base = slugify(name);
        if (base.isEmpty()) {
            base = "san-pham";
        }
        String candidate = base;
        int i = 2;
        while (slugExists(candidate, excludeId)) {
            candidate = base + "-" + i++;
        }
        return candidate;
    }

    private boolean slugExists(String slug, Long excludeId) {
        return excludeId == null
                ? productRepository.existsBySlug(slug)
                : productRepository.existsBySlugAndIdNot(slug, excludeId);
    }

    private String slugify(String name) {
        if (name == null || name.isBlank()) {
            return "";
        }
        return Normalizer.normalize(name, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase()
                .replace("đ", "d")
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
    }

    private String formatName(String name) {
        String[] formattedName = name.trim().toLowerCase().split("\\s+");
        for (int i = 0; i < formattedName.length; i++) {
            formattedName[i] = Character.toUpperCase(formattedName[i].charAt(0)) + formattedName[i].substring(1);
        }
        return String.join(" ", formattedName);
    }
}
