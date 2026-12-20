package ecommerce.payment.controller;

import ecommerce.common.response.ApiResponse;
import ecommerce.payment.dto.CreatePaymentRequest;
import ecommerce.payment.dto.CreateQrRequest;
import ecommerce.payment.dto.PaymentCallbackRequest;
import ecommerce.payment.dto.SepayWebhookRequest;
import ecommerce.payment.service.PaymentService;
import ecommerce.security.CustomUserDetails;

import jakarta.validation.Valid;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    private final PaymentService paymentService;

    @Value("${payment.callback.secret:}")
    private String callbackSecret;

    @Value("${payment.sepay.webhook-api-key:}")
    private String sepayWebhookApiKey;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    // =====================================================
    // API 1: TẠO PAYMENT
    // =====================================================

    @PostMapping("/create")
    public ResponseEntity<ApiResponse<Map<String, Object>>>
            createPayment(
                    @AuthenticationPrincipal
                    CustomUserDetails currentUser,
                    @Valid @RequestBody
                    CreatePaymentRequest request) {

        Map<String, Object> result =
                paymentService.createPayment(
                        currentUser.getUserId(),
                        request.getOrderId(),
                        request.getPaymentMethod());

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tạo hoặc lấy giao dịch thanh toán thành công",
                        result));
    }

    // =====================================================
    // API 2: CHI TIẾT PAYMENT
    // =====================================================

    @GetMapping("/{paymentId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>>
            getPaymentDetail(
                    @AuthenticationPrincipal
                    CustomUserDetails currentUser,
                    @PathVariable Long paymentId) {

        Map<String, Object> result =
                paymentService.getPaymentDetail(
                        currentUser.getUserId(),
                        paymentId);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Lấy chi tiết Payment thành công",
                        result));
    }

    // =====================================================
    // API 3: TRẠNG THÁI PAYMENT
    // =====================================================

    @GetMapping("/{paymentId}/status")
    public ResponseEntity<ApiResponse<Map<String, Object>>>
            getPaymentStatus(
                    @AuthenticationPrincipal
                    CustomUserDetails currentUser,
                    @PathVariable Long paymentId) {

        Map<String, Object> result =
                paymentService.getPaymentStatus(
                        currentUser.getUserId(),
                        paymentId);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Lấy trạng thái Payment thành công",
                        result));
    }

    // =====================================================
    // API 4: TẠO QR
    // =====================================================

    @PostMapping("/qr")
    public ResponseEntity<ApiResponse<Map<String, Object>>>
            createQrPayment(
                    @AuthenticationPrincipal
                    CustomUserDetails currentUser,
                    @Valid @RequestBody
                    CreateQrRequest request) {

        Map<String, Object> result =
                paymentService.createQrPayment(
                        currentUser.getUserId(),
                        request.getPaymentId());

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tạo hoặc lấy QR thanh toán thành công",
                        result));
    }

    // =====================================================
    // API 5: CALLBACK
    // =====================================================

    @PostMapping("/callback")
    public ResponseEntity<ApiResponse<Map<String, Object>>>
            paymentCallback(
                    @RequestHeader(
                        value = "X-Payment-Callback-Secret",
                        required = false
                    ) String requestSecret,
                    @Valid @RequestBody
                    PaymentCallbackRequest request) {

        if (callbackSecret == null
                || callbackSecret.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Chưa cấu hình PAYMENT_CALLBACK_SECRET");
        }

        if (requestSecret == null
                || !MessageDigest.isEqual(
                        callbackSecret.getBytes(
                                StandardCharsets.UTF_8),
                        requestSecret.getBytes(
                                StandardCharsets.UTF_8))) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Callback secret không hợp lệ");
        }

        Map<String, Object> result =
                paymentService.handlePaymentCallback(
                        request.getPaymentId(),
                        request.getTransactionId(),
                        request.getPaymentStatus());

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Cập nhật kết quả thanh toán thành công",
                        result));
    }

    // =====================================================
    // API 6: LẤY PAYMENT THEO ORDER ID
    // =====================================================

    @GetMapping("/order/{orderId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>>
            getPaymentByOrder(
                    @AuthenticationPrincipal
                    CustomUserDetails currentUser,
                    @PathVariable Long orderId) {

        Map<String, Object> result =
                paymentService.getPaymentByOrder(
                        currentUser.getUserId(),
                        orderId);

        return ResponseEntity.ok(
                ApiResponse.success(
                        "Lấy Payment theo Order thành công",
                        result));
    }

    // =====================================================
    // API 7: SEPAY WEBHOOK
    // =====================================================

    @PostMapping("/sepay/webhook")
    public ResponseEntity<Map<String, Object>> sepayWebhook(
            @RequestHeader(
                value = "Authorization",
                required = false
            ) String authorization,
            @RequestBody SepayWebhookRequest request) {

        // 1. Kiểm tra cấu hình API Key
        if (sepayWebhookApiKey == null
                || sepayWebhookApiKey.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Chưa cấu hình SePay Webhook API Key");
        }

        // 2. Xác thực Webhook
        String expectedAuthorization =
                "Apikey " + sepayWebhookApiKey;

        if (authorization == null
                || !MessageDigest.isEqual(
                        expectedAuthorization.getBytes(
                                StandardCharsets.UTF_8),
                        authorization.getBytes(
                                StandardCharsets.UTF_8))) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "SePay API Key không hợp lệ");
        }

        // 3. Xử lý giao dịch
        boolean processed =
                paymentService.handleSepayWebhook(request);

        // 4. Phản hồi kết quả cho SePay
        return ResponseEntity.ok(
                Map.of(
                        "success", true,
                        "processed", processed));
    }
}
