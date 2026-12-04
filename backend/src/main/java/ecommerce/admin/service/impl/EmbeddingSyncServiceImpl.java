package ecommerce.admin.service.impl;

import ecommerce.admin.client.AiEmbeddingClient;
import ecommerce.admin.client.QdrantClient;
import ecommerce.admin.dto.response.EmbeddingLogResponse;
import ecommerce.admin.entity.EmbeddingSyncLog;
import ecommerce.admin.entity.Product;
import ecommerce.admin.entity.ProductImage;
import ecommerce.admin.repository.*;
import ecommerce.admin.service.EmbeddingSyncService;
import ecommerce.common.constant.EntityStatus;
import ecommerce.common.exception.ResourceNotFoundException;
import ecommerce.common.response.PageResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;

@Slf4j
@Service
public class EmbeddingSyncServiceImpl implements EmbeddingSyncService {

    @Autowired private EmbeddingSyncLogRepository logRepo;
    @Autowired private ProductRepository productRepo;
    @Autowired private ProductImageRepository imageRepo;
    @Autowired private CategoryRepository categoryRepo;
    @Autowired private BrandRepository brandRepo;
    @Autowired private ProductVariantRepository variantRepo;
    @Autowired private AiEmbeddingClient ai;
    @Autowired private QdrantClient qdrant;

    @Value("${embedding.model-version}")
    private String modelVersion;

    @Override
    public PageResponse<EmbeddingLogResponse> getList(String status, Long productId, int page, int size) {
        var pageable = ecommerce.common.util.PageUtil.pageRequest(page, size, Sort.by("updatedAt").descending());
        return PageResponse.of(logRepo.filter(status, productId, pageable).map(EmbeddingLogResponse::from));
    }

    @Override
    public PageResponse<ecommerce.admin.dto.response.MissingEmbeddingProductResponse> getMissingProducts(String keyword, int page, int size) {
        var pageable = ecommerce.common.util.PageUtil.pageRequest(page, size, Sort.by("id").descending());
        return PageResponse.of(productRepo.findProductsWithoutEmbedding(keyword, pageable)
                .map(ecommerce.admin.dto.response.MissingEmbeddingProductResponse::from));
    }

    @Override
    public Map<String, Object> getStatus() {
        long totalProducts = productRepo.count();
        long syncedProducts = logRepo.countSyncedProducts();
        long successPoints = logRepo.countByStatus("SUCCESS");
        long failedPoints = logRepo.countByStatus("FAILED");
        long pendingPoints = logRepo.countByStatus("PENDING");
        long noImageCount = logRepo.countByStatus("NO_IMAGE");
        long needsResyncCount = logRepo.countByNeedsResyncTrue();

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalProducts", totalProducts);
        m.put("syncedProducts", syncedProducts);
        m.put("missingProducts", Math.max(0, totalProducts - syncedProducts));
        m.put("noImageProducts", noImageCount);
        m.put("needsResyncProducts", needsResyncCount);
        m.put("successPoints", successPoints);
        m.put("failedPoints", failedPoints);
        m.put("pendingPoints", pendingPoints);
        m.put("collection", qdrant.getCollection());
        m.put("modelVersion", modelVersion);
        return m;
    }

