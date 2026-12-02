package ecommerce.common.util;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

/**
 * Chuan hoa tham so phan trang: page >= 0, 1 <= size <= MAX_PAGE_SIZE.
 */
public final class PageUtil {

    public static final int DEFAULT_PAGE_SIZE = 10;
    public static final int MAX_PAGE_SIZE = 100;

    private PageUtil() {
    }

    public static PageRequest pageRequest(int page, int size, Sort sort) {
        int safePage = Math.max(page, 0);
        int safeSize = size <= 0 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        return PageRequest.of(safePage, safeSize, sort);
    }

    public static PageRequest pageRequest(int page, int size) {
        return pageRequest(page, size, Sort.unsorted());
    }
}
