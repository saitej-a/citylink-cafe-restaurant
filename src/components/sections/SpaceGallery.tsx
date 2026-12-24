import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight, MoveHorizontal } from 'lucide-react';
import {
  CITYLINK_CONFIG,
  SPACE_GALLERY_SLOTS,
  type SpaceGallerySlotConfig,
} from '@/data/citylink';
import { useLanguage } from '@/i18n';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { TextReveal } from '@/components/ui/TextReveal';
import { MagneticButton } from '@/components/ui/MagneticButton';

gsap.registerPlugin(ScrollTrigger);

function InstagramMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.75" fill="currentColor" stroke="none" />
    </svg>
  );
}

function SpaceCardArtwork({
  slot,
  index,
  title,
  caption,
  tag,
}: {
  slot: SpaceGallerySlotConfig;
  index: number;
  title: string;
  caption: string;
  tag: string;
}) {
  const isDarkSurface = slot.id === 'brass-pendants';
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article
      className={`group relative shrink-0 overflow-hidden rounded-2xl hairline-border flex flex-col justify-between transition-transform duration-300 ${slot.aspectClass}`}
      style={{
        backgroundColor: slot.surfaceHex,
        color: isDarkSurface ? '#F2EAE0' : '#1B1613',
      }}
    >
      {slot.photoUrl && !imgFailed ? (
        <img
          src={slot.photoUrl}
          alt={title}
          loading="lazy"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
        />
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 420 420"
          className="pointer-events-none absolute inset-0 h-full w-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <radialGradient id={`space-art-${slot.id}`} cx="58%" cy="34%" r="65%">
              <stop offset="0%" stopColor={slot.accentHex} stopOpacity="0.32" />
              <stop offset="100%" stopColor={slot.surfaceHex} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="420" height="420" fill={`url(#space-art-${slot.id})`} />
          <g
            stroke={isDarkSurface ? '#F2EAE0' : '#1B1613'}
            strokeOpacity="0.16"
            fill="none"
          >
            {index % 2 === 0 ? (
              <>
                <rect x="44" y="48" width="332" height="324" rx="166" strokeWidth="1.1" />
                <circle cx="210" cy="210" r="88" strokeWidth="0.9" strokeDasharray="3 6" />
              </>
            ) : (
              <>
                <line x1="36" y1="140" x2="384" y2="140" strokeWidth="0.9" />
                <line x1="36" y1="280" x2="384" y2="280" strokeWidth="0.9" />
                <circle cx="210" cy="210" r="118" strokeWidth="1.1" />
              </>
            )}
          </g>
        </svg>
      )}

      {/* Top Meta Strip */}
      <div className="relative z-10 flex items-center justify-between p-5 font-mono-meta text-[10.5px] uppercase tracking-[0.14em]">
        <span
          className="rounded-full px-3 py-1 backdrop-blur-sm"
          style={{
            backgroundColor: slot.photoUrl || isDarkSurface ? 'rgba(20,17,15,0.72)' : 'rgba(243,236,225,0.85)',
            color: slot.photoUrl || isDarkSurface ? '#F2EAE0' : '#1B1613',
            border: `1px solid ${slot.accentHex}66`,
          }}
        >
          {tag}
        </span>
        <span
          className={
            slot.photoUrl
              ? 'rounded-full bg-[#14110F]/72 px-2.5 py-0.5 text-[#F2EAE0] backdrop-blur-sm'
              : 'opacity-72'
          }
        >
          0{index + 1}
        </span>
      </div>

      {/* Bottom Editorial Caption */}
      <div
        className="relative z-10 mt-auto p-5 sm:p-6"
        style={{
          background: slot.photoUrl
            ? 'linear-gradient(to top, rgba(20,17,15,0.84) 0%, rgba(20,17,15,0.35) 65%, transparent 100%)'
            : undefined,
          color: slot.photoUrl ? '#F2EAE0' : undefined,
        }}
      >
        <h3 className="font-display text-2xl sm:text-[1.75rem]">{title}</h3>
        <p className="mt-1.5 text-xs sm:text-sm" style={{ opacity: 0.8 }}>
          {caption}
        </p>
      </div>
    </article>
  );
}

