import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDownRight, ArrowUpRight, MapPin } from 'lucide-react';
import { CITYLINK_CONFIG } from '@/data/citylink';
import { useLanguage } from '@/i18n';
import { useAtmosphere } from '@/context/AtmosphereContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { TextReveal } from '@/components/ui/TextReveal';
import { CafeHeroCanvas } from '@/components/three/CafeHeroCanvas';

gsap.registerPlugin(ScrollTrigger);

interface HeroSectionProps {
  onReserveClick?: () => void;
}

export function HeroSection({ onReserveClick }: HeroSectionProps) {
  const { lang, t } = useLanguage();
  const { atmosphere } = useAtmosphere();
  const reducedMotion = useReducedMotion();
  const { scrollTo } = useSmoothScroll();

  const sectionRef = useRef<HTMLElement | null>(null);
  const heroScrollProgressRef = useRef<number>(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || reducedMotion) {
      heroScrollProgressRef.current = 0;
      return;
    }

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: section,
        start: 'top top',
        end: 'bottom top',
        scrub: 0.35,
        onUpdate: (self) => {
          heroScrollProgressRef.current = self.progress;
        },
      });
    }, sectionRef);

    return () => {
      ctx.revert();
    };
  }, [reducedMotion]);

  return (
    <section
      ref={sectionRef}
      className="relative mx-auto flex min-h-[calc(100svh-72px)] max-w-[1440px] flex-col justify-between px-4 py-4 sm:px-6 sm:py-10 lg:px-10 lg:py-12"
    >
      {/* Top Corner Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 hairline-b pb-3 sm:pb-4">
        <div className="flex items-center gap-2 font-mono-meta text-[10.5px] sm:text-[11px] uppercase tracking-[0.13em] text-[var(--ink-muted)]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
          <span>{t.heroPreview.eyebrow}</span>
        </div>
        <div className="flex items-center gap-3 sm:gap-4 font-mono-meta text-[10.5px] sm:text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          <span>{CITYLINK_CONFIG.location.coordinatesLabel}</span>
          <span className="hidden sm:inline">·</span>
          <a
            href={CITYLINK_CONFIG.brand.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline transition-colors hover:text-[var(--ink-primary)]"
          >
            {CITYLINK_CONFIG.brand.instagramHandle}
          </a>
        </div>
      </div>

      {/* Asymmetric Editorial Typography + Live 3D WebGL Stage */}
      <div className="my-auto grid grid-cols-1 items-center gap-5 py-5 sm:gap-8 sm:py-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-6 space-y-4 sm:space-y-6">
          <h1 className="hero-display font-display text-[var(--ink-primary)]">
            <TextReveal key={`h1-l1-${lang}`} trigger="mount" delay={0.05} splitBy="lines">
              {t.heroPreview.headlineLine1}
            </TextReveal>
            <TextReveal
              key={`h1-l2-${lang}`}
              trigger="mount"
              delay={0.14}
              splitBy="lines"
              className="text-[var(--accent-primary)] italic"
            >
              {t.heroPreview.headlineLine2}
            </TextReveal>
          </h1>

          <TextReveal
            key={`subcopy-${lang}`}
            as="p"
            trigger="mount"
            delay={0.22}
            className="max-w-xl text-sm sm:text-[1.0625rem] text-[var(--ink-muted)]"
          >
            {t.heroPreview.subcopy}
          </TextReveal>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5 pt-1 sm:pt-2">
            <MagneticButton
              onClick={() => scrollTo('#menu-showcase', { offset: -84 })}
              cursorLabel={t.nav.menu}
              className="rounded-full bg-[var(--ink-primary)] px-4.5 py-2.5 sm:px-6 sm:py-3.5 text-xs sm:text-sm font-semibold text-[var(--bg-primary)] cursor-pointer"
            >
              <span>{t.heroPreview.primaryCta}</span>
              <ArrowDownRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </MagneticButton>

            <MagneticButton
              onClick={() => {
                if (onReserveClick) {
                  onReserveClick();
                } else {
                  scrollTo('#visit-book', { offset: -84 });
                }
              }}
              className="rounded-full hairline-border bg-[var(--bg-elevated)]/60 px-4.5 py-2.5 sm:px-6 sm:py-3.5 text-xs sm:text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
            >
              <span>{t.heroPreview.secondaryCta}</span>
              <ArrowUpRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[var(--accent-primary)]" />
            </MagneticButton>

            <a
              href={CITYLINK_CONFIG.location.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2 py-2 font-mono-meta text-[10.5px] sm:text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
            >
              <span>{t.common.directions}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            </a>
          </div>
        </div>

        {/* Live 3D WebGL Stage with Scroll-Driven Camera Orbit */}
        <div className="lg:col-span-6">
          <div className="relative flex aspect-[4/3.65] sm:aspect-[4/3.8] lg:aspect-[4/4.15] w-full flex-col overflow-hidden rounded-2xl hairline-border bg-[var(--bg-elevated)]/38 touch-pan-y">
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-3.5 sm:px-6 sm:pt-5 font-mono-meta text-[10px] sm:text-[10.5px] uppercase tracking-[0.13em] text-[var(--ink-muted)]">
              <span>{atmosphere === 'day' ? '5400K · Daylight' : '2700K · Tungsten'}</span>
              <span>KARIMNAGAR · 18.43° N</span>
            </div>

            <CafeHeroCanvas scrollProgressRef={heroScrollProgressRef} className="h-full w-full" />

            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 px-4 pb-3.5 sm:px-6 sm:pb-5 font-mono-meta text-[9.5px] sm:text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
              <span>{t.heroPreview.orbitCue}</span>
              <span className="hidden sm:inline">{CITYLINK_CONFIG.hours.displayEn}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Scroll Cue */}
      <div className="flex flex-wrap items-center justify-between gap-4 hairline-t pt-4">
        <p className="text-xs sm:text-sm text-[var(--ink-muted)]">{t.common.karimnagarAddress}</p>
        <button
          type="button"
          onClick={() => scrollTo('#atmosphere-story', { offset: -72 })}
          className="inline-flex items-center gap-2 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--ink-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
        >
          <span>{t.heroPreview.scrollHint}</span>
          <ArrowDownRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
}
