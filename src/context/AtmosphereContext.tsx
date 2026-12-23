import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type AtmosphereMode = 'day' | 'night';

interface AtmosphereContextValue {
  atmosphere: AtmosphereMode;
  isNight: boolean;
  setAtmosphere: (mode: AtmosphereMode) => void;
  toggleAtmosphere: () => void;
}

const STORAGE_KEY = 'citylink_atmosphere';

const AtmosphereContext = createContext<AtmosphereContextValue | null>(null);

function resolveInitialAtmosphere(): AtmosphereMode {
  if (typeof window === 'undefined') return 'day';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'day' || saved === 'night') return saved;
  } catch {
    // Ignore storage access restrictions
  }
  return 'day';
}

export function AtmosphereProvider({ children }: { children: ReactNode }) {
  const [atmosphere, setAtmosphereState] = useState<AtmosphereMode>(resolveInitialAtmosphere);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', atmosphere);
    try {
      window.localStorage.setItem(STORAGE_KEY, atmosphere);
    } catch {
      // Ignore storage access restrictions
    }
  }, [atmosphere]);

  const setAtmosphere = useCallback((mode: AtmosphereMode) => {
    setAtmosphereState(mode);
  }, []);

  const toggleAtmosphere = useCallback(() => {
    setAtmosphereState((prev) => (prev === 'day' ? 'night' : 'day'));
  }, []);

  const value = useMemo<AtmosphereContextValue>(
    () => ({
      atmosphere,
      isNight: atmosphere === 'night',
      setAtmosphere,
      toggleAtmosphere,
    }),
    [atmosphere, setAtmosphere, toggleAtmosphere],
  );

  return <AtmosphereContext.Provider value={value}>{children}</AtmosphereContext.Provider>;
}

export function useAtmosphere(): AtmosphereContextValue {
  const ctx = useContext(AtmosphereContext);
  if (!ctx) {
    throw new Error('useAtmosphere must be used within an AtmosphereProvider');
  }
  return ctx;
}
