package ecommerce.admin.service.impl;

import ecommerce.admin.dto.request.UserCreateRequest;
import ecommerce.admin.dto.request.UserRequest;
import ecommerce.admin.entity.Role;
import ecommerce.admin.repository.RoleRepository;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.Set;
import ecommerce.admin.dto.response.UserAddressResponse;
import ecommerce.admin.dto.response.UserResponse;
import ecommerce.admin.entity.User;
import ecommerce.admin.repository.UserAddressRepository;
import ecommerce.admin.repository.UserRepository;
import ecommerce.admin.service.UserService;
import ecommerce.common.exception.ResourceNotFoundException;
import ecommerce.common.response.PageResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.beans.BeanUtils;

import java.util.List;
import java.util.stream.Collectors;

@Service
@Transactional
public class UserServiceImpl implements UserService {
    @Autowired
    private UserRepository repository;

    @Autowired
    private UserAddressRepository addressRepository;

    @Autowired
    private RoleRepository roleRepository;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Override
    public PageResponse<UserResponse> getList(String search, String status, Long roleId, int page, int size) {
        Pageable pageable = ecommerce.common.util.PageUtil.pageRequest(
                page, size, Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
        Specification<User> spec = Specification.where(null);
        if (search != null && !search.trim().isEmpty()) {
            String keyword = "%" + search.trim().toLowerCase() + "%";
            spec = spec.and((root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("fullName")), keyword),
                cb.like(cb.lower(root.get("email")), keyword),
                cb.and(cb.isNotNull(root.get("phone")), cb.like(cb.lower(root.get("phone")), keyword))
            ));
        }
        if (status != null && !status.trim().isEmpty() && !"ALL".equalsIgnoreCase(status.trim())) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        else {
            // Mặc định ẩn người dùng đã xóa
            spec = spec.and((root, query, cb) -> cb.notEqual(root.get("status"), "DELETED"));
        }
        if (roleId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("roleId"), roleId));
        }
        Page<User> pageResult = repository.findAll(spec, pageable);
        return PageResponse.of(pageResult.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public UserResponse getById(Long id) {
        return mapToResponse(findById(id));
    }

    @Override
    public UserResponse create(UserCreateRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        if (repository.existsByEmailIgnoreCase(email)) {
            throw new IllegalArgumentException("Email '" + email + "' đã được sử dụng");
        }
        requireActiveRole(request.getRoleId());

        User entity = User.builder()
                .email(email)
                .password(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName().trim())
                .phone(blankToNull(request.getPhone()))
                .roleId(request.getRoleId())
                .status(request.getStatus() != null ? request.getStatus() : "ACTIVE")
                .authProvider("LOCAL")
                .emailVerified(true)
                .build();
        return mapToResponse(repository.save(entity));
    }

    @Override
    public UserResponse update(Long id, UserRequest request) {
        User entity = findById(id);
        ensureNotDeleted(entity);

        String email = request.getEmail().trim().toLowerCase();
        if (repository.existsByEmailIgnoreCaseAndIdNot(email, id)) {
            throw new IllegalArgumentException("Email '" + email + "' đã được sử dụng");
        }

        if (request.getRoleId() != null && !request.getRoleId().equals(entity.getRoleId())) {
            requireActiveRole(request.getRoleId());
            ensureNotLastAdmin(entity);
            entity.setRoleId(request.getRoleId());
        }
        if (request.getStatus() != null && !request.getStatus().equalsIgnoreCase(entity.getStatus())) {
            validateStatus(request.getStatus());
            if (!"ACTIVE".equalsIgnoreCase(request.getStatus())) {
                ensureNotLastAdmin(entity);
            }
            entity.setStatus(request.getStatus().toUpperCase());
        }

        entity.setEmail(email);
        entity.setFullName(request.getFullName().trim());
        entity.setPhone(blankToNull(request.getPhone()));
        return mapToResponse(repository.save(entity));
    }

    @Override
    public void updateStatus(Long id, String status) {
        User entity = findById(id);
        ensureNotDeleted(entity);
        validateStatus(status);
        if (!"ACTIVE".equalsIgnoreCase(status)) {
            ensureNotLastAdmin(entity);
        }
        entity.setStatus(status.toUpperCase());
        repository.save(entity);
    }

    @Override
    public void updateRole(Long id, Long roleId) {
        User entity = findById(id);
        ensureNotDeleted(entity);
        requireActiveRole(roleId);
        if (!roleId.equals(entity.getRoleId())) {
            ensureNotLastAdmin(entity);
        }
        entity.setRoleId(roleId);
        repository.save(entity);
    }

    @Override
    public void resetPassword(Long id, String newPassword) {
        User entity = findById(id);
        ensureNotDeleted(entity);
        entity.setPassword(passwordEncoder.encode(newPassword));
        repository.save(entity);
    }

    @Override
    public void delete(Long id) {
        User entity = findById(id);
        if ("DELETED".equalsIgnoreCase(entity.getStatus())) {
            return;
        }
        ensureNotLastAdmin(entity);
        entity.setStatus("DELETED");
        entity.setDeletedAt(LocalDateTime.now());
        repository.save(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserAddressResponse> getAddresses(Long userId) {
        findById(userId);
        return addressRepository.findByUserId(userId).stream().map(addr -> {
            UserAddressResponse res = new UserAddressResponse();
            BeanUtils.copyProperties(addr, res);
            return res;
        }).collect(Collectors.toList());
    }

    // ---------------------------------------------------------------- helpers

    private static final Set<String> ALLOWED_STATUS = Set.of("ACTIVE", "INACTIVE");

    private void validateStatus(String status) {
        if (status == null || !ALLOWED_STATUS.contains(status.trim().toUpperCase())) {
            throw new IllegalArgumentException("Trạng thái người dùng chỉ được là ACTIVE hoặc INACTIVE");
        }
    }

    private void ensureNotDeleted(User user) {
        if ("DELETED".equalsIgnoreCase(user.getStatus())) {
            throw new IllegalStateException("Người dùng đã bị xóa, không thể thao tác");
        }
    }

    private Role requireActiveRole(Long roleId) {
        Role role = roleRepository.findById(roleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vai trò với id " + roleId));
        if (!"ACTIVE".equalsIgnoreCase(role.getStatus())) {
            throw new IllegalStateException("Vai trò '" + role.getName() + "' đang bị khóa");
        }
        return role;
    }

    /** Không cho khóa / xóa / hạ quyền ADMIN đang hoạt động cuối cùng. */
    private void ensureNotLastAdmin(User user) {
        roleRepository.findByNameIgnoreCase("ADMIN").ifPresent(adminRole -> {
            boolean isActiveAdmin = adminRole.getId().equals(user.getRoleId())
                    && "ACTIVE".equalsIgnoreCase(user.getStatus());
            if (isActiveAdmin && repository.countByRoleIdAndStatus(adminRole.getId(), "ACTIVE") <= 1) {
                throw new IllegalStateException("Không thể thao tác trên quản trị viên cuối cùng của hệ thống");
            }
        });
    }

    private String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private User findById(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id " + id));
    }

    private UserResponse mapToResponse(User entity) {
        UserResponse response = new UserResponse();
        BeanUtils.copyProperties(entity, response);
        if (entity.getRoleId() != null) {
            roleRepository.findById(entity.getRoleId()).ifPresent(r -> response.setRoleName(r.getName()));
        }
        return response;
    }
}