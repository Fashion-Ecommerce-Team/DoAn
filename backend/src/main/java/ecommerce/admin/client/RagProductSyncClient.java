package ecommerce.admin.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Gọi AI Service (FastAPI) để lấy thông tin và kích hoạt đồng bộ
 * collection sản phẩm phục vụ Chatbot RAG (Multilingual MiniLM 384d).
 */
@Component
public class RagProductSyncClient {

    private final RestClient rest;

    public RagProductSyncClient(@Value("${ai-service.url:http://localhost:8001}") String aiServiceBaseUrl) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10_000);
        factory.setReadTimeout(300_000); // Đồng bộ nhiều sản phẩm có thể mất vài chục giây
        String normalizedBase = aiServiceBaseUrl.endsWith("/")
                ? aiServiceBaseUrl.substring(0, aiServiceBaseUrl.length() - 1)
                : aiServiceBaseUrl;
        this.rest = RestClient.builder()
                .requestFactory(factory)
                .baseUrl(normalizedBase)
                .build();
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> getRagProductsInfo() {
        try {
            Map<String, Object> res = rest.get()
                    .uri("/api/v1/ai/rag/products-info")
                    .retrieve()
                    .body(Map.class);
            return res != null ? res : Map.of("exists", false, "points_count", 0, "status", "error");
        } catch (Exception e) {
            Map<String, Object> err = new LinkedHashMap<>();
            err.put("exists", false);
            err.put("points_count", 0);
            err.put("status", "error");
            err.put("error", "Không thể kết nối AI Service: " + e.getMessage());
            return err;
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> syncRagProducts() {
        Map<String, Object> res = rest.post()
                .uri("/api/v1/ai/rag/sync-products")
                .retrieve()
                .body(Map.class);
        if (res == null) {
            throw new IllegalStateException("AI Service không trả về kết quả đồng bộ sản phẩm RAG.");
        }
        return res;
    }
}
