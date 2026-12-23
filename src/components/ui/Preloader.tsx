import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useLanguage } from '@/i18n';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface PreloaderProps {
  onComplete?: () => void;
}

/**
 * Fast, restrained architectural preloader (~750ms).
 * Bypasses immediately when prefers-reduced-motion is active.
 */
export function Preloader({ onComplete }: PreloaderProps) {
  const { t } = useLanguage();
  const reducedMotion = useReducedMotion();
  const [done, setDone] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      setDone(true);
      onComplete?.();
      return;
    }

    const root = rootRef.current;
    const bar = barRef.current;
    const text = textRef.current;
    if (!root || !bar || !text) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          setDone(true);
          onComplete?.();
        },
      });

      tl.fromTo(
        text,
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.35, ease: 'power3.out' },
      )
        .fromTo(
          bar,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.48, ease: 'power2.inOut' },
          '<0.08',
        )
        .to(root, {
          yPercent: -100,
          duration: 0.55,
          ease: 'power4.inOut',
          delay: 0.08,
        });
    }, rootRef);

    return () => ctx.revert();
  }, [onComplete, reducedMotion]);

  if (done) return null;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--bg-primary)] px-6 text-[var(--ink-primary)]"
    >
      <div ref={textRef} className="w-full max-w-xs space-y-4">
        <div className="flex items-center justify-between font-mono-meta text-[11px] uppercase tracking-[0.16em] text-[var(--ink-muted)]">
          <span>{t.preloader.eyebrow}</span>
          <span>18.43° N</span>
        </div>
        <div className="h-px w-full overflow-hidden bg-[var(--hairline)]">
          <div
            ref={barRef}
            className="h-full w-full origin-left bg-[var(--accent-primary)]"
          />
        </div>
        <p className="font-display text-lg text-[var(--ink-primary)]">
          {t.preloader.line}
        </p>
      </div>
    </div>
  );
}
