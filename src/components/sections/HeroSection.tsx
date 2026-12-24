import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, MapPin, Star } from 'lucide-react';
import { CITYLINK_CONFIG } from '@/data/citylink';
import { useLanguage } from '@/i18n';
import { useAtmosphere } from '@/context/AtmosphereContext';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { TextReveal } from '@/components/ui/TextReveal';

interface HeroSectionProps {
  onReserveClick?: () => void;
}

export function HeroSection({ onReserveClick }: HeroSectionProps) {
  const { lang, t } = useLanguage();
  const { atmosphere, isNight } = useAtmosphere();
  const { scrollTo } = useSmoothScroll();

  const heroPhotoUrl = isNight
    ? CITYLINK_CONFIG.heroVisuals.nightPhotoUrl
    : CITYLINK_CONFIG.heroVisuals.dayPhotoUrl;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [heroPhotoUrl]);

  return (
    <section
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

      {/* Asymmetric Editorial Typography + Authentic Google Maps Venue Visual */}
      <div className="my-auto grid grid-cols-1 items-center gap-5 py-5 sm:gap-8 sm:py-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-6 space-y-4 sm:space-y-6 rounded-2xl bg-[var(--bg-primary)]/45 p-3 sm:p-4 backdrop-blur-[2px]">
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
              className="rounded-full hairline-border bg-[var(--bg-elevated)]/78 px-4.5 py-2.5 sm:px-6 sm:py-3.5 text-xs sm:text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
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

        {/* Real Google Maps Venue Photograph Frame */}
        <div className="lg:col-span-6">
          <div className="group relative flex aspect-[4/3.65] sm:aspect-[4/3.8] lg:aspect-[4/4.15] w-full flex-col overflow-hidden rounded-2xl hairline-border bg-[var(--bg-elevated)]/60">
            {!imgFailed && (
              <img
                src={heroPhotoUrl}
                alt={`${CITYLINK_CONFIG.brand.nameEn} — ${CITYLINK_CONFIG.location.colony}`}
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              />
            )}

            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(20,17,15,0.52) 0%, rgba(20,17,15,0.06) 35%, rgba(20,17,15,0.12) 65%, rgba(20,17,15,0.72) 100%)',
              }}
            />

            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-3.5 sm:px-6 sm:pt-5 font-mono-meta text-[10px] sm:text-[10.5px] uppercase tracking-[0.13em] text-[#F2EAE0]">
              <span className="rounded-full bg-[#14110F]/65 px-2.5 py-1 backdrop-blur-sm">
                {atmosphere === 'day' ? 'Sapthagiri Colony · Courtyard' : 'Karimnagar · Night Glow'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#14110F]/65 px-2.5 py-1 backdrop-blur-sm">
                <Star className="h-3 w-3 fill-[#C9A46B] text-[#C9A46B]" />
                {CITYLINK_CONFIG.brand.rating} · Google Maps
              </span>
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 px-4 pb-3.5 sm:px-6 sm:pb-5 font-mono-meta text-[9.5px] sm:text-[10.5px] uppercase tracking-[0.1em] text-[#F2EAE0]/90">
              <span>{CITYLINK_CONFIG.location.vicinity}</span>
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
