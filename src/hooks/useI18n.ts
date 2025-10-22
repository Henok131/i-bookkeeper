import { useEffect, useSyncExternalStore } from 'react';
import { getLocale, setLocale, t } from '@/i18n';

function subscribe(callback: () => void) {
  const handler = () => callback();
  window.addEventListener('i18n:change', handler);
  return () => window.removeEventListener('i18n:change', handler);
}

export function useI18n() {
  const locale = useSyncExternalStore(subscribe, getLocale, getLocale);
  useEffect(()=>{}, [locale]);
  return { locale, setLocale, t };
}
