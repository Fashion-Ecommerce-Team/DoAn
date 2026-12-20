package ecommerce.admin.service.impl;

import ecommerce.admin.dto.response.OrderDetailItemResponse;
import ecommerce.admin.dto.response.OrderResponse;
import ecommerce.admin.dto.response.OrderStatusHistoryResponse;
import ecommerce.admin.entity.Order;
import ecommerce.admin.entity.OrderDetail;
import ecommerce.admin.entity.OrderStatusHistory;
import ecommerce.admin.entity.Payment;
import ecommerce.admin.entity.UserAddress;
import ecommerce.common.constant.OrderStatus;
import ecommerce.common.constant.PaymentStatus;
import ecommerce.admin.repository.CouponRepository;
import ecommerce.admin.repository.ProductVariantRepository;
import ecommerce.admin.service.EmbeddingSyncService;
import lombok.extern.slf4j.Slf4j;
import ecommerce.admin.repository.OrderDetailRepository;
import ecommerce.admin.repository.OrderRepository;
import ecommerce.admin.repository.OrderStatusHistoryRepository;
import ecommerce.admin.repository.PaymentRepository;
import ecommerce.admin.repository.UserAddressRepository;
import ecommerce.admin.service.OrderService;
import ecommerce.common.exception.ResourceNotFoundException;
import ecommerce.common.response.PageResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.Optional;
import java.util.stream.Collectors;

@Slf4j
@Service
@Transactional
public class OrderServiceImpl implements OrderService {
    private static final String DEFAULT_CANCEL_NOTE = "Quản trị viên chuyển trạng thái Hủy đơn hàng";

    @Autowired
    private OrderRepository repository;

    @Autowired
    private ProductVariantRepository productVariantRepository;

    @Autowired
    private CouponRepository couponRepository;

    @Autowired
    private EmbeddingSyncService embeddingSyncService;

    @Autowired
    private OrderDetailRepository orderDetailRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private UserAddressRepository userAddressRepository;

    @Autowired
    private OrderStatusHistoryRepository orderStatusHistoryRepository;

