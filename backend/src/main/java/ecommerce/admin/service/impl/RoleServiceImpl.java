package ecommerce.admin.service.impl;

import ecommerce.admin.dto.request.RoleRequest;
import ecommerce.admin.dto.response.RoleResponse;
import ecommerce.admin.entity.Role;
import ecommerce.admin.repository.RoleRepository;
import ecommerce.admin.repository.UserRepository;
import ecommerce.admin.service.RoleService;
import ecommerce.common.exception.ResourceNotFoundException;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class RoleServiceImpl implements RoleService {
    /** Vai trò hệ thống: không được đổi tên, khóa hoặc xóa. */
    private static final Set<String> SYSTEM_ROLES = Set.of("ADMIN", "USER");
    private static final Set<String> ALLOWED_STATUS = Set.of("ACTIVE", "INACTIVE");

    @Autowired
    private RoleRepository repository;

    @Autowired
    private UserRepository userRepository;

    @Override
    @Transactional(readOnly = true)
    public List<RoleResponse> getAll() {
        return repository.findAll().stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public RoleResponse getById(Long id) {
        return mapToResponse(findById(id));
    }

    @Override
    public RoleResponse create(RoleRequest request) {
        String name = request.getName().trim().toUpperCase();
        if (repository.existsByNameIgnoreCase(name)) {
            throw new IllegalArgumentException("Vai trò '" + name + "' đã tồn tại");
        }
        Role role = Role.builder()
                .name(name)
                .description(request.getDescription())
                .status(request.getStatus() != null ? request.getStatus() : "ACTIVE")
                .build();
        return mapToResponse(repository.save(role));
    }

    @Override
    public RoleResponse update(Long id, RoleRequest request) {
        Role role = findById(id);
        String name = request.getName().trim().toUpperCase();
        if (isSystemRole(role) && !role.getName().equalsIgnoreCase(name)) {
            throw new IllegalStateException("Không thể đổi tên vai trò hệ thống");
        }
        if (repository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new IllegalArgumentException("Vai trò '" + name + "' đã tồn tại");
        }
        role.setName(name);
        role.setDescription(request.getDescription());
        if (request.getStatus() != null) {
            applyStatus(role, request.getStatus());
        }
        return mapToResponse(repository.save(role));
    }

    @Override
    public void updateStatus(Long id, String status) {
        Role role = findById(id);
        applyStatus(role, status);
        repository.save(role);
    }

    @Override
    public void delete(Long id) {
        Role role = findById(id);
        if (isSystemRole(role)) {
            throw new IllegalStateException("Không thể xóa vai trò hệ thống");
        }
        if (userRepository.countByRoleId(id) > 0) {
            throw new IllegalStateException("Không thể xóa vai trò đang được gán cho người dùng");
        }
        repository.delete(role);
    }

    private void applyStatus(Role role, String status) {
        String s = status == null ? "" : status.trim().toUpperCase();
        if (!ALLOWED_STATUS.contains(s)) {
            throw new IllegalArgumentException("Trạng thái vai trò chỉ được là ACTIVE hoặc INACTIVE");
        }
        if (isSystemRole(role) && !"ACTIVE".equals(s)) {
            throw new IllegalStateException("Không thể khóa vai trò hệ thống");
        }
        role.setStatus(s);
    }

    private boolean isSystemRole(Role role) {
        return role.getName() != null && SYSTEM_ROLES.contains(role.getName().toUpperCase());
    }

    private Role findById(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vai trò với id " + id));
    }

    private RoleResponse mapToResponse(Role role) {
        RoleResponse response = new RoleResponse();
        BeanUtils.copyProperties(role, response);
        response.setUserCount(userRepository.countByRoleId(role.getId()));
        return response;
    }
}