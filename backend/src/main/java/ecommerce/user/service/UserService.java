package ecommerce.user.service;

import ecommerce.auth.dto.OtpResponse;
import ecommerce.auth.service.EmailService;
import ecommerce.common.exception.BadRequestException;
import ecommerce.common.exception.ResourceNotFoundException;
import ecommerce.user.dto.ChangePasswordRequest;
import ecommerce.user.dto.UpdateProfileRequest;
import ecommerce.user.dto.UserProfileResponse;
import ecommerce.user.entity.User;
import ecommerce.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class UserService {

    private static final int CHANGE_PASSWORD_OTP_TTL_SECONDS = 300;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private record OtpEntry(String code, Instant expiresAt) {}

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final Map<String, OtpEntry> changePasswordOtps = new ConcurrentHashMap<>();

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this(userRepository, passwordEncoder, null);
    }

    @Autowired
    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder, EmailService emailService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.emailService = emailService;
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getProfile(String email) {
        User user = getUserByEmail(email);
        return UserProfileResponse.fromEntity(user);
    }

    @Transactional
    public UserProfileResponse updateProfile(String email, UpdateProfileRequest request) {
        User user = getUserByEmail(email);

        String newPhone = (request.getPhone() != null && !request.getPhone().isBlank())
                ? request.getPhone().trim()
                : null;

        if (newPhone != null && !newPhone.equals(user.getPhone())) {
            if (userRepository.existsByPhoneAndIdNot(newPhone, user.getId())) {
                throw new BadRequestException("Số điện thoại đã được sử dụng bởi tài khoản khác!");
            }
        }

        user.setFullName(request.getFullName().trim());
        user.setPhone(newPhone);
        if (request.getAvatarUrl() != null) {
            user.setAvatarUrl(request.getAvatarUrl().trim().isEmpty() ? null : request.getAvatarUrl().trim());
        }

        User updatedUser = userRepository.save(user);
        return UserProfileResponse.fromEntity(updatedUser);
    }

    @Transactional(readOnly = true)
    public OtpResponse sendChangePasswordOtp(String email) {
        User user = getUserByEmail(email);

        if (user.getPassword() == null) {
            throw new BadRequestException("Tài khoản này được đăng nhập qua mạng xã hội, không sử dụng mật khẩu thường!");
        }

        String otp = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
        String key = user.getEmail().toLowerCase();
        changePasswordOtps.put(key, new OtpEntry(otp, Instant.now().plusSeconds(CHANGE_PASSWORD_OTP_TTL_SECONDS)));

        boolean mailSent = false;
        if (emailService != null) {
            mailSent = emailService.sendOtpEmail(
                    user.getEmail(),
                    user.getFullName(),
                    otp,
                    "Xác nhận đổi mật khẩu"
            );
        }

        return new OtpResponse(
                user.getEmail(),
                CHANGE_PASSWORD_OTP_TTL_SECONDS,
                mailSent,
                mailSent ? null : otp
        );
    }

    @Transactional
    public void changePassword(String email, ChangePasswordRequest request) {
        User user = getUserByEmail(email);

        if (!request.getNewPassword().equals(request.getConfirmPassword())) {
            throw new BadRequestException("Mật khẩu xác nhận không khớp!");
        }

        if (user.getPassword() == null) {
            throw new BadRequestException("Tài khoản này được đăng nhập qua mạng xã hội, không sử dụng mật khẩu thường!");
        }

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
            throw new BadRequestException("Mật khẩu hiện tại không chính xác!");
        }

        if (passwordEncoder.matches(request.getNewPassword(), user.getPassword())) {
            throw new BadRequestException("Mật khẩu mới không được trùng với mật khẩu cũ!");
        }

        String key = user.getEmail().toLowerCase();
        String submittedOtp = request.getOtp() != null ? request.getOtp().trim() : "";
        if (submittedOtp.isEmpty()) {
            throw new BadRequestException("Vui lòng nhập mã xác minh OTP đã gửi tới email!");
        }

        OtpEntry entry = changePasswordOtps.get(key);
        if (entry == null) {
            throw new BadRequestException("Chưa có mã xác minh hoặc mã đã được sử dụng. Vui lòng nhấn gửi mã mới!");
        }

        if (Instant.now().isAfter(entry.expiresAt())) {
            changePasswordOtps.remove(key);
            throw new BadRequestException("Mã xác minh đã hết hạn. Vui lòng gửi lại mã mới!");
        }

        if (!entry.code().equals(submittedOtp)) {
            throw new BadRequestException("Mã xác minh OTP không chính xác!");
        }

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
        changePasswordOtps.remove(key);
    }

    public User getUserByEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new BadRequestException("Thông tin xác thực không hợp lệ!");
        }
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thông tin người dùng!"));
    }
}
