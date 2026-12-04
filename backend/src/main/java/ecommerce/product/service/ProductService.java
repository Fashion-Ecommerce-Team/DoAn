package ecommerce.product.service;

import ecommerce.admin.client.AiEmbeddingClient;
import ecommerce.admin.client.QdrantClient;
import ecommerce.common.exception.ResourceNotFoundException;
import ecommerce.common.response.PageResponse;
import ecommerce.product.dto.ProductDetailResponse;
import ecommerce.product.dto.ProductFilterRequest;
import ecommerce.product.dto.ProductSummaryResponse;
import ecommerce.product.entity.Product;
import ecommerce.product.repository.ProductRepository;
import ecommerce.product.repository.ProductSpecification;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class ProductService {

    private final ProductRepository productRepository;
    private final AiEmbeddingClient aiEmbeddingClient;
    private final QdrantClient qdrantClient;

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "createdAt", "basePrice", "discountPrice", "name", "id"
    );

    public ProductService(ProductRepository productRepository) {
        this(productRepository, null, null);
    }

    @Autowired
    public ProductService(ProductRepository productRepository,
                          AiEmbeddingClient aiEmbeddingClient,
                          QdrantClient qdrantClient) {
        this.productRepository = productRepository;
        this.aiEmbeddingClient = aiEmbeddingClient;
        this.qdrantClient = qdrantClient;
    }

    @Transactional(readOnly = true)
    public PageResponse<ProductSummaryResponse> exploreProducts(ProductFilterRequest filter) {
        if (filter.getKeyword() != null && !filter.getKeyword().isBlank()) {
            return searchProducts(filter);
        }

        Pageable pageable = createPageable(filter);
        Specification<Product> spec = ProductSpecification.filter(filter);
        Page<Product> productPage = productRepository.findAll(spec, pageable);

        List<ProductSummaryResponse> content = productPage.getContent().stream()
                .map(ProductSummaryResponse::fromEntity)
                .toList();

        return PageResponse.<ProductSummaryResponse>builder()
                .content(content)
                .pageNo(productPage.getNumber())
                .pageSize(productPage.getSize())
                .totalElements(productPage.getTotalElements())
                .totalPages(productPage.getTotalPages())
                .last(productPage.isLast())
                .build();
    }

    @Transactional(readOnly = true)
    public PageResponse<ProductSummaryResponse> searchProducts(ProductFilterRequest filter) {
        Pageable pageable = createPageable(filter);
        Specification<Product> spec = ProductSpecification.filter(filter);
        Page<Product> productPage = productRepository.findAll(spec, pageable);

        // Nếu khớp đa ngôn ngữ (Việt <-> Anh) tìm thấy sản phẩm, trả kết quả chính xác kèm bộ lọc
        if (productPage.getTotalElements() > 0) {
            List<ProductSummaryResponse> content = productPage.getContent().stream()
                    .map(ProductSummaryResponse::fromEntity)
                    .toList();

            return PageResponse.<ProductSummaryResponse>builder()
                    .content(content)
                    .pageNo(productPage.getNumber())
                    .pageSize(productPage.getSize())
                    .totalElements(productPage.getTotalElements())
                    .totalPages(productPage.getTotalPages())
                    .last(productPage.isLast())
                    .build();
        }

        // Fallback: Tìm kiếm ngữ nghĩa bằng vector Fashion-CLIP trên Qdrant (cho truy vấn mô tả tự do)
        if (filter.getKeyword() != null && !filter.getKeyword().isBlank()
                && aiEmbeddingClient != null && qdrantClient != null) {
            PageResponse<ProductSummaryResponse> semanticPage = semanticVectorSearch(filter, pageable);
            if (semanticPage != null) {
                return semanticPage;
            }
        }

        return PageResponse.<ProductSummaryResponse>builder()
                .content(Collections.emptyList())
                .pageNo(pageable.getPageNumber())
                .pageSize(pageable.getPageSize())
                .totalElements(0)
                .totalPages(0)
                .last(true)
                .build();
    }

    private PageResponse<ProductSummaryResponse> semanticVectorSearch(ProductFilterRequest filter, Pageable pageable) {
        try {
            SemanticQueryParser.ParsedQuery parsed = SemanticQueryParser.parse(filter.getKeyword());
            String queryForClip = parsed.englishSemanticQuery().isBlank()
                    ? filter.getKeyword().trim()
                    : parsed.englishSemanticQuery();

            List<Double> vector = aiEmbeddingClient.embedText(queryForClip);
            Map<Long, Double> qdrantScores = qdrantClient.searchProducts(vector, 120, 0.22);
            if (qdrantScores.isEmpty()) {
                return null;
            }

            List<Long> matchedIds = new ArrayList<>(qdrantScores.keySet());
            Specification<Product> baseSpec = ProductSpecification.filterWithoutKeyword(filter)
                    .and((root, q, cb) -> root.get("id").in(matchedIds));

            Map<Long, Product> productMap = productRepository.findAll(baseSpec).stream()
                    .collect(Collectors.toMap(Product::getId, Function.identity(), (a, b) -> a));

            List<ProductSummaryResponse> ranked = matchedIds.stream()
                    .filter(productMap::containsKey)
                    .map(id -> ProductSummaryResponse.fromEntityWithScore(productMap.get(id), qdrantScores.get(id)))
                    .toList();

            int total = ranked.size();
            int start = (int) pageable.getOffset();
            int end = Math.min(start + pageable.getPageSize(), total);
            List<ProductSummaryResponse> pageContent = (start < total) ? ranked.subList(start, end) : Collections.emptyList();
            int totalPages = (int) Math.ceil((double) total / pageable.getPageSize());

            return PageResponse.<ProductSummaryResponse>builder()
                    .content(pageContent)
                    .pageNo(pageable.getPageNumber())
                    .pageSize(pageable.getPageSize())
                    .totalElements(total)
                    .totalPages(totalPages)
                    .last(pageable.getPageNumber() + 1 >= totalPages)
                    .build();
        } catch (Exception ignored) {
            return null;
        }
    }

    @Transactional(readOnly = true)
    public ProductDetailResponse getProductById(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm với ID: " + id));
        return ProductDetailResponse.fromEntity(product);
    }

    @Transactional(readOnly = true)
    public ProductDetailResponse getProductBySlug(String slug) {
        Product product = productRepository.findBySlug(slug)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm với slug: " + slug));
        return ProductDetailResponse.fromEntity(product);
    }

    private Pageable createPageable(ProductFilterRequest filter) {
        int page = (filter.getPage() != null && filter.getPage() >= 0) ? filter.getPage() : 0;
        int size = (filter.getSize() != null && filter.getSize() > 0 && filter.getSize() <= 100) ? filter.getSize() : 12;

        String sortBy = filter.getSortBy();
        if (sortBy == null || !ALLOWED_SORT_FIELDS.contains(sortBy)) {
            sortBy = "createdAt";
        }

        Sort.Direction direction = "asc".equalsIgnoreCase(filter.getSortDir())
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;

        return PageRequest.of(page, size, Sort.by(direction, sortBy));
    }
}