    @Override
    public Map<String, Object> syncProduct(Long productId) {
        Product product = productRepo.findById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm id=" + productId));

        if (product.getStatus() == EntityStatus.DELETED) {
            deleteProduct(productId);
            return Map.of("productId", productId, "status", "DELETED", "message", "Sản phẩm đã bị xóa");
        }

        List<ProductImage> images = imageRepo.findByProductId(productId);
        if (images == null || images.isEmpty()) {
            // Trường hợp 2: Sản phẩm chưa có ảnh -> ghi log NO_IMAGE, không đẩy vào Qdrant
            EmbeddingSyncLog noImgLog = logRepo.findByProductIdAndImageId(productId, null)
                    .orElseGet(() -> EmbeddingSyncLog.builder().productId(productId).build());
            noImgLog.setImageId(null);
            noImgLog.setQdrantPointId(null);
            noImgLog.setModelVersion(modelVersion);
            noImgLog.setEmbeddingType("IMAGE");
            noImgLog.setStatus("NO_IMAGE");
            noImgLog.setNeedsResync(false);
            noImgLog.setErrorMessage("Sản phẩm chưa có ảnh trong hệ thống");
            noImgLog.setSyncedAt(null);
            logRepo.save(noImgLog);

            return Map.of("productId", productId, "images", 0, "status", "NO_IMAGE",
                    "message", "Sản phẩm chưa có ảnh, chưa thể tạo vector embedding");
        }

        // Nếu trước đó có log NO_IMAGE thì xóa đi vì giờ đã có ảnh
        logRepo.findByProductIdAndImageId(productId, null).ifPresent(l -> logRepo.delete(l));

        qdrant.ensureCollection();
        Map<Long, Map<String, Object>> batchRes = syncProductsBatch(List.of(productId));
        return batchRes.getOrDefault(productId, Map.of("productId", productId, "totalImages", images.size(), "successImages", 0, "failedImages", images.size()));
    }