    @Override
    public PageResponse<OrderResponse> getList(String search, String status, Long userId, int page, int size) {
        Pageable pageable = ecommerce.common.util.PageUtil.pageRequest(
                page, size, Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
        Specification<Order> spec = Specification.where(null);
        if (search != null && !search.trim().isEmpty()) {
            String keyword = "%" + search.trim().toLowerCase() + "%";
            spec = spec.and((root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("id").as(String.class)), keyword),
                cb.like(cb.lower(root.get("receiverName")), keyword),
                cb.like(cb.lower(root.get("receiverPhone")), keyword)
            ));
        }
        if (status != null && !status.trim().isEmpty() && !status.equalsIgnoreCase("ALL")) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        if (userId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("userId"), userId));
        }
        Page<Order> pageResult = repository.findAll(spec, pageable);
        return PageResponse.of(pageResult.map(this::mapToSummaryResponse));
    }

    @Override
    public OrderResponse getById(Long id) {
        Order entity = findById(id);
        OrderResponse response = mapToSummaryResponse(entity);

        // 1. Lấy danh sách sản phẩm trong đơn hàng
        List<OrderDetail> details = orderDetailRepository.findByOrderId(id);
        List<OrderDetailItemResponse> items = details.stream().map(d -> {
            BigDecimal qty = BigDecimal.valueOf(d.getQuantity() != null ? d.getQuantity() : 0);
            BigDecimal unitPrice = d.getUnitPrice() != null ? d.getUnitPrice() : BigDecimal.ZERO;
            BigDecimal subtotal = unitPrice.multiply(qty);

            return OrderDetailItemResponse.builder()
                    .id(d.getId())
                    .productVariantId(d.getProductVariantId())
                    .productName(d.getProductName())
                    .productImageUrl(d.getProductImageUrl())
                    .variantSize(d.getVariantSize())
                    .variantColor(d.getVariantColor())
                    .quantity(d.getQuantity())
                    .unitPrice(d.getUnitPrice())
                    .subtotal(subtotal)
                    .build();
        }).collect(Collectors.toList());
        response.setItems(items);

        // 2. Lấy lịch sử thay đổi trạng thái đơn hàng (order_status_history)
        response.setStatusHistory(getHistory(id));

        return response;
    }

    @Override
    public List<OrderStatusHistoryResponse> getHistory(Long id) {
        Order entity = findById(id);
        List<OrderStatusHistory> historyList = orderStatusHistoryRepository.findByOrderIdOrderByCreatedAtDesc(id);
        List<OrderStatusHistoryResponse> historyResponses = new ArrayList<>();

        for (OrderStatusHistory h : historyList) {
            historyResponses.add(OrderStatusHistoryResponse.builder()
                    .id(h.getId())
                    .orderId(h.getOrderId())
                    .oldStatus(h.getOldStatus())
                    .newStatus(h.getNewStatus())
                    .changedBy(h.getChangedBy())
                    .changedByName(h.getChangedBy() != null ? "Quản trị viên" : "Hệ thống")
                    .note(h.getNote())
                    .createdAt(h.getCreatedAt())
                    .build());
        }

        // Nếu chưa có lịch sử, khởi tạo mốc đầu tiên từ ngày tạo đơn
        if (historyResponses.isEmpty() && entity.getCreatedAt() != null) {
            historyResponses.add(OrderStatusHistoryResponse.builder()
                    .orderId(id)
                    .oldStatus(null)
                    .newStatus("PENDING")
                    .changedByName("Khách hàng")
                    .note("Khách hàng đặt đơn hàng thành công")
                    .createdAt(entity.getCreatedAt())
                    .build());
        }

        return historyResponses;
    }

    @Override
    public void updateStatus(Long id, String status) {
        updateStatus(id, status, null);
    }

    @Override
    public void updateStatus(Long id, String status, String note) {
        Order entity = findById(id);
        String oldStatus = entity.getStatus();

        OrderStatus target = OrderStatus.fromString(status);
        if (target == null) {
            throw new IllegalArgumentException("Trạng thái đơn hàng không hợp lệ: " + status);
        }

        OrderStatus current = OrderStatus.fromString(oldStatus);
        if (current == target) {
            return;
        }
        if (current == null || !current.canTransitionTo(target)) {
            if (target == OrderStatus.CANCELLED) {
                throw new IllegalStateException("Không thể hủy đơn hàng khi đơn đang giao hoặc đã hoàn thành");
            }
            throw new IllegalStateException(
                    String.format("Không thể chuyển trạng thái đơn hàng từ '%s' sang '%s'", oldStatus, target.name()));
        }

        if (target == OrderStatus.CANCELLED) {
            doCancel(entity, oldStatus, note);
            return;
        }

        entity.setStatus(target.name());
        entity.setUpdatedAt(LocalDateTime.now());
        repository.save(entity);

        // Đơn hoàn thành: thanh toán COD đang chờ được coi là đã thu tiền
        if (target == OrderStatus.COMPLETED && current == OrderStatus.SHIPPED) {
            paymentRepository.findTopByOrderIdOrderByCreatedAtDesc(id).ifPresent(p -> {
                boolean pending = PaymentStatus.PENDING.name().equalsIgnoreCase(p.getPaymentStatus());
                boolean cod = "COD".equalsIgnoreCase(p.getPaymentMethod());
                if (pending && cod) {
                    p.setPaymentStatus(PaymentStatus.PAID.name());
                    p.setPaidAt(LocalDateTime.now());
                    paymentRepository.save(p);
                }
            });
        }

        // Hoàn tất hoàn hàng: hoàn tồn kho và chuyển trạng thái thanh toán sang REFUNDED (không thêm trạng thái payment mới)
        if (target == OrderStatus.RETURN_COMPLETED) {
            restoreStockAndRefreshEmbeddings(id);
            paymentRepository.findTopByOrderIdOrderByCreatedAtDesc(id).ifPresent(p -> {
                PaymentStatus ps = PaymentStatus.fromString(p.getPaymentStatus());
                if (ps != PaymentStatus.REFUNDED) {
                    p.setPaymentStatus(PaymentStatus.REFUNDED.name());
                    paymentRepository.save(p);
                }
            });
        }

        String actionNote = (note != null && !note.trim().isEmpty())
                ? note.trim()
                : defaultTransitionNote(oldStatus, target);
        saveHistory(id, oldStatus, target.name(), actionNote);
    }

    private String defaultTransitionNote(String oldStatus, OrderStatus target) {
        return switch (target) {
            case RETURN_REQUESTED -> "Quản trị viên tạo yêu cầu hoàn hàng (Chờ xác nhận hoàn hàng)";
            case RETURN_APPROVED -> "Quản trị viên đã xác nhận yêu cầu hoàn hàng";
            case RETURN_SHIPPING -> "Đơn hàng hoàn đang được giao về kho";
            case RETURN_COMPLETED -> "Hoàn tất hoàn hàng, đã hoàn tồn kho và chuyển thanh toán sang Đã hoàn tiền (REFUNDED)";
            default -> String.format("Quản trị viên chuyển trạng thái từ '%s' sang '%s'", oldStatus, target.name());
        };
    }

    @Override
    public void cancel(Long id) {
        cancel(id, null);
    }

    @Override
    public void cancel(Long id, String reason) {
        Order entity = findById(id);
        String oldStatus = entity.getStatus();

        if ("CANCELLED".equalsIgnoreCase(oldStatus)) {
            throw new IllegalStateException("Đơn hàng này đã bị hủy trước đó");
        }
        OrderStatus current = OrderStatus.fromString(oldStatus);
        if (current == null || !current.canCancel()) {
            throw new IllegalStateException("Không thể hủy đơn hàng khi đơn đang giao hoặc đã hoàn thành");
        }
        doCancel(entity, oldStatus, reason);
    }

    /**
     * Hủy đơn: cập nhật trạng thái, hoàn tồn kho, hoàn lượt dùng coupon,
     * cập nhật trạng thái thanh toán và ghi lịch sử.
     */
    private void doCancel(Order entity, String oldStatus, String reason) {
        String finalReason = (reason != null && !reason.trim().isEmpty()) ? reason.trim() : DEFAULT_CANCEL_NOTE;
        LocalDateTime now = LocalDateTime.now();

        entity.setStatus(OrderStatus.CANCELLED.name());
        entity.setCancelledAt(now);
        entity.setCancelReason(finalReason);
        entity.setUpdatedAt(now);
        repository.save(entity);

        // 1. Hoàn lại tồn kho và đồng bộ embedding
        Set<Long> affectedProductIds = restoreStock(entity.getId());

        // 2. Hoàn lượt dùng coupon
        if (entity.getCouponId() != null) {
            couponRepository.findById(entity.getCouponId()).ifPresent(c -> {
                if (c.getUsedCount() != null && c.getUsedCount() > 0) {
                    c.setUsedCount(c.getUsedCount() - 1);
                    couponRepository.save(c);
                }
            });
        }

        // 3. Cập nhật trạng thái thanh toán: đã trả -> hoàn tiền, đang chờ -> thất bại
        paymentRepository.findTopByOrderIdOrderByCreatedAtDesc(entity.getId()).ifPresent(p -> {
            PaymentStatus ps = PaymentStatus.fromString(p.getPaymentStatus());
            if (ps == PaymentStatus.PAID) {
                p.setPaymentStatus(PaymentStatus.REFUNDED.name());
                paymentRepository.save(p);
            } else if (ps == PaymentStatus.PENDING) {
                p.setPaymentStatus(PaymentStatus.FAILED.name());
                p.setPaidAt(null);
                paymentRepository.save(p);
            }
        });

        // 4. Lịch sử
        String actionNote = finalReason.equals(DEFAULT_CANCEL_NOTE)
                ? DEFAULT_CANCEL_NOTE
                : ("Quản trị viên hủy đơn hàng: " + finalReason);
        saveHistory(entity.getId(), oldStatus, OrderStatus.CANCELLED.name(), actionNote);

        // 5. Cập nhật in_stock trên Qdrant (không làm hỏng giao dịch nếu lỗi)
        refreshProductEmbeddingsQuietly(affectedProductIds);
    }

    private void restoreStockAndRefreshEmbeddings(Long orderId) {
        Set<Long> affectedProductIds = restoreStock(orderId);
        refreshProductEmbeddingsQuietly(affectedProductIds);
    }

    private Set<Long> restoreStock(Long orderId) {
        Set<Long> affectedProductIds = new HashSet<>();
        for (OrderDetail d : orderDetailRepository.findByOrderId(orderId)) {
            if (d.getProductVariantId() == null || d.getQuantity() == null || d.getQuantity() <= 0) {
                continue;
            }
            productVariantRepository.findById(d.getProductVariantId()).ifPresent(v -> {
                int stock = v.getStockQuantity() != null ? v.getStockQuantity() : 0;
                v.setStockQuantity(stock + d.getQuantity());
                productVariantRepository.save(v);
                affectedProductIds.add(v.getProductId());
            });
        }
        return affectedProductIds;
    }

    private void refreshProductEmbeddingsQuietly(Set<Long> affectedProductIds) {
        for (Long productId : affectedProductIds) {
            try {
                embeddingSyncService.refreshProductPayload(productId);
            } catch (Exception ex) {
                log.warn("Không thể cập nhật payload embedding cho sản phẩm {}: {}", productId, ex.getMessage());
            }
        }
    }

    private void saveHistory(Long orderId, String oldStatus, String newStatus, String note) {
        orderStatusHistoryRepository.save(OrderStatusHistory.builder()
                .orderId(orderId)
                .oldStatus(oldStatus)
                .newStatus(newStatus)
                .changedBy(1L) // TODO: lấy id admin từ SecurityContext khi có xác thực
                .note(note)
                .createdAt(LocalDateTime.now())
                .build());
    }

    private Order findById(Long id) {
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Order not found with id " + id));
    }

    private OrderResponse mapToSummaryResponse(Order entity) {
        LocalDateTime cancelledAt = entity.getCancelledAt();
        String cancelReason = entity.getCancelReason();
        if ("CANCELLED".equalsIgnoreCase(entity.getStatus())) {
            if (cancelledAt == null) {
                cancelledAt = entity.getUpdatedAt() != null ? entity.getUpdatedAt() : entity.getCreatedAt();
            }
            if (cancelReason == null || cancelReason.trim().isEmpty()) {
                cancelReason = "Quản trị viên chuyển trạng thái Hủy đơn hàng";
            }
        }

        OrderResponse response = OrderResponse.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .couponId(entity.getCouponId())
                .receiverName(entity.getReceiverName())
                .receiverPhone(entity.getReceiverPhone())
                .shippingAddress(entity.getShippingAddress())
                .orderNote(entity.getOrderNote())
                .subtotalAmount(entity.getSubtotalAmount())
                .shippingFee(entity.getShippingFee())
                .discountAmount(entity.getDiscountAmount())
                .totalAmount(entity.getTotalAmount())
                .status(entity.getStatus())
                .cancelledAt(cancelledAt)
                .cancelReason(cancelReason)
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();

        // 1. Lấy địa chỉ mặc định của người dùng từ userId
        if (entity.getUserId() != null) {
            Optional<UserAddress> defaultAddrOpt = userAddressRepository.findByUserIdAndIsDefaultTrue(entity.getUserId());
            if (defaultAddrOpt.isEmpty()) {
                defaultAddrOpt = userAddressRepository.findFirstByUserIdOrderByIsDefaultDesc(entity.getUserId());
            }

            defaultAddrOpt.ifPresent(addr -> {
                String fullAddress = String.format("%s, %s, %s, %s",
                        addr.getStreetAddress() != null ? addr.getStreetAddress() : "",
                        addr.getWard() != null ? addr.getWard() : "",
                        addr.getDistrict() != null ? addr.getDistrict() : "",
                        addr.getProvince() != null ? addr.getProvince() : "").replaceAll("^(,\\s*)+|(,\\s*)+$", "");
                
                response.setCustomerDefaultAddress(fullAddress);

                // Nếu đơn hàng chưa có thông tin địa chỉ hoặc người nhận, dùng địa chỉ mặc định
                if (response.getShippingAddress() == null || response.getShippingAddress().trim().isEmpty()) {
                    response.setShippingAddress(fullAddress);
                }
                if (response.getReceiverName() == null || response.getReceiverName().trim().isEmpty()) {
                    response.setReceiverName(addr.getReceiverName());
                }
                if (response.getReceiverPhone() == null || response.getReceiverPhone().trim().isEmpty()) {
                    response.setReceiverPhone(addr.getReceiverPhone());
                }
            });
        }

        // 2. Gắn thông tin thanh toán nếu có
        Optional<Payment> paymentOpt = paymentRepository.findTopByOrderIdOrderByCreatedAtDesc(entity.getId());
        if (paymentOpt.isPresent()) {
            Payment p = paymentOpt.get();
            response.setPaymentMethod(p.getPaymentMethod());
            response.setPaymentStatus(p.getPaymentStatus());
            response.setTransactionId(p.getTransactionId());
            response.setPaidAt(p.getPaidAt());
        } else {
            response.setPaymentMethod("COD");
            response.setPaymentStatus("PENDING");
        }

        return response;
    }
}