export function SpaceGallery() {
  const { lang, t } = useLanguage();
  const reducedMotion = useReducedMotion();

  const pinSectionRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const mobileScrollerRef = useRef<HTMLDivElement | null>(null);
  const desktopDragRef = useRef<{ active: boolean; startX: number; startScrollY: number }>({
    active: false,
    startX: 0,
    startScrollY: 0,
  });
  const dragStateRef = useRef<{ active: boolean; startX: number; scrollLeft: number }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
  });

  useEffect(() => {
    const pinEl = pinSectionRef.current;
    const trackEl = trackRef.current;
    if (!pinEl || !trackEl || reducedMotion) return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px)', () => {
      const ctx = gsap.context(() => {
        const skewTo = gsap.quickTo(trackEl, 'skewX', {
          duration: 0.35,
          ease: 'power3.out',
        });
        let skewResetTimer: number | null = null;

        const getScrollDistance = () =>
          Math.max(0, trackEl.scrollWidth - pinEl.clientWidth + 80);

        gsap.to(trackEl, {
          x: () => -getScrollDistance(),
          ease: 'none',
          scrollTrigger: {
            trigger: pinEl,
            start: 'top top',
            end: () => `+=${Math.max(700, getScrollDistance())}`,
            pin: true,
            scrub: 0.6,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const vel = self.getVelocity();
              const clampedSkew = Math.max(-3.5, Math.min(3.5, -vel / 650));
              skewTo(clampedSkew);
              if (skewResetTimer !== null) window.clearTimeout(skewResetTimer);
              skewResetTimer = window.setTimeout(() => skewTo(0), 110);
            },
          },
        });

        return () => {
          if (skewResetTimer !== null) window.clearTimeout(skewResetTimer);
        };
      }, pinSectionRef);

      return () => ctx.revert();
    });

    return () => {
      mm.revert();
    };
  }, [reducedMotion, lang]);

  // Desktop drag-to-scrub along pinned scroll runway
  const handleDesktopPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    desktopDragRef.current = {
      active: true,
      startX: e.clientX,
      startScrollY: window.scrollY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDesktopPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!desktopDragRef.current.active) return;
    const dx = e.clientX - desktopDragRef.current.startX;
    window.scrollTo({ top: desktopDragRef.current.startScrollY - dx * 1.15, behavior: 'auto' });
  };

  const handleDesktopPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!desktopDragRef.current.active) return;
    desktopDragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  // Pointer drag scrolling for mouse users on mobile/tablet preview; touch uses native momentum swipe
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const scroller = mobileScrollerRef.current;
    if (!scroller) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: scroller.scrollLeft,
    };
    scroller.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const scroller = mobileScrollerRef.current;
    if (!scroller || !dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    scroller.scrollLeft = dragStateRef.current.scrollLeft - dx;
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const scroller = mobileScrollerRef.current;
    if (!scroller || !dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    if (scroller.hasPointerCapture(e.pointerId)) {
      scroller.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <section
      id="space-gallery"
      className="relative hairline-t overflow-x-clip"
      aria-labelledby="space-section-heading"
    >
      {/* Desktop Horizontal Scrubbed Track (lg+ & !reducedMotion) */}
      <div
        ref={pinSectionRef}
        className={
          reducedMotion
            ? 'hidden'
            : 'hidden lg:flex min-h-screen flex-col justify-between py-24'
        }
      >
        <div className="mx-auto w-full max-w-[1440px] px-10 flex items-end justify-between gap-8 pb-8">
          <div className="max-w-2xl space-y-2.5">
            <span className="block font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              {t.space.sectionEyebrow}
            </span>
            <h2
              id="space-section-heading"
              className="font-display text-[clamp(2rem,3.6vw,3.25rem)] text-[var(--ink-primary)]"
            >
              {t.space.sectionHeading}
            </h2>
            <p className="text-sm sm:text-base text-[var(--ink-muted)]">{t.space.sectionSubcopy}</p>
          </div>

          <div className="flex items-center gap-2 font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            <MoveHorizontal className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>{t.space.dragHint}</span>
          </div>
        </div>

        <div
          onPointerDown={handleDesktopPointerDown}
          onPointerMove={handleDesktopPointerMove}
          onPointerUp={handleDesktopPointerEnd}
          onPointerCancel={handleDesktopPointerEnd}
          className="w-full overflow-hidden pl-10 cursor-grab active:cursor-grabbing select-none"
        >
          <div ref={trackRef} className="flex items-end gap-7 will-change-transform pr-16">
            {SPACE_GALLERY_SLOTS.map((slot, idx) => {
              const cardCopy = t.space.cards[slot.id];
              return (
                <SpaceCardArtwork
                  key={slot.id}
                  slot={slot}
                  index={idx}
                  title={cardCopy.title}
                  caption={cardCopy.caption}
                  tag={cardCopy.tag}
                />
              );
            })}
          </div>
        </div>

        {/* Editorial Instagram Strip */}
        <div className="mx-auto w-full max-w-[1440px] px-10 pt-8">
          <div className="flex items-center justify-between gap-6 rounded-2xl hairline-border bg-[var(--bg-elevated)]/55 px-6 py-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full hairline-border bg-[var(--bg-primary)]">
                <InstagramMark className="h-4 w-4 text-[var(--accent-primary)]" />
              </div>
              <div>
                <span className="block font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  {t.space.instagramEyebrow}
                </span>
                <span className="font-mono-meta text-sm font-medium text-[var(--ink-primary)]">
                  {CITYLINK_CONFIG.brand.instagramHandle}
                </span>
              </div>
            </div>

            <MagneticButton
              href={CITYLINK_CONFIG.brand.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full hairline-border bg-[var(--bg-primary)] px-5 py-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-primary)]"
            >
              <span>{t.space.instagramCta}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            </MagneticButton>
          </div>
        </div>
      </div>

      {/* Mobile/Tablet + Reduced-Motion Draggable Horizontal Strip */}
      <div className={reducedMotion ? 'block py-16 lg:py-24' : 'lg:hidden py-14 sm:py-18'}>
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 space-y-3 pb-7">
          <span className="block font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
            {t.space.sectionEyebrow}
          </span>
          <TextReveal
            key={`mob-space-h-${lang}`}
            as="h2"
            className="font-display text-[clamp(1.85rem,6vw,2.8rem)] text-[var(--ink-primary)]"
          >
            {t.space.sectionHeading}
          </TextReveal>
          <p className="text-sm text-[var(--ink-muted)]">{t.space.sectionSubcopy}</p>
        </div>

        <div
          ref={mobileScrollerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="flex gap-4 overflow-x-auto no-scrollbar touch-pan-x px-4 sm:px-6 lg:px-10 pb-4 cursor-grab active:cursor-grabbing select-none snap-x snap-mandatory"
        >
          {SPACE_GALLERY_SLOTS.map((slot, idx) => {
            const cardCopy = t.space.cards[slot.id];
            return (
              <div key={slot.id} className="snap-start">
                <SpaceCardArtwork
                  slot={slot}
                  index={idx}
                  title={cardCopy.title}
                  caption={cardCopy.caption}
                  tag={cardCopy.tag}
                />
              </div>
            );
          })}
        </div>

        {/* Instagram Strip */}
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 pt-5">
          <a
            href={CITYLINK_CONFIG.brand.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl hairline-border bg-[var(--bg-elevated)]/55 p-4"
          >
            <div className="flex items-center gap-3">
              <InstagramMark className="h-4 w-4 text-[var(--accent-primary)]" />
              <div>
                <span className="block font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  {t.space.instagramEyebrow}
                </span>
                <span className="font-mono-meta text-xs font-medium text-[var(--ink-primary)]">
                  {CITYLINK_CONFIG.brand.instagramHandle}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)]">
              {t.space.instagramCta}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}