    @Override
    public Map<Long, Map<String, Object>> syncProductsBatch(List<Long> productIds) {
        Map<Long, Map<String, Object>> results = new LinkedHashMap<>();
        if (productIds == null || productIds.isEmpty()) {
            return results;
        }

        qdrant.ensureCollection();

        List<Product> products = productRepo.findAllById(productIds);
        Map<Long, Product> productMap = new LinkedHashMap<>();
        for (Product p : products) {
            productMap.put(p.getId(), p);
        }

        // Pre-load category & brand names để tránh N+1 queries
        Set<Long> catIds = new HashSet<>();
        Set<Long> brandIds = new HashSet<>();
        for (Product p : products) {
            if (p.getCategoryId() != null) catIds.add(p.getCategoryId());
            if (p.getBrandId() != null) brandIds.add(p.getBrandId());
        }
        Map<Long, String> categoryNames = new HashMap<>();
        if (!catIds.isEmpty()) {
            categoryRepo.findAllById(catIds).forEach(c -> categoryNames.put(c.getId(), c.getName()));
        }
        Map<Long, String> brandNames = new HashMap<>();
        if (!brandIds.isEmpty()) {
            brandRepo.findAllById(brandIds).forEach(b -> brandNames.put(b.getId(), b.getName()));
        }

        // Pre-load existing logs trong 1 query
        Map<String, EmbeddingSyncLog> existingLogs = new HashMap<>();
        for (EmbeddingSyncLog l : logRepo.findByProductIdIn(productIds)) {
            existingLogs.put(l.getProductId() + ":" + l.getImageId(), l);
        }

        record ImageTask(Product product, ProductImage image, String pointId, EmbeddingSyncLog syncLog) {}
        List<ImageTask> tasks = new ArrayList<>();
        List<EmbeddingSyncLog> logsToDelete = new ArrayList<>();
        List<EmbeddingSyncLog> logsToSave = new ArrayList<>();
        Map<Long, int[]> perProductStats = new LinkedHashMap<>(); // [total, ok, fail]

        for (Long pid : productIds) {
            Product product = productMap.get(pid);
            if (product == null) {
                results.put(pid, Map.of("productId", pid, "totalImages", 0, "successImages", 0, "failedImages", 0, "status", "NOT_FOUND"));
                continue;
            }
            if (product.getStatus() == EntityStatus.DELETED) {
                deleteProduct(pid);
                results.put(pid, Map.of("productId", pid, "totalImages", 0, "successImages", 0, "failedImages", 0, "status", "DELETED"));
                continue;
            }

            List<ProductImage> images = imageRepo.findByProductId(pid);
            if (images == null || images.isEmpty()) {
                EmbeddingSyncLog noImgLog = existingLogs.getOrDefault(
                        pid + ":null",
                        EmbeddingSyncLog.builder().productId(pid).build()
                );
                noImgLog.setImageId(null);
                noImgLog.setQdrantPointId(null);
                noImgLog.setModelVersion(modelVersion);
                noImgLog.setEmbeddingType("IMAGE");
                noImgLog.setStatus("NO_IMAGE");
                noImgLog.setNeedsResync(false);
                noImgLog.setErrorMessage("Sản phẩm chưa có ảnh trong hệ thống");
                noImgLog.setSyncedAt(null);
                logsToSave.add(noImgLog);
                results.put(pid, Map.of("productId", pid, "totalImages", 0, "successImages", 0, "failedImages", 0, "status", "NO_IMAGE"));
                continue;
            }

            EmbeddingSyncLog oldNoImg = existingLogs.get(pid + ":null");
            if (oldNoImg != null) {
                logsToDelete.add(oldNoImg);
            }

            perProductStats.put(pid, new int[]{images.size(), 0, 0});
            for (ProductImage img : images) {
                String pointId = generatePointId(pid, img.getId());
                EmbeddingSyncLog syncLog = existingLogs.getOrDefault(
                        pid + ":" + img.getId(),
                        EmbeddingSyncLog.builder().productId(pid).imageId(img.getId()).build()
                );
                syncLog.setQdrantPointId(pointId);
                syncLog.setModelVersion(modelVersion);
                syncLog.setEmbeddingType("IMAGE");
                syncLog.setNeedsResync(false);
                tasks.add(new ImageTask(product, img, pointId, syncLog));
            }
        }

        if (!logsToDelete.isEmpty()) {
            logRepo.deleteAll(logsToDelete);
        }

        if (!tasks.isEmpty()) {
            List<String> urls = tasks.stream().map(t -> t.image().getImageUrl()).toList();
            List<AiEmbeddingClient.BatchEmbedResult> embedResults;
            try {
                embedResults = ai.embedImageUrlsBatch(urls, 32, 16, false);
            } catch (Exception e) {
                log.error("Batch embed failed cho {} ảnh: {}", urls.size(), e.getMessage());
                String errMsg = e.getMessage();
                String trimmedErr = errMsg != null && errMsg.length() > 1000 ? errMsg.substring(0, 1000) : errMsg;
                for (ImageTask task : tasks) {
                    task.syncLog().setStatus("FAILED");
                    task.syncLog().setErrorMessage(trimmedErr);
                    logsToSave.add(task.syncLog());
                    perProductStats.get(task.product().getId())[2]++;
                }
                embedResults = List.of();
            }

            if (!embedResults.isEmpty()) {
                // Pre-build product payload 1 lần cho mỗi sản phẩm trong batch
                Map<Long, Map<String, Object>> basePayloads = new HashMap<>();
                for (Long pid : perProductStats.keySet()) {
                    Product p = productMap.get(pid);
                    basePayloads.put(pid, buildProductPayloadFast(p, categoryNames, brandNames));
                }

                List<Map<String, Object>> qdrantPoints = new ArrayList<>();
                List<ImageTask> succeededTasks = new ArrayList<>();

                for (int i = 0; i < tasks.size(); i++) {
                    ImageTask task = tasks.get(i);
                    AiEmbeddingClient.BatchEmbedResult r = i < embedResults.size() ? embedResults.get(i) : null;
                    if (r != null && r.success() && r.embedding() != null) {
                        Map<String, Object> payload = new LinkedHashMap<>(basePayloads.get(task.product().getId()));
                        payload.put("product_id", task.product().getId());
                        payload.put("image_id", task.image().getId());
                        payload.put("image_url", task.image().getImageUrl());
                        payload.put("is_primary", Boolean.TRUE.equals(task.image().getIsPrimary()));

                        qdrantPoints.add(Map.of(
                                "id", task.pointId(),
                                "vector", r.embedding(),
                                "payload", payload
                        ));
                        succeededTasks.add(task);
                    } else {
                        String err = (r != null && r.error() != null) ? r.error() : "Lỗi không xác định khi tạo vector";
                        task.syncLog().setStatus("FAILED");
                        task.syncLog().setErrorMessage(err.length() > 1000 ? err.substring(0, 1000) : err);
                        logsToSave.add(task.syncLog());
                        perProductStats.get(task.product().getId())[2]++;
                    }
                }

                if (!qdrantPoints.isEmpty()) {
                    try {
                        qdrant.upsertBatch(qdrantPoints, false);
                        LocalDateTime now = LocalDateTime.now();
                        for (ImageTask task : succeededTasks) {
                            task.syncLog().setStatus("SUCCESS");
                            task.syncLog().setErrorMessage(null);
                            task.syncLog().setSyncedAt(now);
                            logsToSave.add(task.syncLog());
                            perProductStats.get(task.product().getId())[1]++;
                        }
                    } catch (Exception e) {
                        log.error("Qdrant upsertBatch failed cho {} points: {}", qdrantPoints.size(), e.getMessage());
                        String err = e.getMessage();
                        String trimmedErr = err != null && err.length() > 1000 ? err.substring(0, 1000) : err;
                        for (ImageTask task : succeededTasks) {
                            task.syncLog().setStatus("FAILED");
                            task.syncLog().setErrorMessage(trimmedErr);
                            logsToSave.add(task.syncLog());
                            perProductStats.get(task.product().getId())[2]++;
                        }
                    }
                }
            }
        }

        if (!logsToSave.isEmpty()) {
            logRepo.saveAll(logsToSave);
        }

        for (Map.Entry<Long, int[]> entry : perProductStats.entrySet()) {
            Long pid = entry.getKey();
            int[] st = entry.getValue();
            Map<String, Object> res = new LinkedHashMap<>();
            res.put("productId", pid);
            res.put("totalImages", st[0]);
            res.put("successImages", st[1]);
            res.put("failedImages", st[2]);
            results.put(pid, res);
        }

        return results;
    }

