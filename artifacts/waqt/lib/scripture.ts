import type { Lang, Scripture } from './i18n';

/** Lines to show under the Arabic text: only the translation for the app language; none for Arabic. */
export function scriptureLines(verse: Pick<Scripture, 'meaning'>, lang: Lang): string[] {
  if (lang === 'ar') return [];
  const t = verse.meaning[lang];
  return t ? [t] : [];
}
