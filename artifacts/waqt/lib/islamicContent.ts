/**
 * Runtime API client + on-device AsyncStorage cache for QuranEnc.com and HadeethEnc.com.
 *
 * Complies with IslamHouse / QuranEnc / HadeethEnc terms:
 * - Zero QuranEnc/HadeethEnc text is committed to the repository.
 * - Text is fetched verbatim from the public keyless APIs and cached locally on the device.
 * - Attribution (translation name + version + "Sumber: QuranEnc.com", or "Sumber: HadeethEnc.com")
 *   is attached directly to every rendered Scripture object.
 */
import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SCRIPTURE, type Scripture, type ScriptureLang } from './scriptureData';
import {
  CURATED_PRAYER_AYAHS,
  HADEETHENC_DHIKR_CATEGORY_ID,
  HADEETHENC_URL,
  JUMUAH_AYAH,
  QURANENC_URL,
  formatHadeethEncAttribution,
  formatQuranEncAttribution,
  pickNextUnseen,
  recordSeen,
  type AyahRef,
} from './islamicRotation';

const CACHE_KEY = 'waqt_islamic_content_cache_v1';
const HISTORY_KEY = 'waqt_islamic_rotation_history_v1';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // Refresh weekly so users receive corrected versions

interface CachedQuranEntry {
  id: string;
  sura: number;
  aya: number;
  arabic: string;
  translation: string;
  translationName: string;
  translationVersion: string;
  fetchedAt: number;
}

interface CachedHadithEntry {
  id: string;
  arabic: string;
  text: string;
  attribution: string;
  grade: string;
  fetchedAt: number;
}

interface LangCache {
  quranVersion?: string;
  quranTitle?: string;
  quranUpdatedAt?: number;
  ayahs: Record<string, CachedQuranEntry>;
  hadithIds?: string[];
  hadithListUpdatedAt?: number;
  hadiths: Record<string, CachedHadithEntry>;
}

type FullCache = Partial<Record<ScriptureLang, LangCache>>;

interface RotationHistory {
  verses: string[];
  hadiths: string[];
}

const QURANENC_KEY_BY_LANG: Partial<Record<ScriptureLang, { key: string; fallbackTitle: string; fallbackVersion: string }>> = {
  id: { key: 'indonesian_affairs', fallbackTitle: 'Kementerian Agama', fallbackVersion: '1.0.1' },
  en: { key: 'english_rwwad', fallbackTitle: 'Rowwad Translation Center', fallbackVersion: '1.0.22' },
};

async function readCache(): Promise<FullCache> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as FullCache) : {};
  } catch {
    return {};
  }
}

async function writeCache(cache: FullCache): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

async function readHistory(): Promise<RotationHistory> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    if (!raw) return { verses: [], hadiths: [] };
    const parsed = JSON.parse(raw) as Partial<RotationHistory>;
    return {
      verses: Array.isArray(parsed.verses) ? parsed.verses : [],
      hadiths: Array.isArray(parsed.hadiths) ? parsed.hadiths : [],
    };
  } catch {
    return { verses: [], hadiths: [] };
  }
}