    @Override
    public boolean syncSingleImage(Long productId, Long imageId) {
        try {
            Product product = productRepo.findById(productId).orElse(null);
            ProductImage img = imageRepo.findById(imageId).orElse(null);
            if (product == null || img == null) {
                return false;
            }
            if (product.getStatus() == EntityStatus.DELETED) {
                return false;
            }
            // Xóa log NO_IMAGE nếu có
            logRepo.findByProductIdAndImageId(productId, null).ifPresent(logRepo::delete);

            qdrant.ensureCollection();
            return syncImage(product, img);
        } catch (Exception e) {
            log.error("Lỗi khi sync single image id={}: {}", imageId, e.getMessage());
            return false;
        }
    }

    @Override
    @Transactional
    public void deleteProduct(Long productId) {
        try {
            qdrant.deleteByProductId(productId);
        } catch (Exception e) {
            log.warn("Không thể xóa point trong Qdrant cho product {}: {}", productId, e.getMessage());
        }
        logRepo.deleteByProductId(productId);
    }

    @Override
    @Transactional
    public void deleteImage(Long productId, Long imageId) {
        String pointId = generatePointId(productId, imageId);
        try {
            qdrant.deleteByPointId(pointId);
        } catch (Exception e) {
            log.warn("Không thể xóa point {} trong Qdrant: {}", pointId, e.getMessage());
        }
        logRepo.deleteByProductIdAndImageId(productId, imageId);
    }

