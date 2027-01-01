/**
 * Pure rotation and attribution helpers for QuranEnc.com and HadeethEnc.com content.
 *
 * IMPORTANT (IslamHouse / QuranEnc / HadeethEnc terms):
 * - No QuranEnc or HadeethEnc text is stored in this repository.
 * - Only ayah coordinates (sura, aya) and HadeethEnc category IDs live here.
 * - All text is fetched at runtime from the public APIs and cached on the user's device.
 */
import type { ScriptureLang } from './scriptureData.ts';

export interface AyahRef {
  id: string;
  sura: number;
  aya: number;
  surahName: Record<ScriptureLang, string>;
}

/**
 * 15 curated Quran verses about prayer, khushu, patience, and remembrance of Allah.
 * At 5 prayers/day, a 15-verse pool with anti-repeat history prevents seeing the same
 * verse within 2-3 full days.
 */
export const CURATED_PRAYER_AYAHS: readonly AyahRef[] = [
  { id: 'qe-4-103', sura: 4, aya: 103, surahName: { en: "Surah An-Nisa'", id: "QS. An-Nisa'", ms: "Surah An-Nisa'", ar: 'سورة النساء' } },
  { id: 'qe-23-1', sura: 23, aya: 1, surahName: { en: "Surah Al-Mu'minun", id: "QS. Al-Mu'minun", ms: "Surah Al-Mu'minun", ar: 'سورة المؤمنون' } },
  { id: 'qe-23-2', sura: 23, aya: 2, surahName: { en: "Surah Al-Mu'minun", id: "QS. Al-Mu'minun", ms: "Surah Al-Mu'minun", ar: 'سورة المؤمنون' } },
  { id: 'qe-29-45', sura: 29, aya: 45, surahName: { en: "Surah Al-'Ankabut", id: "QS. Al-'Ankabut", ms: "Surah Al-'Ankabut", ar: 'سورة العنكبوت' } },
  { id: 'qe-20-14', sura: 20, aya: 14, surahName: { en: 'Surah Taha', id: 'QS. Taha', ms: 'Surah Taha', ar: 'سورة طه' } },
  { id: 'qe-2-45', sura: 2, aya: 45, surahName: { en: 'Surah Al-Baqarah', id: 'QS. Al-Baqarah', ms: 'Surah Al-Baqarah', ar: 'سورة البقرة' } },
  { id: 'qe-2-153', sura: 2, aya: 153, surahName: { en: 'Surah Al-Baqarah', id: 'QS. Al-Baqarah', ms: 'Surah Al-Baqarah', ar: 'سورة البقرة' } },
  { id: 'qe-2-238', sura: 2, aya: 238, surahName: { en: 'Surah Al-Baqarah', id: 'QS. Al-Baqarah', ms: 'Surah Al-Baqarah', ar: 'سورة البقرة' } },
  { id: 'qe-13-28', sura: 13, aya: 28, surahName: { en: "Surah Ar-Ra'd", id: "QS. Ar-Ra'd", ms: "Surah Ar-Ra'd", ar: 'سورة الرعد' } },
  { id: 'qe-11-114', sura: 11, aya: 114, surahName: { en: 'Surah Hud', id: 'QS. Hud', ms: 'Surah Hud', ar: 'سورة هود' } },
  { id: 'qe-17-78', sura: 17, aya: 78, surahName: { en: "Surah Al-Isra'", id: "QS. Al-Isra'", ms: "Surah Al-Isra'", ar: 'سورة الإسراء' } },
  { id: 'qe-50-39', sura: 50, aya: 39, surahName: { en: 'Surah Qaf', id: 'QS. Qaf', ms: 'Surah Qaf', ar: 'سورة ق' } },
  { id: 'qe-30-17', sura: 30, aya: 17, surahName: { en: 'Surah Ar-Rum', id: 'QS. Ar-Rum', ms: 'Surah Ar-Rum', ar: 'سورة الروم' } },
  { id: 'qe-14-40', sura: 14, aya: 40, surahName: { en: 'Surah Ibrahim', id: 'QS. Ibrahim', ms: 'Surah Ibrahim', ar: 'سورة إبراهيم' } },
  { id: 'qe-94-5', sura: 94, aya: 5, surahName: { en: 'Surah Ash-Sharh', id: 'QS. Al-Insyirah', ms: 'Surah Ash-Sharh', ar: 'سورة الشرح' } },
];

