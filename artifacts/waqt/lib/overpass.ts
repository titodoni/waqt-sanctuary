export interface Mosque {
  id: string;
  name: string | null;
  lat: number;
  lng: number;
  distance: number;
  walkMin: number;
  kind: PlaceKind;
  tags: Record<string, string>;
}

export type PlaceKind = 'masjid' | 'musholla';

const NAME_KEYS = ['name', 'alt_name', 'name:id', 'name:ms'] as const;
const PLACE_NAME_RE = 'masjid|mesjid|musholla|mushola|musala|musalla|mushalla|surau|langgar|mosque|prayer room|مسجد|مصلى';
const MUSHOLLA_RE = /musholla|mushola|musala|musalla|mushalla|surau|langgar|prayer[ _]room|مصلى|مصلّى/i;

/** Musholla/surau/prayer room by tags or name; everything else is a masjid. Pure. */
export function classifyPlaceKind(tags: Record<string, string> | null | undefined): PlaceKind {
  const t = tags ?? {};
  if (t.amenity === 'prayer_room' || t.room === 'prayer' || t.building === 'musalla' || t.building === 'prayer_room') return 'musholla';
  for (const k of NAME_KEYS) {
    const v = t[k];
    if (v && MUSHOLLA_RE.test(v)) return 'musholla';
  }
  return 'masjid';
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
  const around = `nwr(around:${radius},${lat},${lng})`;
  // Name matches only count on elements that carry an amenity or building tag. That keeps streets,
  // routes and boundaries out and limits the cost of the regex scan in dense cities.
  const nameLines = NAME_KEYS.flatMap((k) => [
    `  ${around}["${k}"~"${PLACE_NAME_RE}",i]["amenity"];`,
    `  ${around}["${k}"~"${PLACE_NAME_RE}",i]["building"];`,
  ]).join('\n');
  return `[out:json][timeout:15];
(
  ${around}["amenity"="place_of_worship"]["religion"="muslim"];
  ${around}["amenity"="prayer_room"];
  ${around}["building"="mosque"];
  ${around}["building"~"^(musalla|prayer_room)$"];
  ${around}["room"="prayer"];
${nameLines}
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
    const tags = el.tags ?? {};
    list.push({ id, name: tags.name ?? null, lat: plat, lng: plng, distance, walkMin, kind: classifyPlaceKind(tags), tags });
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
