import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { CITYLINK_CONFIG } from '@/data/citylink';
import { useLanguage, type LanguageCode } from '@/i18n';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';

gsap.registerPlugin(ScrollTrigger);

export function Footer() {
  const { lang, setLanguage, t } = useLanguage();
  const reducedMotion = useReducedMotion();
  const { scrollTo } = useSmoothScroll();

  const footerRef = useRef<HTMLElement | null>(null);
  const wordmarkRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const footer = footerRef.current;
    const wordmark = wordmarkRef.current;
    if (!footer || !wordmark || reducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        wordmark,
        { yPercent: 24, opacity: 0.72 },
        {
          yPercent: 0,
          opacity: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: footer,
            start: 'top bottom',
            end: 'bottom bottom',
            scrub: 0.45,
          },
        },
      );
    }, footerRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const langSwitches: ReadonlyArray<{ code: LanguageCode; label: string }> = [
    { code: 'en', label: 'EN' },
    { code: 'te', label: 'తెలుగు' },
    { code: 'hi', label: 'हिन्दी' },
  ];

  return (
    <footer
      ref={footerRef}
      className="relative overflow-hidden bg-[var(--bg-elevated)]/45 hairline-t pt-16 pb-8"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 space-y-12">
        {/* Top Metadata Grid */}
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12 pb-10 hairline-b">
          <div className="md:col-span-5 space-y-3">
            <span className="block font-display text-2xl text-[var(--ink-primary)]">
              {t.brand.name}
            </span>
            <p className="max-w-sm text-sm text-[var(--ink-muted)]">{t.footer.tagline}</p>
          </div>

          <div className="md:col-span-4 space-y-2 text-sm text-[var(--ink-muted)]">
            <p className="text-[var(--ink-primary)] font-medium">{t.common.karimnagarAddress}</p>
            <p className="font-mono-meta text-xs">{t.status.hoursLabel}</p>
            <a
              href={CITYLINK_CONFIG.brand.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-mono-meta text-xs text-[var(--accent-primary)] hover:underline"
            >
              <span>{t.footer.instagramLabel}: {CITYLINK_CONFIG.brand.instagramHandle}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="md:col-span-3 flex flex-col items-start md:items-end justify-between gap-4">
            <div className="flex items-center gap-2">
              {langSwitches.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  lang={opt.code}
                  onClick={() => setLanguage(opt.code)}
                  className={`rounded-full px-3 py-1 text-xs transition-colors cursor-pointer ${
                    lang === opt.code
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-primary)]'
                      : 'hairline-border text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => scrollTo(0)}
              className="inline-flex items-center gap-2 rounded-full hairline-border bg-[var(--bg-primary)] px-4 py-2 font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
            >
              <span>{t.footer.backToTop}</span>
              <ArrowUp className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            </button>
          </div>
        </div>

        {/* Monumental Parallax Wordmark */}
        <div className="overflow-hidden py-2 select-none">
          <div
            ref={wordmarkRef}
            className="text-center font-display text-[clamp(3.35rem,16vw,14.5rem)] leading-[0.88] tracking-[-0.03em] text-[var(--ink-primary)]/90 will-change-transform"
          >
            CITYLINK
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 hairline-t font-mono-meta text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          <span>{t.footer.copyrightNote}</span>
          <span>{CITYLINK_CONFIG.location.coordinatesLabel}</span>
        </div>
      </div>
    </footer>
  );
}
