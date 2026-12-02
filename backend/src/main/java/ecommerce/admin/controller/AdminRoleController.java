package ecommerce.admin.controller;

import ecommerce.admin.dto.request.RoleRequest;
import ecommerce.admin.dto.request.StatusRequest;
import ecommerce.admin.dto.response.RoleResponse;
import ecommerce.admin.service.RoleService;
import ecommerce.common.response.ApiResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/roles")
public class AdminRoleController {
    @Autowired
    private RoleService service;

    @GetMapping
    public ApiResponse<List<RoleResponse>> getAll() {
        return ApiResponse.success("Lấy danh sách vai trò thành công", service.getAll());
    }

    @GetMapping("/{id}")
    public ApiResponse<RoleResponse> getById(@PathVariable Long id) {
        return ApiResponse.success("Lấy thông tin vai trò thành công", service.getById(id));
    }

    @PostMapping
    public ApiResponse<RoleResponse> create(@Valid @RequestBody RoleRequest request) {
        return ApiResponse.success("Tạo vai trò thành công", service.create(request));
    }

    @PutMapping("/{id}")
    public ApiResponse<RoleResponse> update(@PathVariable Long id, @Valid @RequestBody RoleRequest request) {
        return ApiResponse.success("Cập nhật vai trò thành công", service.update(id, request));
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<Void> updateStatus(@PathVariable Long id, @Valid @RequestBody StatusRequest request) {
        service.updateStatus(id, request.getStatus());
        return ApiResponse.success("Cập nhật trạng thái vai trò thành công", null);
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ApiResponse.success("Xóa vai trò thành công", null);
    }
}