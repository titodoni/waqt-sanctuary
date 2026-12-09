export interface Mosque {
  id: string;
  name: string | null;
  lat: number;
  lng: number;
  distance: number;
  walkMin: number;
}

export const OVERPASS_ENDPOINTS = [
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
] as const;

export const OVERPASS_USER_AGENT = 'waqt/1.0 (dev.waqt.app)';

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const r = Math.PI / 180;
  const dφ = (b.lat - a.lat) * r;
  const dλ = (b.lng - a.lng) * r;
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dλ / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function buildOverpassQuery(lat: number, lng: number, radius: number): string {
  return `[out:json][timeout:15];
(
  nwr(around:${radius},${lat},${lng})["amenity"="place_of_worship"]["religion"="muslim"];
  nwr(around:${radius},${lat},${lng})["building"="mosque"];
  nwr(around:${radius},${lat},${lng})["amenity"="place_of_worship"]["name"~"masjid|musholla|mushola|musala|musalla|surau|langgar|mosque",i];
);
out center tags;`;
}

export function parseOverpassMosques(json: unknown, lat: number, lng: number): Mosque[] {
  if (!json || typeof json !== 'object') {
    throw new Error('Overpass returned invalid JSON');
  }
  const obj = json as { error?: unknown; remark?: unknown; elements?: unknown };
  if (obj.error) {
    throw new Error(`Overpass error: ${String(obj.error)}`);
  }
  if (obj.remark) {
    throw new Error(`Overpass remark: ${String(obj.remark)}`);
  }
  if (!Array.isArray(obj.elements)) {
    throw new Error('Overpass response missing elements array');
  }

  const seen = new Set<string>();
  const list: Mosque[] = [];
  for (const el of obj.elements as Array<{
    type?: string;
    id?: number | string;
    lat?: number;
    lon?: number;
    center?: { lat?: number; lon?: number };
    tags?: Record<string, string>;
  }>) {
    const id = `${el.type}/${el.id}`;
    if (seen.has(id)) continue;
    const plat = el.lat ?? el.center?.lat;
    const plng = el.lon ?? el.center?.lon;
    if (typeof plat !== 'number' || typeof plng !== 'number') continue;
    seen.add(id);
    const distance = haversine({ lat, lng }, { lat: plat, lng: plng });
    // ~80 m/min relaxed pace, x1.3 for street detours. Approximate only.
    const walkMin = Math.max(1, Math.ceil((distance * 1.3) / 80));
    list.push({ id, name: el.tags?.name ?? null, lat: plat, lng: plng, distance, walkMin });
  }
  return list.sort((a, b) => a.distance - b.distance);
}

export async function fetchMosques(lat: number, lng: number, radius: number): Promise<Mosque[]> {
  const q = buildOverpassQuery(lat, lng, radius);
  const body = 'data=' + encodeURIComponent(q);
  const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  const headers: Record<string, string> = {
    'Content-Type': 'application/x-www-form-urlencoded',
    Accept: 'application/json',
  };
  if (!isBrowser) {
    headers['User-Agent'] = OVERPASS_USER_AGENT;
  }

  let lastError: unknown = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body,
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
      const json: unknown = await res.json();
      return parseOverpassMosques(json, lat, lng);
    } catch (err) {
      lastError = err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All Overpass endpoints failed');
}
