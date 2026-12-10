export interface LocationOption {
  code: string;
  name: string;
}

interface OpenApiProvince {
  code: number;
  name: string;
  districts?: OpenApiDistrict[];
}

interface OpenApiDistrict {
  code: number;
  name: string;
  wards?: OpenApiWard[];
}

interface OpenApiWard {
  code: number;
  name: string;
}

interface EsgooItem {
  id: string;
  name: string;
  full_name?: string;
}

interface EsgooResponse {
  error: number;
  data?: EsgooItem[];
}

let provincesCache: LocationOption[] | null = null;
const districtsCache = new Map<string, LocationOption[]>();
const wardsCache = new Map<string, LocationOption[]>();

function normalizeLocationName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/^(thanh pho|tp\.?|tinh|quan|q\.?|huyen|h\.?|thi xa|tx\.?|phuong|p\.?|xa|thi tran|tt\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findLocationByName(
  options: LocationOption[],
  rawName: string
): LocationOption | undefined {
  const trimmed = rawName.trim();
  if (!trimmed) return undefined;

  const exact = options.find((opt) => opt.name.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;

  const normalizedTarget = normalizeLocationName(trimmed);
  if (!normalizedTarget) return undefined;

  return options.find((opt) => normalizeLocationName(opt.name) === normalizedTarget);
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const vietnamLocationApi = {
  getProvinces: async (): Promise<LocationOption[]> => {
    if (provincesCache && provincesCache.length > 0) {
      return provincesCache;
    }

    try {
      const data = await fetchJsonWithTimeout<OpenApiProvince[]>(
        'https://provinces.open-api.vn/api/p/'
      );
      const list = data.map((p) => ({
        code: `oa:${p.code}`,
        name: p.name,
      }));
      provincesCache = list;
      return list;
    } catch {
      const fallback = await fetchJsonWithTimeout<EsgooResponse>(
        'https://esgoo.net/api-tinhthanh/1/0.htm'
      );
      const list = (fallback.data || []).map((p) => ({
        code: `eg:${p.id}`,
        name: p.full_name || p.name,
      }));
      provincesCache = list;
      return list;
    }
  },

  getDistricts: async (provinceCode: string): Promise<LocationOption[]> => {
    if (!provinceCode) return [];
    const cached = districtsCache.get(provinceCode);
    if (cached) return cached;

    if (provinceCode.startsWith('eg:')) {
      const rawId = provinceCode.slice(3);
      const res = await fetchJsonWithTimeout<EsgooResponse>(
        `https://esgoo.net/api-tinhthanh/2/${encodeURIComponent(rawId)}.htm`
      );
      const list = (res.data || []).map((d) => ({
        code: `eg:${d.id}`,
        name: d.full_name || d.name,
      }));
      districtsCache.set(provinceCode, list);
      return list;
    }

    const rawCode = provinceCode.startsWith('oa:') ? provinceCode.slice(3) : provinceCode;
    const data = await fetchJsonWithTimeout<OpenApiProvince>(
      `https://provinces.open-api.vn/api/p/${encodeURIComponent(rawCode)}?depth=2`
    );
    const list = (data.districts || []).map((d) => ({
      code: `oa:${d.code}`,
      name: d.name,
    }));
    districtsCache.set(provinceCode, list);
    return list;
  },

  getWards: async (districtCode: string): Promise<LocationOption[]> => {
    if (!districtCode) return [];
    const cached = wardsCache.get(districtCode);
    if (cached) return cached;

    if (districtCode.startsWith('eg:')) {
      const rawId = districtCode.slice(3);
      const res = await fetchJsonWithTimeout<EsgooResponse>(
        `https://esgoo.net/api-tinhthanh/3/${encodeURIComponent(rawId)}.htm`
      );
      const list = (res.data || []).map((w) => ({
        code: `eg:${w.id}`,
        name: w.full_name || w.name,
      }));
      wardsCache.set(districtCode, list);
      return list;
    }

    const rawCode = districtCode.startsWith('oa:') ? districtCode.slice(3) : districtCode;
    const data = await fetchJsonWithTimeout<OpenApiDistrict>(
      `https://provinces.open-api.vn/api/d/${encodeURIComponent(rawCode)}?depth=2`
    );
    const list = (data.wards || []).map((w) => ({
      code: `oa:${w.code}`,
      name: w.name,
    }));
    wardsCache.set(districtCode, list);
    return list;
  },
};
