import en from './en.json';
import de from './de.json';

export type Locale = 'en' | 'de';

const dictionaries: Record<Locale, any> = { en, de };

export function getLocale(): Locale {
  const saved = localStorage.getItem('lang');
  if (saved === 'en' || saved === 'de') return saved;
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
  let node: any = dict;
  for (const p of parts) {
    node = node?.[p];
    if (node === undefined) return path;
  }
  if (typeof node === 'string') return node;
  return path;
}