async function writeHistory(h: RotationHistory): Promise<void> {
  try {
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch {
    // Ignore
  }
}

function getLangCache(cache: FullCache, lang: ScriptureLang): LangCache {
  const existing = cache[lang];
  if (existing) return existing;
  const fresh: LangCache = { ayahs: {}, hadiths: {} };
  cache[lang] = fresh;
  return fresh;
}

async function fetchJson<T>(url: string, timeoutMs = 6000): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureQuranMeta(lc: LangCache, lang: ScriptureLang): Promise<{ key: string; title: string; version: string } | null> {
  const cfg = QURANENC_KEY_BY_LANG[lang];
  if (!cfg) return null;
  const now = Date.now();
  if (lc.quranVersion && lc.quranTitle && lc.quranUpdatedAt && now - lc.quranUpdatedAt < CACHE_TTL_MS) {
    return { key: cfg.key, title: lc.quranTitle, version: lc.quranVersion };
  }
  const data = await fetchJson<{ translations?: { key: string; title: string; version: string }[] }>(
    `https://quranenc.com/api/v1/translations/list/${lang}`,
  );
  const found = data?.translations?.find((t) => t.key === cfg.key);
  const title = lang === 'id' && cfg.key === 'indonesian_affairs'
    ? 'Kementerian Agama'
    : (found?.title || cfg.fallbackTitle);
  const version = found?.version || cfg.fallbackVersion;
  lc.quranTitle = title;
  lc.quranVersion = version;
  lc.quranUpdatedAt = now;
  return { key: cfg.key, title, version };
}

async function fetchQuranEncAyah(ref: AyahRef, lang: ScriptureLang, cache: FullCache): Promise<CachedQuranEntry | null> {
  const lc = getLangCache(cache, lang);
  const existing = lc.ayahs[ref.id];
  const now = Date.now();
  if (existing && now - existing.fetchedAt < CACHE_TTL_MS) {
    return existing;
  }
  const meta = await ensureQuranMeta(lc, lang);
  if (!meta) return existing ?? null;

  const data = await fetchJson<{ result?: { arabic_text?: string; translation?: string } }>(
    `https://quranenc.com/api/v1/translation/aya/${meta.key}/${ref.sura}/${ref.aya}`,
  );
  const arabic = data?.result?.arabic_text?.trim();
  const translation = data?.result?.translation?.trim();
  if (!arabic || !translation) return existing ?? null;

  const entry: CachedQuranEntry = {
    id: ref.id,
    sura: ref.sura,
    aya: ref.aya,
    arabic,
    translation,
    translationName: meta.title,
    translationVersion: meta.version,
    fetchedAt: now,
  };
  lc.ayahs[ref.id] = entry;
  await writeCache(cache);
  return entry;
}

function cachedQuranToScripture(entry: CachedQuranEntry, ref: AyahRef, lang: ScriptureLang): Scripture {
  const refStr = `${entry.sura}:${entry.aya}`;
  const credit = formatQuranEncAttribution(entry.translationName, entry.translationVersion, lang);
  const source: Record<ScriptureLang, string> = {
    en: `${ref.surahName.en} ${refStr}`,
    id: `${ref.surahName.id} ${refStr}`,
    ms: `${ref.surahName.ms} ${refStr}`,
    ar: `${ref.surahName.ar} ${refStr}`,
  };
  return {
    id: entry.id,
    ref: refStr,
    ar: entry.arabic,
    arabic: entry.arabic,
    tr: {
      en: lang === 'en' ? entry.translation : '',
      id: lang === 'id' ? entry.translation : '',
      ms: lang === 'ms' ? entry.translation : '',
    },
    meaning: {
      en: lang === 'en' ? entry.translation : '',
      id: lang === 'id' ? entry.translation : '',
      ms: lang === 'ms' ? entry.translation : '',
      ar: '',
    },
    source,
    edition: { en: credit, id: credit, ms: credit, ar: credit },
    credit,
    creditUrl: QURANENC_URL,
  };
}

async function ensureHadithList(lc: LangCache, lang: ScriptureLang): Promise<string[]> {
  const now = Date.now();
  if (lc.hadithIds && lc.hadithIds.length > 0 && lc.hadithListUpdatedAt && now - lc.hadithListUpdatedAt < CACHE_TTL_MS) {
    return lc.hadithIds;
  }
  const data = await fetchJson<{ data?: { id: string }[] }>(
    `https://hadeethenc.com/api/v1/hadeeths/list/?language=${lang}&category_id=${HADEETHENC_DHIKR_CATEGORY_ID}&page=1&per_page=25`,
  );
  const ids = (data?.data ?? []).map((x) => String(x.id)).filter(Boolean);
  if (ids.length > 0) {
    lc.hadithIds = ids;
    lc.hadithListUpdatedAt = now;
  }
  return lc.hadithIds ?? [];
}

async function fetchHadeethEncOne(id: string, lang: ScriptureLang, cache: FullCache): Promise<CachedHadithEntry | null> {
  const lc = getLangCache(cache, lang);
  const existing = lc.hadiths[id];
  const now = Date.now();
  if (existing && now - existing.fetchedAt < CACHE_TTL_MS) {
    return existing;
  }

  const [localized, arabicRes] = await Promise.all([
    fetchJson<{ id?: string; hadeeth?: string; attribution?: string; grade?: string }>(
      `https://hadeethenc.com/api/v1/hadeeths/one/?language=${lang}&id=${id}`,
    ),
    lang === 'ar'
      ? Promise.resolve(null)
      : fetchJson<{ hadeeth?: string }>(`https://hadeethenc.com/api/v1/hadeeths/one/?language=ar&id=${id}`),
  ]);

  const text = localized?.hadeeth?.trim();
  if (!text) return existing ?? null;
  const arabic = (lang === 'ar' ? text : arabicRes?.hadeeth?.trim()) || '';
  const entry: CachedHadithEntry = {
    id,
    arabic,
    text,
    attribution: localized?.attribution?.trim() || '',
    grade: localized?.grade?.trim() || '',
    fetchedAt: now,
  };
  lc.hadiths[id] = entry;
  await writeCache(cache);
  return entry;
}

function cachedHadithToScripture(entry: CachedHadithEntry, lang: ScriptureLang): Scripture {
  const credit = formatHadeethEncAttribution(entry.attribution, lang);
  const label = entry.attribution || (lang === 'ar' ? 'حديث نبوي' : lang === 'en' ? 'Hadith' : 'Hadis');
  const source: Record<ScriptureLang, string> = {
    en: label,
    id: label,
    ms: label,
    ar: label,
  };
  return {
    id: `he-${entry.id}`,
    ref: entry.id,
    ar: entry.arabic,
    arabic: entry.arabic,
    tr: {
      en: lang === 'en' ? entry.text : '',
      id: lang === 'id' ? entry.text : '',
      ms: lang === 'ms' ? entry.text : '',
    },
    meaning: {
      en: lang === 'en' ? entry.text : '',
      id: lang === 'id' ? entry.text : '',
      ms: lang === 'ms' ? entry.text : '',
      ar: '',
    },
    source,
    edition: { en: credit, id: credit, ms: credit, ar: credit },
    credit,
    creditUrl: HADEETHENC_URL,
  };
}

/**
 * Selects the next unseen Quran verse for a prayer takeover or focus session.
 * Uses QuranEnc API (cached on-device) for supported languages (`id`, `en`) so users
 * rotate through 15 authentic prayer/khushu verses without repeating within 2-3 days.
 * Falls back cleanly to `fallback` if offline or before first fetch.
 */
export function useRotatingVerse(
  lang: ScriptureLang,
  fallback: Scripture,
  options?: { jumuah?: boolean },
): Scripture {
  const [verse, setVerse] = useState<Scripture>(fallback);
  const pickedRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const isJumuah = Boolean(options?.jumuah);

    async function load() {
      // Only fetch QuranEnc for languages with a QuranEnc translation configured (`id`, `en`).
      if (!QURANENC_KEY_BY_LANG[lang]) {
        if (active) setVerse(fallback);
        return;
      }

      const [cache, history] = await Promise.all([readCache(), readHistory()]);
      const ref = isJumuah
        ? JUMUAH_AYAH
        : (pickNextUnseen(CURATED_PRAYER_AYAHS, history.verses) ?? CURATED_PRAYER_AYAHS[0]);

      // Record immediately in history once per mount so consecutive sessions never repeat.
      if (!isJumuah && pickedRef.current !== ref.id) {
        pickedRef.current = ref.id;
        await writeHistory({ ...history, verses: recordSeen(history.verses, ref.id, 14) });
      }

      // Show cached version instantly if available
      const lc = getLangCache(cache, lang);
      if (lc.ayahs[ref.id] && active) {
        setVerse(cachedQuranToScripture(lc.ayahs[ref.id], ref, lang));
      }

      // Fetch/refresh from QuranEnc API in the background
      const fresh = await fetchQuranEncAyah(ref, lang, cache);
      if (fresh && active) {
        setVerse(cachedQuranToScripture(fresh, ref, lang));
      }

      // Prefetch 1 more unseen ayah quietly so the next prayer is instant even offline
      if (!isJumuah) {
        const nextRef = pickNextUnseen(CURATED_PRAYER_AYAHS, [...history.verses, ref.id]);
        if (nextRef && !lc.ayahs[nextRef.id]) {
          void fetchQuranEncAyah(nextRef, lang, cache);
        }
      }
    }

    void load();
    return () => { active = false; };
  }, [lang, options?.jumuah, fallback]);

  return verse;
}

