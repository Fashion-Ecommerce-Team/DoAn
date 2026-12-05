package ecommerce.auth.service;

import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Value("${spring.mail.password:}")
    private String mailPassword;

    @Value("${app.contact.receiver-email:}")
    private String contactReceiverEmail;

    private boolean isSmtpConfigured() {
        return mailSender != null
                && mailUsername != null && !mailUsername.isBlank()
                && !mailUsername.contains("your_email")
                && mailPassword != null && !mailPassword.isBlank()
                && !mailPassword.contains("your_email_password");
    }

    private String escapeHtml(String input) {
        if (input == null) {
            return "";
        }
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;")
                .replace("\r\n", "<br/>")
                .replace("\n", "<br/>");
    }

    public boolean sendOtpEmail(String toEmail, String fullName, String otpCode, String purposeTitle) {
        log.info("============================================================");
        log.info(" [SEEME OTP] Email: {} | Mục đích: {} | Mã OTP: {}", toEmail, purposeTitle, otpCode);
        log.info("============================================================");

        if (!isSmtpConfigured()) {
            log.warn("Chưa cấu hình tài khoản SMTP (MAIL_USERNAME / MAIL_PASSWORD). Hệ thống sử dụng chế độ OTP Console/Dev.");
            return false;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setFrom(mailUsername, "SEEME® Streetwear");
            helper.setTo(toEmail);
            helper.setSubject("[SEEME®] " + purposeTitle + " - Mã xác thực: " + otpCode);

            String displayName = (fullName != null && !fullName.isBlank()) ? fullName : toEmail;
            String html = """
                <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e5e5; padding: 32px; background-color: #ffffff; color: #171717;">
                  <div style="text-align: center; border-bottom: 1px solid #f0f0f0; padding-bottom: 18px; margin-bottom: 24px;">
                    <h1 style="margin: 0; font-size: 24px; font-weight: 900; letter-spacing: 1px;">SEEME®</h1>
                    <p style="margin: 4px 0 0; font-size: 11px; color: #737373; letter-spacing: 2px;">madeinvietnam</p>
                  </div>
                  <h2 style="font-size: 16px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">%s</h2>
                  <p style="font-size: 14px; line-height: 1.6; color: #404040;">Xin chào <strong>%s</strong>,</p>
                  <p style="font-size: 14px; line-height: 1.6; color: #404040;">
                    Mã xác thực OTP của bạn tại hệ thống <strong>SEEME®</strong> là:
                  </p>
                  <div style="margin: 24px 0; padding: 18px; background-color: #f5f5f5; border: 1px dashed #171717; text-align: center;">
                    <span style="font-size: 28px; font-weight: 900; letter-spacing: 8px; color: #000000;">%s</span>
                  </div>
                  <p style="font-size: 12px; color: #737373; line-height: 1.5;">
                    * Mã xác thực này có hiệu lực trong vòng <strong>05 phút</strong>. Vui lòng không chia sẻ mã này cho bất kỳ ai.
                  </p>
                  <div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #f0f0f0; font-size: 11px; color: #a3a3a3; text-align: center;">
                    © SEEME® Streetwear Vietnam. All rights reserved.
                  </div>
                </div>
                """.formatted(purposeTitle, displayName, otpCode);

            helper.setText(html, true);
            mailSender.send(message);
            return true;
        } catch (Exception ex) {
            log.warn("Không thể gửi email qua SMTP ({}). Sử dụng fallback OTP.", ex.getMessage());
            return false;
        }
    }

    public boolean sendContactNotificationToShop(String customerName, String customerEmail, String content) {
        log.info(" [SEEME CONTACT] Tin nhắn mới từ {} <{}>", customerName, customerEmail);
        if (!isSmtpConfigured()) {
            log.warn("Chưa cấu hình SMTP, bỏ qua gửi email thông báo liên hệ mới tới shop.");
            return false;
        }

        String targetEmail = (contactReceiverEmail != null && !contactReceiverEmail.isBlank())
                ? contactReceiverEmail.trim()
                : mailUsername.trim();

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setFrom(mailUsername, "SEEME® Website Contact");
            helper.setTo(targetEmail);
            helper.setReplyTo(customerEmail, customerName);
            helper.setSubject("[SEEME® Liên hệ mới] Tin nhắn từ " + customerName);

            String html = """
                <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; padding: 28px; background-color: #ffffff; color: #0f172a;">
                  <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 20px;">
                    <h1 style="margin: 0; font-size: 20px; font-weight: 900; letter-spacing: 0.5px;">SEEME® — Tin nhắn liên hệ mới</h1>
                    <p style="margin: 4px 0 0; font-size: 12px; color: #64748b;">Khách hàng vừa gửi liên hệ từ trang /contact</p>
                  </div>
                  <p style="font-size: 13px; margin: 0 0 8px;"><strong>Họ và tên:</strong> %s</p>
                  <p style="font-size: 13px; margin: 0 0 16px;"><strong>Email khách hàng:</strong> %s</p>
                  <div style="padding: 16px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; line-height: 1.6; color: #1e293b;">
                    %s
                  </div>
                  <p style="margin-top: 20px; font-size: 12px; color: #64748b;">
                    Bạn có thể đăng nhập trang Quản trị (mục <strong>Liên hệ khách hàng</strong>) để xem và gửi phản hồi trực tiếp cho khách hàng.
                  </p>
                </div>
                """.formatted(escapeHtml(customerName), escapeHtml(customerEmail), escapeHtml(content));

            helper.setText(html, true);
            mailSender.send(message);
            return true;
        } catch (Exception ex) {
            log.warn("Không thể gửi email thông báo liên hệ tới shop ({}).", ex.getMessage());
            return false;
        }
    }

    public boolean sendContactReplyToCustomer(String customerEmail, String customerName, String originalMessage, String replyMessage) {
        log.info(" [SEEME CONTACT REPLY] Gửi phản hồi tới {} <{}>", customerName, customerEmail);
        if (!isSmtpConfigured()) {
            log.warn("Chưa cấu hình SMTP, bỏ qua gửi email phản hồi liên hệ tới khách hàng.");
            return false;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setFrom(mailUsername, "SEEME® Chăm sóc khách hàng");
            helper.setTo(customerEmail);
            helper.setSubject("[SEEME®] Phản hồi tin nhắn liên hệ của bạn");

            String html = """
                <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e5e5e5; padding: 32px; background-color: #ffffff; color: #171717;">
                  <div style="text-align: center; border-bottom: 1px solid #f0f0f0; padding-bottom: 18px; margin-bottom: 24px;">
                    <h1 style="margin: 0; font-size: 24px; font-weight: 900; letter-spacing: 1px;">SEEME®</h1>
                    <p style="margin: 4px 0 0; font-size: 11px; color: #737373; letter-spacing: 2px;">CHĂM SÓC KHÁCH HÀNG</p>
                  </div>
                  <p style="font-size: 14px; line-height: 1.6; color: #262626;">Xin chào <strong>%s</strong>,</p>
                  <p style="font-size: 14px; line-height: 1.6; color: #404040;">
                    Cảm ơn bạn đã liên hệ với <strong>SEEME®</strong>. Dưới đây là phản hồi từ đội ngũ chăm sóc khách hàng của chúng tôi:
                  </p>
                  <div style="margin: 20px 0; padding: 18px; background-color: #f0f9ff; border-left: 4px solid #0099FF; border-radius: 6px; font-size: 14px; line-height: 1.6; color: #0f172a;">
                    %s
                  </div>
                  <div style="margin-top: 20px; padding: 14px 16px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                    <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b;">Tin nhắn trước đó của bạn:</p>
                    <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #475569;">%s</p>
                  </div>
                  <p style="margin-top: 24px; font-size: 12px; color: #737373; line-height: 1.5;">
                    Nếu cần hỗ trợ thêm, bạn có thể trả lời trực tiếp email này hoặc gọi hotline <strong>1900 633 459</strong>.
                  </p>
                  <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #f0f0f0; font-size: 11px; color: #a3a3a3; text-align: center;">
                    © SEEME® Streetwear Vietnam. All rights reserved.
                  </div>
                </div>
                """.formatted(escapeHtml(customerName), escapeHtml(replyMessage), escapeHtml(originalMessage));

            helper.setText(html, true);
            mailSender.send(message);
            return true;
        } catch (Exception ex) {
            log.warn("Không thể gửi email phản hồi tới khách hàng ({}).", ex.getMessage());
            return false;
        }
    }
}
