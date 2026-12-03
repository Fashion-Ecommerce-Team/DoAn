package ecommerce.payment.service;

import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import ecommerce.order.service.OrderService;

@Service
public class PaymentExpirationService {

    private final JdbcTemplate jdbcTemplate;
    private final OrderService orderService;

    private static final String CANCEL_REASON =
            "Hệ thống tự động hủy do mã QR thanh toán hết hạn";

    public PaymentExpirationService(
            JdbcTemplate jdbcTemplate,
            OrderService orderService) {

        this.jdbcTemplate = jdbcTemplate;
        this.orderService = orderService;
    }

    // =====================================================
    // TÌM CÁC PAYMENT VIETQR ĐÃ HẾT HẠN
    // =====================================================

    @Transactional(readOnly = true)
    public List<Long> findExpiredPaymentIds() {

        return jdbcTemplate.queryForList("""
            SELECT p.id
            FROM payments p
            JOIN orders o
                ON o.id = p.order_id
            WHERE p.payment_method = 'VIETQR'
              AND p.payment_status = 'PENDING'
              AND p.expired_at IS NOT NULL
              AND p.expired_at <= NOW()
              AND p.paid_at IS NULL
              AND o.status = 'PENDING'
              AND p.id = (
                  SELECT MAX(p2.id)
                  FROM payments p2
                  WHERE p2.order_id = p.order_id
              )
              AND NOT EXISTS (
                  SELECT 1
                  FROM payments p3
                  WHERE p3.order_id = p.order_id
                    AND (
                        UPPER(p3.payment_status) IN (
                            'PAID',
                            'SUCCESS',
                            'COMPLETED'
                        )
                        OR p3.paid_at IS NOT NULL
                        OR (
                            p3.id <> p.id
                            AND (
                                p3.payment_status IS NULL
                                OR UPPER(p3.payment_status)
                                    = 'PENDING'
                            )
                        )
                    )
              )
            ORDER BY p.expired_at ASC, p.id ASC
            LIMIT 100
            """, Long.class);
    }

    // =====================================================
    // TỰ ĐỘNG HỦY ĐƠN HÀNG KHI QR HẾT HẠN
    // =====================================================

    @Transactional
    public boolean cancelExpiredPayment(Long paymentId) {

        if (paymentId == null || paymentId <= 0) {
            return false;
        }

        // 1. Lấy ID đơn hàng từ Payment
        List<Long> orderIds =
                jdbcTemplate.queryForList("""
                    SELECT order_id
                    FROM payments
                    WHERE id = ?
                    """, Long.class, paymentId);

        if (orderIds.isEmpty()) {
            return false;
        }

        Long orderId = orderIds.get(0);

        // 2. Khóa Order trước Payment
        // Đồng bộ với PaymentService hiện tại.
        List<Map<String, Object>> orders =
                jdbcTemplate.queryForList("""
                    SELECT id, user_id, status
                    FROM orders
                    WHERE id = ?
                    FOR UPDATE
                    """, orderId);

        if (orders.isEmpty()) {
            return false;
        }

        Map<String, Object> order = orders.get(0);

        String orderStatus =
                String.valueOf(order.get("status"));

        if (!"PENDING".equalsIgnoreCase(orderStatus)) {
            return false;
        }

        Long userId =
                ((Number) order.get("user_id")).longValue();

        // 3. Khóa toàn bộ Payment của đơn hàng
        List<Map<String, Object>> payments =
                jdbcTemplate.queryForList("""
                    SELECT
                        id,
                        payment_method,
                        payment_status,
                        paid_at,
                        CASE
                            WHEN expired_at IS NOT NULL
                             AND expired_at <= NOW()
                            THEN 1
                            ELSE 0
                        END AS is_expired
                    FROM payments
                    WHERE order_id = ?
                    ORDER BY id DESC
                    FOR UPDATE
                    """, orderId);

        if (payments.isEmpty()) {
            return false;
        }

        // 4. Không hủy đơn nếu đã thanh toán
        // hoặc còn Payment khác đang chờ xử lý.
        for (Map<String, Object> payment : payments) {

            Long currentPaymentId =
                    ((Number) payment.get("id")).longValue();

            String status =
                    String.valueOf(
                            payment.get("payment_status"));

            if ("PAID".equalsIgnoreCase(status)
                    || "SUCCESS".equalsIgnoreCase(status)
                    || "COMPLETED".equalsIgnoreCase(status)
                    || payment.get("paid_at") != null) {

                return false;
            }

            if (!paymentId.equals(currentPaymentId)
                    && (payment.get("payment_status") == null
                    || "PENDING".equalsIgnoreCase(status))) {

                return false;
            }
        }

        // 5. Chỉ xử lý Payment mới nhất
        Map<String, Object> latestPayment =
                payments.get(0);

        Long latestPaymentId =
                ((Number) latestPayment.get("id"))
                        .longValue();

        if (!paymentId.equals(latestPaymentId)) {
            return false;
        }

        String paymentMethod =
                String.valueOf(
                        latestPayment.get("payment_method"));

        String paymentStatus =
                String.valueOf(
                        latestPayment.get("payment_status"));

        if (!"VIETQR".equalsIgnoreCase(paymentMethod)) {
            return false;
        }

        if (!"PENDING".equalsIgnoreCase(paymentStatus)) {
            return false;
        }

        // 6. Kiểm tra lại thời hạn sau khi khóa
        Object expiredValue =
                latestPayment.get("is_expired");

        boolean isExpired =
                expiredValue instanceof Number
                && ((Number) expiredValue).intValue() == 1;

        if (!isExpired) {
            return false;
        }

        // 7. Tái sử dụng nghiệp vụ hủy đơn hiện tại
        orderService.cancelOrder(
                userId,
                orderId,
                CANCEL_REASON);

        return true;
    }
}