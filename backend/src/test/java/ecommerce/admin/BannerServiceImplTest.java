package ecommerce.admin;

import ecommerce.admin.dto.request.BannerRequest;
import ecommerce.admin.dto.response.BannerResponse;
import ecommerce.admin.entity.Banner;
import ecommerce.admin.repository.BannerRepository;
import ecommerce.admin.service.CloudinaryService;
import ecommerce.admin.service.impl.BannerServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BannerServiceImplTest {

    @Mock
    private BannerRepository bannerRepository;

    @Mock
    private CloudinaryService cloudinaryService;

    @InjectMocks
    private BannerServiceImpl bannerService;

    private List<Banner> existingBanners;

    @BeforeEach
    void setUp() {
        existingBanners = new ArrayList<>();
        existingBanners.add(Banner.builder()
                .id(1L).title("Banner Cũ 1").imageUrl("https://img/1.jpg")
                .position("HERO").displayOrder(1).status("ACTIVE")
                .createdAt(LocalDateTime.now().minusDays(3)).build());
        existingBanners.add(Banner.builder()
                .id(2L).title("Banner Cũ 2").imageUrl("https://img/2.jpg")
                .position("HERO").displayOrder(2).status("ACTIVE")
                .createdAt(LocalDateTime.now().minusDays(2)).build());
        existingBanners.add(Banner.builder()
                .id(3L).title("Banner Cũ 3").imageUrl("https://img/3.jpg")
                .position("HERO").displayOrder(3).status("ACTIVE")
                .createdAt(LocalDateTime.now().minusDays(1)).build());
    }

    @Test
    void createBanner_defaultsToOrder1_andPushesExistingDownLikeStairs() {
        when(bannerRepository.findAll(any(Specification.class))).thenReturn(existingBanners);
        when(bannerRepository.save(any(Banner.class))).thenAnswer(inv -> {
            Banner b = inv.getArgument(0);
            b.setId(4L);
            return b;
        });

        BannerRequest req = new BannerRequest();
        req.setTitle("Banner Mới");
        req.setImageUrl("https://img/new.jpg");
        req.setPosition("HERO");
        req.setDisplayOrder(null); // Không truyền -> mặc định 1

        BannerResponse created = bannerService.create(req);

        assertEquals(1, created.getDisplayOrder());
        assertEquals(2, existingBanners.get(0).getDisplayOrder());
        assertEquals(3, existingBanners.get(1).getDisplayOrder());
        assertEquals(4, existingBanners.get(2).getDisplayOrder());
        verify(bannerRepository).saveAll(any());
    }

    @Test
    void createBanner_explicitOrder2_shiftsOrder2AndAboveDown() {
        when(bannerRepository.findAll(any(Specification.class))).thenReturn(existingBanners);
        when(bannerRepository.save(any(Banner.class))).thenAnswer(inv -> {
            Banner b = inv.getArgument(0);
            b.setId(5L);
            return b;
        });

        BannerRequest req = new BannerRequest();
        req.setTitle("Banner Chèn Giữa");
        req.setImageUrl("https://img/mid.jpg");
        req.setPosition("HERO");
        req.setDisplayOrder(2);

        BannerResponse created = bannerService.create(req);

        assertEquals(2, created.getDisplayOrder());
        assertEquals(1, existingBanners.get(0).getDisplayOrder()); // giữ nguyên
        assertEquals(3, existingBanners.get(1).getDisplayOrder()); // 2 -> 3
        assertEquals(4, existingBanners.get(2).getDisplayOrder()); // 3 -> 4
    }

    @Test
    void deleteBanner_resequencesRemainingBannersContinuously() {
        Banner toDelete = existingBanners.get(1); // order 2
        List<Banner> remaining = new ArrayList<>(List.of(existingBanners.get(0), existingBanners.get(2)));

        when(bannerRepository.findById(2L)).thenReturn(Optional.of(toDelete));
        when(bannerRepository.findAll(any(Specification.class))).thenReturn(remaining);

        bannerService.delete(2L);

        assertEquals(1, remaining.get(0).getDisplayOrder());
        assertEquals(2, remaining.get(1).getDisplayOrder());
        verify(bannerRepository).delete(toDelete);
        verify(bannerRepository).saveAll(remaining);
    }
}