/**
 * Selects the next unseen Hadith from HadeethEnc.com (Category 268: Doa & Zikir, 25+ hadiths),
 * cached locally on-device with anti-repeat history so users don't see repeats within 2-4+ days.
 */
export function useRotatingHadith(lang: ScriptureLang, fallback: Scripture): Scripture {
  const [hadith, setHadith] = useState<Scripture>(fallback);
  const pickedRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const [cache, history] = await Promise.all([readCache(), readHistory()]);
      const lc = getLangCache(cache, lang);

      // 1. If we already have cached hadiths, pick an unseen one immediately for instant UI
      const cachedPool = Object.values(lc.hadiths);
      if (cachedPool.length > 0) {
        const chosen = pickNextUnseen(cachedPool, history.hadiths);
        if (chosen && active) {
          setHadith(cachedHadithToScripture(chosen, lang));
          if (pickedRef.current !== chosen.id) {
            pickedRef.current = chosen.id;
            await writeHistory({ ...history, hadiths: recordSeen(history.hadiths, chosen.id, 14) });
          }
          // Warm one more unseen hadith from the list in the background
          const ids = await ensureHadithList(lc, lang);
          await writeCache(cache);
          const uncachedId = ids.find((id) => !lc.hadiths[id]);
          if (uncachedId) {
            void fetchHadeethEncOne(uncachedId, lang, cache);
          }
          return;
        }
      }

      // 2. Cold start (empty cache): fetch list from HadeethEnc, pick an unseen ID, fetch & cache it
      const ids = await ensureHadithList(lc, lang);
      await writeCache(cache);
      if (ids.length === 0) return;

      const idPool = ids.map((id) => ({ id }));
      const picked = pickNextUnseen(idPool, history.hadiths);
      if (!picked) return;

      const entry = await fetchHadeethEncOne(picked.id, lang, cache);
      if (entry && active) {
        setHadith(cachedHadithToScripture(entry, lang));
        if (pickedRef.current !== entry.id) {
          pickedRef.current = entry.id;
          await writeHistory({ ...history, hadiths: recordSeen(history.hadiths, entry.id, 14) });
        }
      }

      // Prefetch 1 more hadith quietly for the next session
      const next = pickNextUnseen(idPool, [...history.hadiths, picked.id]);
      if (next && !lc.hadiths[next.id]) {
        void fetchHadeethEncOne(next.id, lang, cache);
      }
    }

    void load();
    return () => { active = false; };
  }, [lang, fallback]);

  return hadith;
}

export { SCRIPTURE };
