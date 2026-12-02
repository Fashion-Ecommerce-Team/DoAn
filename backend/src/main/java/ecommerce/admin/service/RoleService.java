package ecommerce.admin.service;

import ecommerce.admin.dto.request.RoleRequest;
import ecommerce.admin.dto.response.RoleResponse;
import java.util.List;

public interface RoleService {
    List<RoleResponse> getAll();

    RoleResponse getById(Long id);

    RoleResponse create(RoleRequest request);

    RoleResponse update(Long id, RoleRequest request);

    void updateStatus(Long id, String status);

    void delete(Long id);
}