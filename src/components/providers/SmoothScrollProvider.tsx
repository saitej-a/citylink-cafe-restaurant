import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useReducedMotion } from '@/hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface ScrollToOptions {
  offset?: number;
  immediate?: boolean;
}

interface SmoothScrollContextValue {
  lenis: Lenis | null;
  scrollVelocityRef: MutableRefObject<number>;
  scrollTo: (target: string | number | HTMLElement, options?: ScrollToOptions) => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue | null>(null);

export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const reducedMotion = useReducedMotion();
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const scrollVelocityRef = useRef<number>(0);

  useEffect(() => {
    if (reducedMotion) {
      setLenis(null);
      scrollVelocityRef.current = 0;
      return;
    }

    const lenisInstance = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
    });

    setLenis(lenisInstance);

    const onScroll = ({ velocity }: { velocity: number }) => {
      scrollVelocityRef.current = velocity;
      ScrollTrigger.update();
    };

    lenisInstance.on('scroll', onScroll);

    const updateLenis = (time: number) => {
      lenisInstance.raf(time * 1000);
    };

    gsap.ticker.add(updateLenis);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(updateLenis);
      lenisInstance.off('scroll', onScroll);
      lenisInstance.destroy();
      setLenis(null);
      scrollVelocityRef.current = 0;
    };
  }, [reducedMotion]);

  const scrollTo = useCallback(
    (target: string | number | HTMLElement, options?: ScrollToOptions) => {
      if (lenis && !reducedMotion) {
        lenis.scrollTo(target, {
          offset: options?.offset ?? -80,
          immediate: options?.immediate ?? false,
        });
        return;
      }

      if (typeof target === 'number') {
        window.scrollTo({ top: target, behavior: reducedMotion ? 'auto' : 'smooth' });
        return;
      }

      const el =
        typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY + (options?.offset ?? -80);
        window.scrollTo({ top: y, behavior: reducedMotion ? 'auto' : 'smooth' });
      }
    },
    [lenis, reducedMotion],
  );

  const value = useMemo<SmoothScrollContextValue>(
    () => ({
      lenis,
      scrollVelocityRef,
      scrollTo,
    }),
    [lenis, scrollTo],
  );

  return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>;
}

export function useSmoothScroll(): SmoothScrollContextValue {
  const ctx = useContext(SmoothScrollContext);
  if (!ctx) {
    throw new Error('useSmoothScroll must be used within a SmoothScrollProvider');
  }
  return ctx;
}
