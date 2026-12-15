package ecommerce.admin;

import ecommerce.admin.entity.Order;
import ecommerce.admin.entity.OrderDetail;
import ecommerce.admin.entity.Payment;
import ecommerce.admin.entity.ProductVariant;
import ecommerce.admin.repository.OrderDetailRepository;
import ecommerce.admin.repository.OrderRepository;
import ecommerce.admin.repository.OrderStatusHistoryRepository;
import ecommerce.admin.repository.PaymentRepository;
import ecommerce.admin.repository.ProductVariantRepository;
import ecommerce.admin.service.EmbeddingSyncService;
import ecommerce.admin.service.impl.OrderServiceImpl;
import ecommerce.common.constant.OrderStatus;
import ecommerce.common.constant.PaymentStatus;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderReturnFlowTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private ProductVariantRepository productVariantRepository;

    @Mock
    private EmbeddingSyncService embeddingSyncService;

    @Mock
    private OrderDetailRepository orderDetailRepository;

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private OrderStatusHistoryRepository orderStatusHistoryRepository;

    @InjectMocks
    private OrderServiceImpl orderService;

    @Test
    void orderStatusTransitions_returnWorkflowIsValid() {
        assertTrue(OrderStatus.COMPLETED.canTransitionTo(OrderStatus.RETURN_REQUESTED));
        assertTrue(OrderStatus.RETURN_REQUESTED.canTransitionTo(OrderStatus.RETURN_APPROVED));
        assertTrue(OrderStatus.RETURN_REQUESTED.canTransitionTo(OrderStatus.COMPLETED));
        assertTrue(OrderStatus.RETURN_APPROVED.canTransitionTo(OrderStatus.RETURN_SHIPPING));
        assertTrue(OrderStatus.RETURN_SHIPPING.canTransitionTo(OrderStatus.RETURN_COMPLETED));

        assertFalse(OrderStatus.COMPLETED.canTransitionTo(OrderStatus.RETURN_COMPLETED));
        assertFalse(OrderStatus.RETURN_COMPLETED.canTransitionTo(OrderStatus.COMPLETED));
        assertFalse(OrderStatus.RETURN_COMPLETED.canTransitionTo(OrderStatus.CANCELLED));
        assertFalse(OrderStatus.PENDING.canTransitionTo(OrderStatus.RETURN_REQUESTED));
    }

    @Test
    void completeReturn_setsPaymentToRefunded_andRestoresStock() {
        Order order = Order.builder()
                .id(100L)
                .status(OrderStatus.RETURN_SHIPPING.name())
                .build();

        OrderDetail detail = OrderDetail.builder()
                .id(1L)
                .orderId(100L)
                .productVariantId(50L)
                .quantity(2)
                .build();

        ProductVariant variant = ProductVariant.builder()
                .id(50L)
                .productId(10L)
                .stockQuantity(5)
                .build();

        Payment payment = Payment.builder()
                .id(200L)
                .orderId(100L)
                .paymentMethod("VIETQR")
                .paymentStatus(PaymentStatus.PAID.name())
                .build();

        when(orderRepository.findById(100L)).thenReturn(Optional.of(order));
        when(orderDetailRepository.findByOrderId(100L)).thenReturn(List.of(detail));
        when(productVariantRepository.findById(50L)).thenReturn(Optional.of(variant));
        when(paymentRepository.findTopByOrderIdOrderByCreatedAtDesc(100L)).thenReturn(Optional.of(payment));

        orderService.updateStatus(100L, OrderStatus.RETURN_COMPLETED.name(), "Đã nhận hàng hoàn về kho");

        assertEquals(OrderStatus.RETURN_COMPLETED.name(), order.getStatus());
        assertEquals(7, variant.getStockQuantity()); // 5 + 2
        assertEquals(PaymentStatus.REFUNDED.name(), payment.getPaymentStatus());

        verify(orderRepository).save(order);
        verify(productVariantRepository).save(variant);
        verify(paymentRepository).save(payment);
        verify(orderStatusHistoryRepository).save(any());
        verify(embeddingSyncService).refreshProductPayload(10L);
    }

    @Test
    void paymentStatusEnum_hasNoNewStatusAdded() {
        assertEquals(5, PaymentStatus.values().length);
        assertNotNull(PaymentStatus.fromString("REFUNDED"));
    }
}