    @Override
    public void refreshProductPayload(Long productId) {
        try {
            Product p = productRepo.findById(productId).orElse(null);
            if (p == null) {
                return;
            }
            if (p.getStatus() == EntityStatus.DELETED) {
                deleteProduct(productId);
                return;
            }

            List<EmbeddingSyncLog> logs = logRepo.findByProductId(productId);
            boolean hasSuccess = logs.stream().anyMatch(l -> "SUCCESS".equals(l.getStatus()));
            if (!hasSuccess) {
                return; // Chưa từng embed thành công thì không có point để update payload
            }

            // Gọi Qdrant set_payload
            qdrant.setPayloadByProductId(productId, buildProductPayload(p));

            // Thành công: xóa cờ needs_resync
            for (EmbeddingSyncLog l : logs) {
                if (Boolean.TRUE.equals(l.getNeedsResync())) {
                    l.setNeedsResync(false);
                    logRepo.save(l);
                }
            }
        } catch (Exception e) {
            log.warn("Lỗi khi update payload Qdrant cho product {}: {}. Đánh dấu needs_resync=true", productId, e.getMessage());
            // Đánh dấu needs_resync để job D xử lý bù
            List<EmbeddingSyncLog> logs = logRepo.findByProductId(productId);
            for (EmbeddingSyncLog l : logs) {
                l.setNeedsResync(true);
                logRepo.save(l);
            }
        }
    }

    @Override
    public void refreshPayloadByCategory(Long categoryId, String categoryName) {
        try {
            // Lấy danh sách ID sản phẩm thuộc danh mục
            var products = productRepo.findAll().stream()
                    .filter(p -> categoryId != null && categoryId.equals(p.getCategoryId()))
                    .toList();
            for (Product p : products) {
                refreshProductPayload(p.getId());
            }
        } catch (Exception e) {
            log.error("Lỗi khi refresh payload theo category {}: {}", categoryId, e.getMessage());
        }
    }

    @Override
    public void refreshPayloadByBrand(Long brandId, String brandName) {
        try {
            var products = productRepo.findAll().stream()
                    .filter(p -> brandId != null && brandId.equals(p.getBrandId()))
                    .toList();
            for (Product p : products) {
                refreshProductPayload(p.getId());
            }
        } catch (Exception e) {
            log.error("Lỗi khi refresh payload theo brand {}: {}", brandId, e.getMessage());
        }
    }

    @Override
    public Map<String, Object> retryFailed() {
        Set<Long> productIds = new LinkedHashSet<>();
        // Sản phẩm bị FAILED
        logRepo.findByStatus("FAILED").forEach(l -> productIds.add(l.getProductId()));
        // Sản phẩm bị needs_resync
        logRepo.findByNeedsResyncTrue().forEach(l -> productIds.add(l.getProductId()));

        int ok = 0;
        int fail = 0;
        for (Long id : productIds) {
            try {
                syncProduct(id);
                refreshProductPayload(id);
                ok++;
            } catch (Exception e) {
                fail++;
            }
        }
        return Map.of("totalRetried", productIds.size(), "success", ok, "failed", fail);
    }

    @Override
    public Map<String, Object> qdrantInfo() {
        Map<String, Object> info = new LinkedHashMap<>();
        try {
            qdrant.ensureCollection();
            info.putAll(qdrant.info());
        } catch (Exception e) {
            info.put("error", e.getMessage());
        }
        info.put("collection", qdrant.getCollection());
        info.put("modelVersion", modelVersion);
        return info;
    }

    // =========================================================
    // PRIVATE HELPERS
    // =========================================================

    private boolean syncImage(Product product, ProductImage img) {
        EmbeddingSyncLog syncLog = logRepo.findByProductIdAndImageId(product.getId(), img.getId())
                .orElseGet(() -> EmbeddingSyncLog.builder()
                        .productId(product.getId())
                        .imageId(img.getId())
                        .build());

        String pointId = generatePointId(product.getId(), img.getId());
        syncLog.setQdrantPointId(pointId);
        syncLog.setModelVersion(modelVersion);
        syncLog.setEmbeddingType("IMAGE");
        syncLog.setStatus("PENDING");
        syncLog.setNeedsResync(false);
        syncLog.setErrorMessage(null);
        logRepo.save(syncLog);

        try {
            List<Double> vector = ai.embedImageUrl(img.getImageUrl());
            Map<String, Object> payload = buildPointPayload(product, img);
            qdrant.upsert(pointId, vector, payload);

            syncLog.setStatus("SUCCESS");
            syncLog.setSyncedAt(LocalDateTime.now());
            logRepo.save(syncLog);
            return true;
        } catch (Exception e) {
            log.error("Embed image failed for product={}, image={}: {}", product.getId(), img.getId(), e.getMessage());
            syncLog.setStatus("FAILED");
            String msg = e.getMessage();
            syncLog.setErrorMessage(msg != null && msg.length() > 1000 ? msg.substring(0, 1000) : msg);
            logRepo.save(syncLog);
            return false;
        }
    }

