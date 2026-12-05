package ecommerce.admin.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/**
 * Goi AI Service (ai-service, FastAPI + FashionCLIP) de lay vector 512 chieu.
 * Base URL mac dinh: http://localhost:8001/api/v1/fashionclip
 * Ket qua tra ve: { success, dimension, embedding: [...] }
 */
@Component
public class AiEmbeddingClient {

    public record BatchEmbedResult(String imageUrl, boolean success, List<Double> embedding, String error) {}

    public record ImageEmbedResult(List<Double> embedding, boolean isFashion, Double fashionScore, Double nonFashionScore) {}

    private final RestClient rest;
    private final int expectedDimension;

    public AiEmbeddingClient(@Value("${ai.service.url}") String baseUrl,
                             @Value("${qdrant.vector-size}") int expectedDimension) {
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(15_000);
        factory.setReadTimeout(180_000);
        this.rest = RestClient.builder()
                .requestFactory(factory)
                .baseUrl(baseUrl)
                .build();
        this.expectedDimension = expectedDimension;
    }

    public List<Double> embedImageUrl(String imageUrl) {
        return embedImageUrlWithMeta(imageUrl).embedding();
    }

    @SuppressWarnings("unchecked")
    public ImageEmbedResult embedImageUrlWithMeta(String imageUrl) {
        Map<String, Object> res = rest.post().uri("/embed/image-url")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("imageUrl", imageUrl))
                .retrieve().body(Map.class);
        return extractImageEmbedResult(res);
    }

    @SuppressWarnings("unchecked")
    public List<BatchEmbedResult> embedImageUrlsBatch(List<String> imageUrls, int batchSize, int maxWorkers, boolean useTta) {
        if (imageUrls == null || imageUrls.isEmpty()) {
            return List.of();
        }
        Map<String, Object> body = Map.of(
                "imageUrls", imageUrls,
                "batchSize", batchSize,
                "maxWorkers", maxWorkers,
                "useTta", useTta
        );
        Map<String, Object> res = rest.post().uri("/embed/image-urls-batch")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve().body(Map.class);
        if (res == null || !(res.get("results") instanceof List<?> rawList)) {
            throw new IllegalStateException("AI service khong tra ve truong 'results' cho batch embed");
        }
        List<BatchEmbedResult> out = new java.util.ArrayList<>(rawList.size());
        for (Object itemObj : rawList) {
            Map<String, Object> item = (Map<String, Object>) itemObj;
            String url = (String) item.get("imageUrl");
            boolean ok = Boolean.TRUE.equals(item.get("success"));
            String err = (String) item.get("error");
            List<Double> vec = null;
            if (ok && item.get("embedding") instanceof List<?> rawVec) {
                vec = ((List<Number>) rawVec).stream().map(Number::doubleValue).toList();
                if (vec.size() != expectedDimension) {
                    ok = false;
                    err = "So chieu vector sai: nhan " + vec.size() + ", can " + expectedDimension;
                    vec = null;
                }
            }
            out.add(new BatchEmbedResult(url, ok, vec, err));
        }
        return out;
    }

    public List<Double> embedText(String text) {
        Map<String, Object> res = rest.post().uri("/embed/text")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("text", text))
                .retrieve().body(Map.class);
        return extractEmbedding(res);
    }

    public List<Double> embedImageFile(byte[] bytes, String filename) {
        return embedImageFileWithMeta(bytes, filename).embedding();
    }

    @SuppressWarnings("unchecked")
    public ImageEmbedResult embedImageFileWithMeta(byte[] bytes, String filename) {
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {
                return filename;
            }
        });
        Map<String, Object> res = rest.post().uri("/embed/image")
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(body)
                .retrieve().body(Map.class);
        return extractImageEmbedResult(res);
    }

    private ImageEmbedResult extractImageEmbedResult(Map<String, Object> res) {
        List<Double> vector = extractEmbedding(res);
        boolean isFashion = res.get("isFashion") == null || Boolean.TRUE.equals(res.get("isFashion"));
        Double fashionScore = res.get("fashionScore") instanceof Number n ? n.doubleValue() : null;
        Double nonFashionScore = res.get("nonFashionScore") instanceof Number n ? n.doubleValue() : null;
        return new ImageEmbedResult(vector, isFashion, fashionScore, nonFashionScore);
    }

    @SuppressWarnings("unchecked")
    private List<Double> extractEmbedding(Map<String, Object> res) {
        if (res == null || res.get("embedding") == null) {
            throw new IllegalStateException("AI service khong tra ve truong 'embedding'");
        }
        List<Double> vector = ((List<Number>) res.get("embedding")).stream()
                .map(Number::doubleValue).toList();
        if (vector.size() != expectedDimension) {
            throw new IllegalStateException("So chieu vector sai: nhan " + vector.size()
                    + ", can " + expectedDimension);
        }
        return vector;
    }
}
