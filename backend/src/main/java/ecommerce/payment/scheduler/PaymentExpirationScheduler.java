package ecommerce.payment.scheduler;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import ecommerce.payment.service.PaymentExpirationService;

@Component
public class PaymentExpirationScheduler {

    private static final Logger log =
            LoggerFactory.getLogger(
                    PaymentExpirationScheduler.class);

    private final PaymentExpirationService expirationService;

    public PaymentExpirationScheduler(
            PaymentExpirationService expirationService) {

        this.expirationService = expirationService;
    }

    // =====================================================
    // TỰ ĐỘNG KIỂM TRA PAYMENT VIETQR HẾT HẠN
    // =====================================================

    @Scheduled(
        fixedDelayString =
            "${payment.vietqr.expiration-check-ms:10000}",
        initialDelayString =
            "${payment.vietqr.expiration-initial-delay-ms:10000}"
    )
    public void checkExpiredPayments() {

        try {

            List<Long> expiredPaymentIds =
                    expirationService.findExpiredPaymentIds();

            if (expiredPaymentIds.isEmpty()) {
                return;
            }

            log.info(
                    "[VIETQR] Phát hiện {} payment hết hạn",
                    expiredPaymentIds.size());

            for (Long paymentId : expiredPaymentIds) {

                try {

                    boolean cancelled =
                            expirationService
                                    .cancelExpiredPayment(
                                            paymentId);

                    if (cancelled) {

                        log.info(
                            "[VIETQR] Đã tự động hủy đơn hàng "
                            + "của payment ID: {}",
                            paymentId);
                    }

                } catch (Exception e) {

                    log.error(
                        "[VIETQR] Lỗi khi xử lý payment ID: {}",
                        paymentId,
                        e);
                }
            }

        } catch (Exception e) {

            log.error(
                "[VIETQR] Lỗi khi kiểm tra payment hết hạn",
                e);
        }
    }
}