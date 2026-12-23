import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { en } from './en';
import { hi } from './hi';
import { te } from './te';
import type { LanguageCode, TranslationDictionary } from './types';

gsap.registerPlugin(ScrollTrigger);

const STORAGE_KEY = 'citylink_lang';
const QUERY_PARAM = 'lang';

const DICTIONARIES: Record<LanguageCode, TranslationDictionary> = {
  en,
  te,
  hi,
};

export interface LanguageContextValue {
  lang: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: TranslationDictionary;
  isIndic: boolean;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function isSupportedLanguage(value: string | null): value is LanguageCode {
  return value === 'en' || value === 'te' || value === 'hi';
}

function resolveInitialLanguage(): LanguageCode {
  if (typeof window === 'undefined') return 'en';

  const params = new URLSearchParams(window.location.search);
  const queryLang = params.get(QUERY_PARAM);
  if (isSupportedLanguage(queryLang)) {
    return queryLang;
  }

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isSupportedLanguage(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access restrictions
  }

  return 'en';
}

function applyDocumentMetadata(lang: LanguageCode, dict: TranslationDictionary): void {
  const root = document.documentElement;
  root.setAttribute('lang', lang);
  root.setAttribute('data-lang', lang);

  document.title = dict.meta.title;

  const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (metaDesc) {
    metaDesc.setAttribute('content', dict.meta.description);
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>(resolveInitialLanguage);

  const dictionary = DICTIONARIES[lang];

  useEffect(() => {
    let cancelled = false;

    applyDocumentMetadata(lang, dictionary);

    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage access restrictions
    }

    const refreshLayout = () => {
      if (cancelled) return;
      window.requestAnimationFrame(() => {
        if (!cancelled) {
          ScrollTrigger.refresh();
        }
      });
    };

    if (typeof document.fonts !== 'undefined' && document.fonts.ready) {
      document.fonts.ready.then(refreshLayout).catch(refreshLayout);
    } else {
      refreshLayout();
    }

    return () => {
      cancelled = true;
    };
  }, [lang, dictionary]);

  const setLanguage = useCallback((nextLang: LanguageCode) => {
    setLangState(nextLang);

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set(QUERY_PARAM, nextLang);
        window.history.replaceState(null, '', url.toString());
      } catch {
        // Ignore history restrictions in constrained environments
      }

      try {
        window.localStorage.setItem(STORAGE_KEY, nextLang);
      } catch {
        // Ignore storage access restrictions
      }
    }
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLanguage,
      t: dictionary,
      isIndic: lang === 'te' || lang === 'hi',
    }),
    [lang, setLanguage, dictionary],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
