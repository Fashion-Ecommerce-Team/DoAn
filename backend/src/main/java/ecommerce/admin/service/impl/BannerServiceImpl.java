package ecommerce.admin.service.impl;

import ecommerce.admin.dto.request.BannerRequest;
import ecommerce.admin.dto.response.BannerResponse;
import ecommerce.admin.entity.Banner;
import ecommerce.admin.repository.BannerRepository;
import ecommerce.admin.service.BannerService;
import ecommerce.admin.service.CloudinaryService;
import ecommerce.common.constant.BannerPosition;
import ecommerce.common.constant.EntityStatus;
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
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class BannerServiceImpl implements BannerService {
    @Autowired
    private BannerRepository repository;

    @Autowired
    private CloudinaryService cloudinaryService;

    @Override
    public PageResponse<BannerResponse> getList(String search, String status, String position, int page, int size) {
        Pageable pageable = ecommerce.common.util.PageUtil.pageRequest(
                page, size, Sort.by(Sort.Order.asc("displayOrder"), Sort.Order.desc("createdAt")));
        Specification<Banner> spec = Specification.where(null);
        if (search != null && !search.trim().isEmpty()) {
            String keyword = "%" + search.trim().toLowerCase() + "%";
            spec = spec.and((root, query, cb) -> cb.like(cb.lower(root.get("title")), keyword));
        }
        if (status != null && !status.trim().isEmpty()) {
            String normalizedStatus = status.trim().toUpperCase();
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), normalizedStatus));
        }
        if (position != null && !position.trim().isEmpty()) {
            String normalizedPosition = position.trim().toUpperCase();
            spec = spec.and((root, query, cb) -> cb.equal(root.get("position"), normalizedPosition));
        }
        Page<Banner> pageResult = repository.findAll(spec, pageable);
        return PageResponse.of(pageResult.map(this::mapToResponse));
    }

    @Override
    public List<BannerResponse> getActiveByPosition(String position) {
        Specification<Banner> spec = (root, query, cb) -> cb.equal(root.get("status"), EntityStatus.ACTIVE.name());
        if (position != null && !position.trim().isEmpty()) {
            String normalizedPosition = position.trim().toUpperCase();
            spec = spec.and((root, query, cb) -> cb.equal(root.get("position"), normalizedPosition));
        }
        return repository.findAll(spec, Sort.by("displayOrder").ascending().and(Sort.by("createdAt").descending()))
                .stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    @Override
    public BannerResponse getById(Long id) {
        return mapToResponse(findById(id));
    }

    @Override
    @Transactional
    public BannerResponse create(BannerRequest request) {
        Banner entity = new Banner();
        BeanUtils.copyProperties(request, entity, "displayOrder");
        applyDefaultsAndValidate(entity);
        validateDisplayOrder(request.getDisplayOrder());

        // Mặc định banner mới luôn đứng thứ tự 1, đẩy các banner cũ xuống dưới theo bậc thang (2, 3, ...)
        int order = request.getDisplayOrder() != null ? request.getDisplayOrder() : 1;
        shiftForInsert(entity.getPosition(), order, null);
        entity.setDisplayOrder(order);
        return mapToResponse(repository.save(entity));
    }

    @Override
    @Transactional
    public BannerResponse update(Long id, BannerRequest request) {
        Banner entity = findById(id);
        String oldPosition = entity.getPosition();
        Integer oldOrder = entity.getDisplayOrder();

        BeanUtils.copyProperties(request, entity, "id", "createdAt", "updatedAt", "displayOrder");
        applyDefaultsAndValidate(entity);
        validateDisplayOrder(request.getDisplayOrder());

        boolean samePosition = entity.getPosition().equals(oldPosition);
        int order;
        if (request.getDisplayOrder() != null) {
            order = request.getDisplayOrder();
        } else {
            // Không nhập thứ tự: giữ nguyên nếu cùng vị trí, ngược lại mặc định 1 ở vị trí mới
            order = (samePosition && oldOrder != null) ? oldOrder : 1;
        }

        if (samePosition && oldOrder != null) {
            if (order != oldOrder) {
                // Trùng thứ tự với banner khác: đổi chỗ 2 banner
                Banner other = findByPositionAndOrder(entity.getPosition(), order, entity.getId());
                if (other != null) {
                    other.setDisplayOrder(oldOrder);
                    repository.save(other);
                }
            }
        } else {
            // Đổi sang vị trí khác (hoặc dữ liệu cũ chưa có thứ tự): chèn vào vị trí đích
            shiftForInsert(entity.getPosition(), order, entity.getId());
        }
        entity.setDisplayOrder(order);
        Banner saved = repository.save(entity);
        if (!samePosition && oldPosition != null) {
            resequencePosition(oldPosition);
        }
        return mapToResponse(saved);
    }

    @Override
    public void updateStatus(Long id, String status) {
        String normalized = status != null ? status.trim().toUpperCase() : "";
        if (!EntityStatus.ACTIVE.name().equals(normalized)
                && !EntityStatus.INACTIVE.name().equals(normalized)) {
            throw new IllegalArgumentException("Trạng thái banner không hợp lệ: " + status);
        }
        Banner entity = findById(id);
        entity.setStatus(normalized);
        repository.save(entity);
    }

    @Override
    @Transactional
    public void delete(Long id) {
        Banner entity = findById(id);
        String position = entity.getPosition();
        if (entity.getCloudinaryPublicId() != null && !entity.getCloudinaryPublicId().isEmpty()) {
            cloudinaryService.deleteImage(entity.getCloudinaryPublicId());
        }
        repository.delete(entity);
        repository.flush();
        if (position != null) {
            resequencePosition(position);
        }
    }

    /** Gán giá trị mặc định và kiểm tra position/status hợp lệ. */
    private void applyDefaultsAndValidate(Banner entity) {
        if (entity.getPosition() == null || entity.getPosition().trim().isEmpty()) {
            entity.setPosition(BannerPosition.HERO.name());
        } else {
            BannerPosition position = BannerPosition.fromString(entity.getPosition());
            if (position == null) {
                throw new IllegalArgumentException("Vị trí banner không hợp lệ: " + entity.getPosition()
                        + ". Chỉ chấp nhận: HERO, SIDEBAR, FOOTER");
            }
            entity.setPosition(position.name());
        }
        if (entity.getStatus() == null || entity.getStatus().trim().isEmpty()) {
            entity.setStatus(EntityStatus.ACTIVE.name());
        } else if (EntityStatus.ACTIVE.name().equalsIgnoreCase(entity.getStatus())
                || EntityStatus.INACTIVE.name().equalsIgnoreCase(entity.getStatus())) {
            entity.setStatus(entity.getStatus().toUpperCase());
        } else {
            throw new IllegalArgumentException("Trạng thái banner không hợp lệ: " + entity.getStatus());
        }
    }

    private void validateDisplayOrder(Integer displayOrder) {
        if (displayOrder != null && displayOrder < 1) {
            throw new IllegalArgumentException("Thứ tự hiển thị phải là số nguyên lớn hơn hoặc bằng 1");
        }
    }

    private Banner findByPositionAndOrder(String position, int order, Long excludeId) {
        Specification<Banner> spec = (root, query, cb) -> cb.and(
                cb.equal(root.get("position"), position),
                cb.equal(root.get("displayOrder"), order),
                cb.notEqual(root.get("id"), excludeId));
        return repository.findAll(spec).stream().findFirst().orElse(null);
    }

    private List<Banner> findOrderedByPosition(String position, Long excludeId) {
        Specification<Banner> spec = (root, query, cb) -> {
            if (excludeId != null) {
                return cb.and(
                        cb.equal(root.get("position"), position),
                        cb.notEqual(root.get("id"), excludeId));
            }
            return cb.equal(root.get("position"), position);
        };
        List<Banner> list = new java.util.ArrayList<>(repository.findAll(spec));
        list.sort(java.util.Comparator
                .comparing(Banner::getDisplayOrder, java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder()))
                .thenComparing(Banner::getCreatedAt, java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder()))
                .thenComparing(Banner::getId, java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder())));
        return list;
    }

    /**
     * Khi chèn banner mới vào {@code insertOrder}:
     * - Nếu {@code insertOrder == 1}: đẩy toàn bộ banner hiện có xuống lần lượt 2, 3, 4, ...
     * - Nếu {@code insertOrder > 1}: khi trùng thứ tự, đẩy các banner có thứ tự >= insertOrder xuống theo bậc thang.
     */
    private void shiftForInsert(String position, int insertOrder, Long excludeId) {
        List<Banner> existing = findOrderedByPosition(position, excludeId);
        if (existing.isEmpty()) {
            return;
        }
        if (insertOrder == 1) {
            int next = 2;
            for (Banner b : existing) {
                b.setDisplayOrder(next++);
            }
            repository.saveAll(existing);
            return;
        }
        boolean hasConflict = existing.stream()
                .anyMatch(b -> b.getDisplayOrder() != null && b.getDisplayOrder().equals(insertOrder));
        if (!hasConflict) {
            return;
        }
        List<Banner> toShift = existing.stream()
                .filter(b -> b.getDisplayOrder() == null || b.getDisplayOrder() >= insertOrder)
                .collect(Collectors.toList());
        int next = insertOrder + 1;
        for (Banner b : toShift) {
            b.setDisplayOrder(next++);
        }
        repository.saveAll(toShift);
    }

    /** Chuẩn hóa lại thứ tự hiển thị liên tục 1, 2, 3, ... trong một vị trí. */
    private void resequencePosition(String position) {
        List<Banner> remaining = findOrderedByPosition(position, null);
        if (remaining.isEmpty()) {
            return;
        }
        int order = 1;
        for (Banner b : remaining) {
            b.setDisplayOrder(order++);
        }
        repository.saveAll(remaining);
    }

    private Banner findById(Long id) {
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Banner not found"));
    }

    private BannerResponse mapToResponse(Banner entity) {
        BannerResponse response = new BannerResponse();
        BeanUtils.copyProperties(entity, response);
        return response;
    }
}
