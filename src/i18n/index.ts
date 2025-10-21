import en from './en.json';
import de from './de.json';

export type Locale = 'en' | 'de';

const dictionaries: Record<Locale, any> = { en, de };

export function getLocale(): Locale {
  try {
    const saved = localStorage.getItem('lang');
    if (saved === 'en' || saved === 'de') return saved;
  } catch {}
  try {
    if (typeof navigator !== 'undefined' && navigator.language) {
      return navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en';
    }
  } catch {}
  return 'en';
}

export function setLocale(l: Locale) {
  localStorage.setItem('lang', l);
  window.dispatchEvent(new CustomEvent('i18n:change'));
}

export function t(path: string): string {
  const locale = getLocale();
  const dict = dictionaries[locale] || dictionaries.en;
  const parts = path.split('.');
  // try selected locale
  let node: any = dict;
  for (const p of parts) {
    node = node?.[p];
    if (node === undefined) break;
  }
  if (typeof node === 'string') return node;
  // fallback to English
  let fallback: any = dictionaries.en;
  for (const p of parts) {
    fallback = fallback?.[p];
    if (fallback === undefined) return path;
  }
  return typeof fallback === 'string' ? fallback : path;
}
