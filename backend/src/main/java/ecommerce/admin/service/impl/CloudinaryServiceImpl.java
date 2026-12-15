package ecommerce.admin.service.impl;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import ecommerce.admin.service.CloudinaryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.util.Map;
import java.util.List;
import java.util.ArrayList;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class CloudinaryServiceImpl implements CloudinaryService {
    private final Cloudinary cloudinary;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NORMAL)
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    @Override
    public Map<String, Object> uploadImage(MultipartFile file) {
        try {
            return cloudinary.uploader().upload(file.getBytes(), ObjectUtils.emptyMap());
        } catch (IOException e) {
            throw new RuntimeException("Ảnh tải lên thất bại");
        }
    }

    @Override
    public List<Map<String, Object>> uploadMultipleImages(List<MultipartFile> files) {
        List<Map<String, Object>> uploadedImages = new ArrayList<>();
        for (MultipartFile file : files) {
            try {
                Map<String, Object> uploadResult = cloudinary.uploader().upload(file.getBytes(), ObjectUtils.emptyMap());
                uploadedImages.add(uploadResult);
            } catch (IOException e) {
                throw new RuntimeException("Ảnh tải lên thất bại");
            }
        }
        return uploadedImages;
    }

    @Override
    public Map<String, Object> deleteImage(String publicId) {
        try {
            return cloudinary.uploader().destroy(publicId, ObjectUtils.emptyMap());
        } catch (IOException e) {
            throw new RuntimeException("Xóa ảnh thất bại");
        }
    }

    @Override
    public Map<String, Object> uploadFile(MultipartFile file, String folderName) {
        try {
            String folder = (folderName != null && !folderName.isBlank()) ? folderName : "policy_documents";
            String originalName = file.getOriginalFilename();
            String extension = "";
            String baseName = "document";
            if (originalName != null && !originalName.isBlank()) {
                int dotIdx = originalName.lastIndexOf('.');
                if (dotIdx > 0 && dotIdx < originalName.length() - 1) {
                    baseName = originalName.substring(0, dotIdx);
                    extension = originalName.substring(dotIdx).toLowerCase();
                } else {
                    baseName = originalName;
                }
            }
            String sanitizedBase = Normalizer.normalize(baseName, Normalizer.Form.NFD)
                    .replaceAll("\\p{M}", "")
                    .toLowerCase()
                    .replace("đ", "d")
                    .replaceAll("[^a-z0-9]+", "-")
                    .replaceAll("^-|-$", "");
            if (sanitizedBase.isBlank()) {
                sanitizedBase = "document";
            }
            String uniquePublicId = sanitizedBase + "_" + UUID.randomUUID().toString().substring(0, 8) + extension;

            Map<String, Object> params = ObjectUtils.asMap(
                "folder", folder,
                "public_id", uniquePublicId,
                "resource_type", "raw",
                "access_mode", "public",
                "overwrite", false
            );
            return cloudinary.uploader().upload(file.getBytes(), params);
        } catch (IOException e) {
            throw new RuntimeException("Tải file tài liệu lên Cloudinary thất bại: " + e.getMessage());
        }
    }

    @Override
    public Map<String, Object> deleteFile(String publicId) {
        try {
            return cloudinary.uploader().destroy(publicId, ObjectUtils.asMap("resource_type", "raw"));
        } catch (IOException e) {
            throw new RuntimeException("Xóa file tài liệu trên Cloudinary thất bại: " + e.getMessage());
        }
    }

    @Override
    public String extractRawPublicIdFromUrl(String url) {
        if (url == null || url.isBlank()) return null;
        try {
            int queryIndex = url.indexOf('?');
            String cleanUrl = queryIndex != -1 ? url.substring(0, queryIndex) : url;
            int uploadIndex = cleanUrl.indexOf("/upload/");
            if (uploadIndex == -1) return null;

            String path = cleanUrl.substring(uploadIndex + 8);
            if (path.matches("^v\\d+/.*")) {
                path = path.replaceFirst("^v\\d+/", "");
            }
            return URLDecoder.decode(path, StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public byte[] downloadFile(String fileUrl) {
        if (fileUrl == null || fileUrl.isBlank()) {
            throw new IllegalArgumentException("URL file không hợp lệ");
        }

        // 1. Thử tải trực tiếp từ URL gốc
        byte[] directBytes = tryHttpGet(fileUrl);
        if (directBytes != null) {
            return directBytes;
        }

        // 2. Fallback: Dùng signed privateDownload URL của Cloudinary (khắc phục lỗi 401/403 với file raw/PDF/DOCX trên Cloudinary)
        boolean isImage = fileUrl.contains("/image/upload/");
        String resourceType = isImage ? "image" : "raw";
        String rawPublicId = extractRawPublicIdFromUrl(fileUrl);

        if (rawPublicId != null && !rawPublicId.isBlank()) {
            try {
                String publicId = rawPublicId;
                String format = "";
                if (isImage) {
                    int dotIdx = rawPublicId.lastIndexOf('.');
                    if (dotIdx > 0 && dotIdx < rawPublicId.length() - 1) {
                        publicId = rawPublicId.substring(0, dotIdx);
                        format = rawPublicId.substring(dotIdx + 1);
                    }
                }

                String signedUrl = cloudinary.privateDownload(
                        publicId,
                        format,
                        ObjectUtils.asMap(
                                "resource_type", resourceType,
                                "type", "upload",
                                "attachment", true
                        )
                );
                byte[] signedBytes = tryHttpGet(signedUrl);
                if (signedBytes != null) {
                    return signedBytes;
                }

                // Thử thêm trường hợp file raw cũ có format tách riêng
                if (!isImage && rawPublicId.contains(".")) {
                    int dotIdx = rawPublicId.lastIndexOf('.');
                    String altPublicId = rawPublicId.substring(0, dotIdx);
                    String altFormat = rawPublicId.substring(dotIdx + 1);
                    String altSignedUrl = cloudinary.privateDownload(
                            altPublicId,
                            altFormat,
                            ObjectUtils.asMap(
                                    "resource_type", "raw",
                                    "type", "upload",
                                    "attachment", true
                            )
                    );
                    byte[] altBytes = tryHttpGet(altSignedUrl);
                    if (altBytes != null) {
                        return altBytes;
                    }
                }
            } catch (Exception e) {
                log.warn("Tạo signed download URL cho Cloudinary thất bại ({}): {}", fileUrl, e.getMessage());
            }
        }

        throw new RuntimeException("Không thể tải file đính kèm từ Cloudinary");
    }

    private byte[] tryHttpGet(String targetUrl) {
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(targetUrl))
                    .timeout(Duration.ofSeconds(25))
                    .GET()
                    .build();
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() >= 200 && response.statusCode() < 300 && response.body() != null) {
                return response.body();
            }
            log.warn("Tải file từ {} trả về HTTP {}", targetUrl, response.statusCode());
        } catch (Exception e) {
            log.warn("Lỗi kết nối khi tải file từ {}: {}", targetUrl, e.getMessage());
        }
        return null;
    }

    @Override
    public String extractPublicIdFromUrl(String url) {
        if (url == null || url.isEmpty()) return null;
        try {
            int uploadIndex = url.indexOf("/upload/");
            if (uploadIndex == -1) return null;
            
            String path = url.substring(uploadIndex + 8);
            if (path.matches("^v\\d+/.*")) {
                path = path.replaceFirst("^v\\d+/", "");
            }
            
            int lastDotIndex = path.lastIndexOf(".");
            if (lastDotIndex != -1) {
                path = path.substring(0, lastDotIndex);
            }
            return path;
        } catch (Exception e) {
            return null;
        }
    }
}
