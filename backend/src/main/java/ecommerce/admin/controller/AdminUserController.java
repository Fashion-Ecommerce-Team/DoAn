package ecommerce.admin.controller;

import jakarta.validation.Valid;
import ecommerce.admin.dto.request.StatusRequest;
import ecommerce.admin.dto.request.UserRoleRequest;

import ecommerce.admin.dto.request.UserRequest;
import ecommerce.admin.dto.response.UserAddressResponse;
import ecommerce.admin.dto.response.UserResponse;
import ecommerce.admin.service.UserService;
import ecommerce.common.response.ApiResponse;
import ecommerce.common.response.PageResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/users")
public class AdminUserController {

    @Autowired
    private UserService service;

    @GetMapping
    public ApiResponse<PageResponse<UserResponse>> getList(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long roleId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success("Lấy danh sách người dùng thành công", service.getList(search, status, roleId, page, size));
    }

    @GetMapping("/{id}")
    public ApiResponse<UserResponse> getById(@PathVariable Long id) {
        return ApiResponse.success("Lấy thông tin chi tiết người dùng thành công", service.getById(id));
    }

    @PostMapping
    public ApiResponse<UserResponse> create(@Valid @RequestBody ecommerce.admin.dto.request.UserCreateRequest request) {
        return ApiResponse.success("Tạo người dùng thành công", service.create(request));
    }

    @PutMapping("/{id}")
    public ApiResponse<UserResponse> update(@PathVariable Long id, @Valid @RequestBody UserRequest request) {
        return ApiResponse.success("Cập nhật người dùng thành công", service.update(id, request));
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<Void> updateStatus(@PathVariable Long id, @Valid @RequestBody StatusRequest payload) {
        service.updateStatus(id, payload.getStatus());
        return ApiResponse.success("Cập nhật trạng thái người dùng thành công", null);
    }

    @PatchMapping("/{id}/role")
    public ApiResponse<Void> updateRole(@PathVariable Long id, @Valid @RequestBody UserRoleRequest payload) {
        service.updateRole(id, payload.getRoleId());
        return ApiResponse.success("Cập nhật vai trò thành công", null);
    }

    @PatchMapping("/{id}/password")
    public ApiResponse<Void> resetPassword(@PathVariable Long id, @Valid @RequestBody ecommerce.admin.dto.request.UserPasswordRequest request) {
        service.resetPassword(id, request.getNewPassword());
        return ApiResponse.success("Đặt lại mật khẩu thành công", null);
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ApiResponse.success("Xóa người dùng thành công", null);
    }

    @GetMapping("/{id}/addresses")
    public ApiResponse<List<UserAddressResponse>> getAddresses(@PathVariable Long id) {
        return ApiResponse.success("Lấy danh sách địa chỉ thành công", service.getAddresses(id));
    }
}