export const JUMUAH_AYAH: AyahRef = {
  id: 'qe-62-9',
  sura: 62,
  aya: 9,
  surahName: { en: "Surah Al-Jumu'ah", id: "QS. Al-Jumu'ah", ms: "Surah Al-Jumu'ah", ar: 'سورة الجمعة' },
};

/** HadeethEnc category 268: Supplications & Remembrances (Doa dan Zikir). */
export const HADEETHENC_DHIKR_CATEGORY_ID = '268';

export const QURANENC_URL = 'https://quranenc.com';
export const HADEETHENC_URL = 'https://hadeethenc.com';

/**
 * Picks a random item from `pool` that is NOT in `recentIds`.
 * If all items in `pool` have been seen recently, avoids the most recently shown items
 * (up to `pool.length - 1`) so users never see back-to-back repeats and rotate through
 * the full pool across 2-3+ days.
 */
export function pickNextUnseen<T extends { id: string }>(
  pool: readonly T[],
  recentIds: readonly string[],
  rand: () => number = Math.random,
): T | null {
  if (!pool.length) return null;
  if (pool.length === 1) return pool[0];

  const recentSet = new Set(recentIds);
  let candidates = pool.filter((item) => !recentSet.has(item.id));

  if (candidates.length === 0) {
    // Pool exhausted: exclude only the most recent (pool.length - 1) unique items
    const tail = new Set(recentIds.slice(-(pool.length - 1)));
    candidates = pool.filter((item) => !tail.has(item.id));
  }
  if (candidates.length === 0) {
    candidates = [...pool];
  }

  const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rand() * candidates.length)));
  return candidates[idx];
}

/** Appends `id` to the recent-history ring buffer, keeping up to `maxHistory` unique entries. */
export function recordSeen(recentIds: readonly string[], id: string, maxHistory = 14): string[] {
  const filtered = recentIds.filter((x) => x !== id);
  filtered.push(id);
  return filtered.length > maxHistory ? filtered.slice(filtered.length - maxHistory) : filtered;
}

/**
 * Required QuranEnc attribution where the translation appears:
 * "Terjemahan makna Al-Qur'an: <name>, versi <version>. Sumber: QuranEnc.com"
 */
export function formatQuranEncAttribution(name: string, version: string, lang: ScriptureLang): string {
  const cleanName = name.trim();
  const cleanVer = version.trim();
  if (lang === 'id' || lang === 'ms') {
    return `Terjemahan makna Al-Qur'an: ${cleanName}, versi ${cleanVer}. Sumber: QuranEnc.com`;
  }
  if (lang === 'ar') {
    return `ترجمة معاني القرآن: ${cleanName}، الإصدار ${cleanVer}. المصدر: QuranEnc.com`;
  }
  return `Qur'an meaning translation: ${cleanName}, v${cleanVer}. Source: QuranEnc.com`;
}

/**
 * Required HadeethEnc attribution where the hadith appears:
 * Original narrator/publisher attribution (if present) + "Sumber: HadeethEnc.com" / "Source: HadeethEnc.com".
 */
export function formatHadeethEncAttribution(attribution: string, lang: ScriptureLang): string {
  const clean = attribution.trim();
  if (lang === 'id' || lang === 'ms') {
    return clean ? `${clean}. Sumber: HadeethEnc.com` : 'Sumber: HadeethEnc.com';
  }
  if (lang === 'ar') {
    return clean ? `${clean}. المصدر: HadeethEnc.com` : 'المصدر: HadeethEnc.com';
  }
  return clean ? `${clean}. Source: HadeethEnc.com` : 'Source: HadeethEnc.com';
}
