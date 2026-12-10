package ecommerce.product.service;

import ecommerce.admin.client.AiEmbeddingClient;
import ecommerce.admin.client.QdrantClient;
import ecommerce.common.exception.BadRequestException;
import ecommerce.common.response.PageResponse;
import ecommerce.product.client.AiServiceClient;
import ecommerce.product.dto.ProductFilterRequest;
import ecommerce.product.dto.ProductSummaryResponse;
import ecommerce.product.entity.Product;
import ecommerce.product.entity.ProductImage;
import ecommerce.product.entity.SearchLog;
import ecommerce.product.repository.ProductRepository;
import ecommerce.product.repository.ProductSpecification;
import ecommerce.product.repository.SearchLogRepository;
import ecommerce.user.entity.User;
import ecommerce.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class FashionClipService {

    private static final Logger log = LoggerFactory.getLogger(FashionClipService.class);

    private final ProductRepository productRepository;
    private final SearchLogRepository searchLogRepository;
    private final UserRepository userRepository;
    private final AiServiceClient aiServiceClient;
    private final AiEmbeddingClient aiEmbeddingClient;
    private final QdrantClient qdrantClient;

    public FashionClipService(ProductRepository productRepository,
                              SearchLogRepository searchLogRepository,
                              UserRepository userRepository,
                              AiServiceClient aiServiceClient) {
        this(productRepository, searchLogRepository, userRepository, aiServiceClient, null, null);
    }

    @Autowired
    public FashionClipService(ProductRepository productRepository,
                              SearchLogRepository searchLogRepository,
                              UserRepository userRepository,
                              AiServiceClient aiServiceClient,
                              AiEmbeddingClient aiEmbeddingClient,
                              QdrantClient qdrantClient) {
        this.productRepository = productRepository;
        this.searchLogRepository = searchLogRepository;
        this.userRepository = userRepository;
        this.aiServiceClient = aiServiceClient;
        this.aiEmbeddingClient = aiEmbeddingClient;
        this.qdrantClient = qdrantClient;
    }

    @Transactional(readOnly = true)
    public int syncCatalog() {
        try {
            List<Product> products = productRepository.findAll();
            List<AiServiceClient.ProductSyncItem> items = products.stream().map(p -> {
                String img = null;
                if (p.getImages() != null && !p.getImages().isEmpty()) {
                    img = p.getImages().stream()
                            .filter(i -> Boolean.TRUE.equals(i.getIsPrimary()))
                            .map(ProductImage::getImageUrl)
                            .findFirst()
                            .orElse(p.getImages().get(0).getImageUrl());
                }
                return AiServiceClient.ProductSyncItem.builder()
                        .id(p.getId())
                        .name(p.getName())
                        .imageUrl(img)
                        .category(p.getCategory() != null ? p.getCategory().getName() : "")
                        .brand(p.getBrand() != null ? p.getBrand().getName() : "")
                        .build();
            }).toList();

            aiServiceClient.syncCatalog(items);
            return items.size();
        } catch (Exception e) {
            log.warn("Could not sync catalog to AI service: {}", e.getMessage());
            return 0;
        }
    }

    private static final double IMAGE_SEARCH_SCORE_THRESHOLD = 0.74;
    private static final double HYBRID_SEARCH_SCORE_THRESHOLD = 0.72;
    private static final double TEXT_ONLY_SEARCH_SCORE_THRESHOLD = 0.22;

    private record QdrantSearchOutcome(
            List<AiServiceClient.AiSearchResultItem> items,
            boolean executed,
            boolean rejectedOutOfDomain
    ) {}

    @Transactional
    public PageResponse<ProductSummaryResponse> searchByImage(
            MultipartFile file,
            String imageUrl,
            ProductFilterRequest filter,
            String userEmail) {

        byte[] bytes = extractBytes(file);
        String filename = file != null ? file.getOriginalFilename() : null;

        if ((bytes == null || bytes.length == 0) && (imageUrl == null || imageUrl.isBlank())) {
            throw new BadRequestException("Vui lòng tải lên file ảnh hoặc nhập đường dẫn ảnh (imageUrl)!");
        }

        QdrantSearchOutcome outcome = searchQdrantByImage(bytes, filename, imageUrl, 120);
        List<AiServiceClient.AiSearchResultItem> aiResults = outcome.items();

        // Chỉ fallback về in-memory AI service khi Qdrant chưa thực thi được (KHÔNG fallback khi ảnh bị từ chối ngoài miền thời trang hoặc dưới ngưỡng)
        Set<Long> allowedIds = hasActiveFilters(filter) ? new HashSet<>(getFilteredProductIds(filter)) : null;
        if (!outcome.executed() && !outcome.rejectedOutOfDomain()) {
            List<Long> candidateList = allowedIds != null ? new ArrayList<>(allowedIds) : Collections.emptyList();
            aiResults = aiServiceClient.searchByImage(bytes, filename, imageUrl, candidateList, 50);
        } else if (allowedIds != null) {
            aiResults = aiResults.stream()
                    .filter(r -> allowedIds.contains(r.getProductId()))
                    .toList();
        }

        List<ProductSummaryResponse> content = mapAndRankProducts(aiResults);
        PageResponse<ProductSummaryResponse> pagedResponse = paginateResults(content, filter);

        saveSearchLog(
                userEmail,
                null,
                imageUrl != null ? imageUrl : (filename != null ? "[Uploaded File: " + filename + "]" : "image_search"),
                "IMAGE",
                pagedResponse.getTotalElements()
        );

        return pagedResponse;
    }

    @Transactional
    public PageResponse<ProductSummaryResponse> searchHybrid(
            MultipartFile file,
            String imageUrl,
            String keyword,
            Double imageWeight,
            ProductFilterRequest filter,
            String userEmail) {

        byte[] bytes = extractBytes(file);
        String filename = file != null ? file.getOriginalFilename() : null;

        boolean hasImage = (bytes != null && bytes.length > 0) || (imageUrl != null && !imageUrl.isBlank());
        boolean hasText = (keyword != null && !keyword.isBlank());

        if (!hasImage && !hasText) {
            throw new BadRequestException("Tìm kiếm đa phương thức (Hybrid) yêu cầu ít nhất hình ảnh hoặc từ khóa văn bản!");
        }

        double weight = (imageWeight != null && imageWeight >= 0.0 && imageWeight <= 1.0) ? imageWeight : 0.65;

        QdrantSearchOutcome outcome = searchQdrantHybrid(bytes, filename, imageUrl, keyword, weight, 120);
        List<AiServiceClient.AiSearchResultItem> aiResults = outcome.items();

        Set<Long> allowedIds = hasActiveFilters(filter) ? new HashSet<>(getFilteredProductIds(filter)) : null;
        if (!outcome.executed() && !outcome.rejectedOutOfDomain()) {
            List<Long> candidateList = allowedIds != null ? new ArrayList<>(allowedIds) : Collections.emptyList();
            aiResults = aiServiceClient.searchHybrid(bytes, filename, imageUrl, keyword, weight, candidateList, 50);
        } else if (allowedIds != null) {
            aiResults = aiResults.stream()
                    .filter(r -> allowedIds.contains(r.getProductId()))
                    .toList();
        }

        List<ProductSummaryResponse> content = mapAndRankProducts(aiResults);
        PageResponse<ProductSummaryResponse> pagedResponse = paginateResults(content, filter);

        saveSearchLog(
                userEmail,
                keyword,
                imageUrl != null ? imageUrl : (filename != null ? "[Uploaded File: " + filename + "]" : null),
                "HYBRID",
                pagedResponse.getTotalElements()
        );

        return pagedResponse;
    }

    private QdrantSearchOutcome searchQdrantByImage(
            byte[] bytes, String filename, String imageUrl, int limit) {
        if (aiEmbeddingClient == null || qdrantClient == null) {
            return new QdrantSearchOutcome(Collections.emptyList(), false, false);
        }
        try {
            AiEmbeddingClient.ImageEmbedResult embed = (bytes != null && bytes.length > 0)
                    ? aiEmbeddingClient.embedImageFileWithMeta(bytes, filename != null ? filename : "query.jpg")
                    : aiEmbeddingClient.embedImageUrlWithMeta(imageUrl.trim());
            if (!embed.isFashion()) {
                log.info("Từ chối ảnh tìm kiếm ngoài miền thời trang (fashion={}, nonFashion={})",
                        embed.fashionScore(), embed.nonFashionScore());
                return new QdrantSearchOutcome(Collections.emptyList(), true, true);
            }
            List<AiServiceClient.AiSearchResultItem> items =
                    toAiSearchItems(qdrantClient.searchProducts(embed.embedding(), limit, IMAGE_SEARCH_SCORE_THRESHOLD));
            return new QdrantSearchOutcome(items, true, false);
        } catch (Exception e) {
            log.warn("Qdrant image search failed: {}", e.getMessage());
            return new QdrantSearchOutcome(Collections.emptyList(), false, false);
        }
    }

    private QdrantSearchOutcome searchQdrantHybrid(
            byte[] bytes, String filename, String imageUrl, String keyword, double imageWeight, int limit) {
        if (aiEmbeddingClient == null || qdrantClient == null) {
            return new QdrantSearchOutcome(Collections.emptyList(), false, false);
        }
        try {
            List<Double> imgVec = null;
            if (bytes != null && bytes.length > 0) {
                AiEmbeddingClient.ImageEmbedResult embed =
                        aiEmbeddingClient.embedImageFileWithMeta(bytes, filename != null ? filename : "query.jpg");
                if (!embed.isFashion()) {
                    log.info("Từ chối tìm kiếm hybrid vì ảnh ngoài miền thời trang (fashion={}, nonFashion={})",
                            embed.fashionScore(), embed.nonFashionScore());
                    return new QdrantSearchOutcome(Collections.emptyList(), true, true);
                }
                imgVec = embed.embedding();
            } else if (imageUrl != null && !imageUrl.isBlank()) {
                AiEmbeddingClient.ImageEmbedResult embed =
                        aiEmbeddingClient.embedImageUrlWithMeta(imageUrl.trim());
                if (!embed.isFashion()) {
                    log.info("Từ chối tìm kiếm hybrid vì ảnh URL ngoài miền thời trang (fashion={}, nonFashion={})",
                            embed.fashionScore(), embed.nonFashionScore());
                    return new QdrantSearchOutcome(Collections.emptyList(), true, true);
                }
                imgVec = embed.embedding();
            }

            List<Double> txtVec = null;
            if (keyword != null && !keyword.isBlank()) {
                SemanticQueryParser.ParsedQuery parsed = SemanticQueryParser.parse(keyword);
                String clipQuery = parsed.englishSemanticQuery().isBlank() ? keyword.trim() : parsed.englishSemanticQuery();
                txtVec = aiEmbeddingClient.embedText(clipQuery);
            }

            List<Double> finalVec;
            double threshold;
            if (imgVec != null && txtVec != null && imgVec.size() == txtVec.size()) {
                double txtWeight = 1.0 - imageWeight;
                double[] combined = new double[imgVec.size()];
                double normSq = 0.0;
                for (int i = 0; i < combined.length; i++) {
                    combined[i] = imageWeight * imgVec.get(i) + txtWeight * txtVec.get(i);
                    normSq += combined[i] * combined[i];
                }
                double norm = Math.sqrt(normSq);
                List<Double> normalized = new ArrayList<>(combined.length);
                for (double v : combined) {
                    normalized.add(norm > 0 ? v / norm : 0.0);
                }
                finalVec = normalized;
                threshold = HYBRID_SEARCH_SCORE_THRESHOLD;
            } else if (imgVec != null) {
                finalVec = imgVec;
                threshold = IMAGE_SEARCH_SCORE_THRESHOLD;
            } else if (txtVec != null) {
                finalVec = txtVec;
                threshold = TEXT_ONLY_SEARCH_SCORE_THRESHOLD;
            } else {
                return new QdrantSearchOutcome(Collections.emptyList(), true, false);
            }

            List<AiServiceClient.AiSearchResultItem> items =
                    toAiSearchItems(qdrantClient.searchProducts(finalVec, limit, threshold));
            return new QdrantSearchOutcome(items, true, false);
        } catch (Exception e) {
            log.warn("Qdrant hybrid search failed: {}", e.getMessage());
            return new QdrantSearchOutcome(Collections.emptyList(), false, false);
        }
    }

    private List<AiServiceClient.AiSearchResultItem> toAiSearchItems(Map<Long, Double> qdrantScores) {
        if (qdrantScores == null || qdrantScores.isEmpty()) {
            return Collections.emptyList();
        }
        List<AiServiceClient.AiSearchResultItem> items = new ArrayList<>(qdrantScores.size());
        for (Map.Entry<Long, Double> entry : qdrantScores.entrySet()) {
            AiServiceClient.AiSearchResultItem item = new AiServiceClient.AiSearchResultItem();
            item.setProductId(entry.getKey());
            double clamped = Math.max(0.0, Math.min(1.0, entry.getValue()));
            item.setSimilarity(Math.round(clamped * 10000.0) / 10000.0);
            items.add(item);
        }
        return items;
    }

    private boolean hasActiveFilters(ProductFilterRequest filter) {
        if (filter == null) return false;
        return filter.getCategoryId() != null
                || (filter.getCategorySlug() != null && !filter.getCategorySlug().isBlank())
                || filter.getBrandId() != null
                || (filter.getBrandSlug() != null && !filter.getBrandSlug().isBlank())
                || (filter.getGender() != null && !filter.getGender().isBlank())
                || filter.getMinPrice() != null
                || filter.getMaxPrice() != null;
    }

    private List<Long> getFilteredProductIds(ProductFilterRequest filter) {
        if (filter == null) {
            return Collections.emptyList();
        }
        Specification<Product> spec = ProductSpecification.filterWithoutKeyword(filter);
        return productRepository.findAll(spec).stream().map(Product::getId).toList();
    }

    private List<ProductSummaryResponse> mapAndRankProducts(
            List<AiServiceClient.AiSearchResultItem> aiResults) {

        if (aiResults != null && !aiResults.isEmpty()) {
            List<Long> productIds = aiResults.stream().map(AiServiceClient.AiSearchResultItem::getProductId).toList();
            Map<Long, Double> scoreMap = aiResults.stream()
                    .collect(Collectors.toMap(
                            AiServiceClient.AiSearchResultItem::getProductId,
                            AiServiceClient.AiSearchResultItem::getSimilarity,
                            Math::max
                    ));

            Map<Long, Product> productMap = productRepository.findAllById(productIds).stream()
                    .filter(p -> "ACTIVE".equalsIgnoreCase(p.getStatus()) && p.getDeletedAt() == null)
                    .collect(Collectors.toMap(Product::getId, Function.identity()));

            List<ProductSummaryResponse> list = new ArrayList<>();
            for (Long pid : productIds) {
                Product p = productMap.get(pid);
                if (p != null) {
                    list.add(ProductSummaryResponse.fromEntityWithScore(p, scoreMap.get(pid)));
                }
            }
            return list;
        }

        return Collections.emptyList();
    }

    private PageResponse<ProductSummaryResponse> paginateResults(
            List<ProductSummaryResponse> list,
            ProductFilterRequest filter) {

        int page = (filter != null && filter.getPage() != null && filter.getPage() >= 0) ? filter.getPage() : 0;
        int size = (filter != null && filter.getSize() != null && filter.getSize() > 0) ? filter.getSize() : 12;

        int totalElements = list.size();
        int totalPages = (int) Math.ceil((double) totalElements / size);
        if (totalPages == 0) totalPages = 1;

        int fromIndex = page * size;
        List<ProductSummaryResponse> pagedContent;
        if (fromIndex >= totalElements) {
            pagedContent = Collections.emptyList();
        } else {
            int toIndex = Math.min(fromIndex + size, totalElements);
            pagedContent = list.subList(fromIndex, toIndex);
        }

        boolean isLast = (page + 1) >= totalPages;

        return PageResponse.<ProductSummaryResponse>builder()
                .content(pagedContent)
                .pageNo(page)
                .pageSize(size)
                .totalElements(totalElements)
                .totalPages(totalPages)
                .last(isLast)
                .build();
    }

    private void saveSearchLog(String userEmail, String queryText, String queryImageUrl, String searchType, long resultCount) {
        try {
            User user = null;
            if (userEmail != null && !userEmail.isBlank()) {
                user = userRepository.findByEmail(userEmail).orElse(null);
            }

            SearchLog logEntry = SearchLog.builder()
                    .user(user)
                    .queryText(queryText)
                    .queryImageUrl(queryImageUrl)
                    .searchType(searchType)
                    .resultCount((int) resultCount)
                    .build();

            searchLogRepository.save(logEntry);
        } catch (Exception e) {
            log.warn("Could not save search log: {}", e.getMessage());
        }
    }

    private byte[] extractBytes(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            return null;
        }
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new BadRequestException("Không thể đọc dữ liệu file ảnh: " + e.getMessage());
        }
    }
}