    private String generatePointId(Long productId, Long imageId) {
        return UUID.nameUUIDFromBytes(("product:" + productId + ":image:" + imageId)
                .getBytes(StandardCharsets.UTF_8)).toString();
    }

    /** Payload đầy đủ theo đặc tả của bạn cho Collection product_embeddings */
    private Map<String, Object> buildPointPayload(Product p, ProductImage img) {
        Map<String, Object> m = new LinkedHashMap<>(buildProductPayload(p));
        m.put("product_id", p.getId());
        m.put("image_id", img.getId());
        m.put("image_url", img.getImageUrl());
        m.put("is_primary", Boolean.TRUE.equals(img.getIsPrimary()));
        return m;
    }

    /** Các trường của sản phẩm dùng chung (dùng map pre-loaded cho batch sync) */
    private Map<String, Object> buildProductPayloadFast(Product p, Map<Long, String> categoryNames, Map<Long, String> brandNames) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("product_name", p.getName());
        m.put("product_slug", p.getSlug());
        m.put("base_price", p.getBasePrice() == null ? null : p.getBasePrice().doubleValue());
        m.put("discount_price", p.getDiscountPrice() == null ? null : p.getDiscountPrice().doubleValue());
        m.put("category_id", p.getCategoryId());
        m.put("category_name", p.getCategoryId() == null ? null : categoryNames.get(p.getCategoryId()));
        m.put("brand_id", p.getBrandId());
        m.put("brand_name", p.getBrandId() == null ? null : brandNames.get(p.getBrandId()));
        m.put("gender", p.getGender());
        m.put("tags", parseTags(p.getTags()));
        m.put("in_stock", isProductInStock(p.getId()));
        m.put("status", p.getStatus() == null ? "INACTIVE" : p.getStatus().name());
        return m;
    }

    /** Các trường của sản phẩm dùng chung cho cả Point Payload và Qdrant set_payload */
    private Map<String, Object> buildProductPayload(Product p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("product_name", p.getName());
        m.put("product_slug", p.getSlug());
        m.put("base_price", p.getBasePrice() == null ? null : p.getBasePrice().doubleValue());
        m.put("discount_price", p.getDiscountPrice() == null ? null : p.getDiscountPrice().doubleValue());
        m.put("category_id", p.getCategoryId());
        m.put("category_name", p.getCategoryId() == null ? null
                : categoryRepo.findById(p.getCategoryId()).map(c -> c.getName()).orElse(null));
        m.put("brand_id", p.getBrandId());
        m.put("brand_name", p.getBrandId() == null ? null
                : brandRepo.findById(p.getBrandId()).map(b -> b.getName()).orElse(null));
        m.put("gender", p.getGender());
        m.put("tags", parseTags(p.getTags()));
        m.put("in_stock", isProductInStock(p.getId()));
        m.put("status", p.getStatus() == null ? "INACTIVE" : p.getStatus().name());
        return m;
    }

    private boolean isProductInStock(Long productId) {
        try {
            return variantRepo.findByProductId(productId).stream()
                    .anyMatch(v -> v.getStockQuantity() != null && v.getStockQuantity() > 0
                            && (v.getStatus() == null || v.getStatus() == EntityStatus.ACTIVE));
        } catch (Exception e) {
            return false;
        }
    }

    private List<String> parseTags(String tags) {
        if (tags == null || tags.isBlank()) {
            return List.of();
        }
        return Arrays.stream(tags.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }
}
