import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CITYLINK_CONFIG } from '@/data/citylink';
import { useLanguage } from '@/i18n';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { TextReveal } from '@/components/ui/TextReveal';

gsap.registerPlugin(ScrollTrigger);

interface ChapterVisualTheme {
  id: 'morning' | 'afternoon' | 'evening';
  bgHex: string;
  cardBgHex: string;
  inkHex: string;
  mutedHex: string;
  accentHex: string;
  washHex: string;
  photoUrl: string | null;
}

function ChapterArchitecturalArtwork({
  chapterIndex,
  theme,
  label,
}: {
  chapterIndex: number;
  theme: ChapterVisualTheme;
  label: string;
}) {
  if (theme.photoUrl) {
    return (
      <img
        src={theme.photoUrl}
        alt={label}
        loading="lazy"
        className="h-full w-full object-cover"
      />
    );
  }

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden p-6 sm:p-8 transition-colors duration-700"
      style={{ backgroundColor: theme.cardBgHex, color: theme.inkHex }}
    >
      {/* Atmospheric architectural light geometry */}
      <svg
        aria-hidden="true"
        viewBox="0 0 480 540"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <radialGradient id={`citylink-ch-${theme.id}`} cx="62%" cy="32%" r="65%">
            <stop offset="0%" stopColor={theme.accentHex} stopOpacity="0.34" />
            <stop offset="55%" stopColor={theme.washHex} stopOpacity="0.16" />
            <stop offset="100%" stopColor={theme.cardBgHex} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="480" height="540" fill={`url(#citylink-ch-${theme.id})`} />

        {/* Architectural colonnade / window light geometry tailored per chapter */}
        {chapterIndex === 0 && (
          <g stroke={theme.inkHex} strokeOpacity="0.16" fill="none">
            <path d="M90 540 L90 190 A150 150 0 0 1 390 190 L390 540" strokeWidth="1.2" />
            <path d="M132 540 L132 205 A108 108 0 0 1 348 205 L348 540" strokeWidth="0.9" />
            <line x1="56" y1="360" x2="424" y2="210" strokeWidth="0.8" strokeDasharray="3 6" />
            <circle cx="310" cy="145" r="46" fill={theme.accentHex} fillOpacity="0.16" stroke="none" />
          </g>
        )}

        {chapterIndex === 1 && (
          <g stroke={theme.inkHex} strokeOpacity="0.16" fill="none">
            <rect x="74" y="88" width="332" height="364" rx="166" strokeWidth="1.1" />
            <circle cx="240" cy="270" r="112" strokeWidth="0.9" strokeDasharray="2 5" />
            <circle cx="240" cy="270" r="64" fill={theme.accentHex} fillOpacity="0.16" stroke="none" />
            <line x1="40" y1="270" x2="440" y2="270" strokeWidth="0.7" />
          </g>
        )}

        {chapterIndex === 2 && (
          <g stroke={theme.inkHex} strokeOpacity="0.18" fill="none">
            <line x1="240" y1="0" x2="240" y2="148" strokeWidth="1.1" />
            <path d="M174 196 Q240 132 306 196 Z" fill={theme.accentHex} fillOpacity="0.22" strokeWidth="1.1" />
            <circle cx="240" cy="245" r="128" strokeWidth="0.8" strokeDasharray="3 7" />
            <ellipse cx="240" cy="402" rx="146" ry="34" strokeWidth="1" />
          </g>
        )}
      </svg>

      {/* Subtle top plate label */}
      <div className="relative z-10 flex items-center justify-between font-mono-meta text-[10.5px] uppercase tracking-[0.14em]">
        <span style={{ color: theme.mutedHex }}>CITYLINK · SAPTHAGIRI COLONY</span>
        <span
          className="rounded-full px-2.5 py-0.5"
          style={{
            border: `1px solid ${theme.accentHex}55`,
            color: theme.inkHex,
          }}
        >
          0{chapterIndex + 1} / 03
        </span>
      </div>

      {/* Bottom editorial caption strip */}
      <div className="relative z-10 space-y-2 border-t pt-4" style={{ borderColor: `${theme.inkHex}22` }}>
        <span
          className="block font-mono-meta text-[10.5px] uppercase tracking-[0.14em]"
          style={{ color: theme.accentHex }}
        >
          {label}
        </span>
        <div className="flex items-center justify-between text-xs" style={{ color: theme.mutedHex }}>
          <span>{CITYLINK_CONFIG.location.city}</span>
          <span>18.4386° N</span>
        </div>
      </div>
    </div>
  );
}

export function AtmosphereStory() {
  const { lang, t } = useLanguage();
  const reducedMotion = useReducedMotion();
  const { scrollTo } = useSmoothScroll();

  const sectionRef = useRef<HTMLElement | null>(null);
  const pinContainerRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const storyTriggerRef = useRef<ScrollTrigger | null>(null);
  const clipRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeChapter, setActiveChapter] = useState<number>(0);

  const chapterThemes: ReadonlyArray<ChapterVisualTheme> = [
    {
      id: 'morning',
      bgHex: '#F3ECE1',
      cardBgHex: '#EAE0D0',
      inkHex: '#1B1613',
      mutedHex: '#5E5248',
      accentHex: '#B55635',
      washHex: '#E5CEB2',
      photoUrl: CITYLINK_CONFIG.storyVisuals.morningPhotoUrl,
    },
    {
      id: 'afternoon',
      bgHex: '#EAE2D3',
      cardBgHex: '#DFE2D8',
      inkHex: '#1C221D',
      mutedHex: '#4A554C',
      accentHex: '#303B31',
      washHex: '#B9C4B4',
      photoUrl: CITYLINK_CONFIG.storyVisuals.afternoonPhotoUrl,
    },
    {
      id: 'evening',
      bgHex: '#181411',
      cardBgHex: '#211B17',
      inkHex: '#F2EAE0',
      mutedHex: '#B5A798',
      accentHex: '#C9A46B',
      washHex: '#C86440',
      photoUrl: CITYLINK_CONFIG.storyVisuals.eveningPhotoUrl,
    },
  ];

  useEffect(() => {
    const section = sectionRef.current;
    const pinEl = pinContainerRef.current;
    if (!section || !pinEl) return;

    if (reducedMotion) {
      storyTriggerRef.current = null;
      clipRefs.current.forEach((layer, idx) => {
        if (!layer) return;
        gsap.set(layer, {
          clipPath:
            idx <= activeChapter
              ? 'inset(0% 0% 0% 0% round 16px)'
              : 'inset(100% 0% 0% 0% round 16px)',
        });
      });
      return;
    }

    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px)', () => {
      const ctx = gsap.context(() => {
        // Initialize chapter clip layers: layer 0 visible, layers 1 & 2 masked below
        clipRefs.current.forEach((layer, idx) => {
          if (!layer) return;
          gsap.set(layer, {
            clipPath:
              idx === 0 ? 'inset(0% 0% 0% 0% round 16px)' : 'inset(100% 0% 0% 0% round 16px)',
          });
        });

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: pinEl,
            start: 'top top',
            end: '+=200%',
            pin: true,
            scrub: 0.55,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const p = self.progress;
              const nextIdx = p < 0.34 ? 0 : p < 0.68 ? 1 : 2;
              setActiveChapter((prev) => (prev === nextIdx ? prev : nextIdx));
              if (progressBarRef.current) {
                progressBarRef.current.style.transform = `scaleX(${Math.max(0.06, p)})`;
              }
            },
          },
        });

        storyTriggerRef.current = tl.scrollTrigger ?? null;

        // Scrubbed clip-path wipes from Chapter 01 -> 02 -> 03
        const layer1 = clipRefs.current[1];
        const layer2 = clipRefs.current[2];
        if (layer1) {
          tl.to(
            layer1,
            { clipPath: 'inset(0% 0% 0% 0% round 16px)', ease: 'none', duration: 0.5 },
            0.22,
          );
        }
        if (layer2) {
          tl.to(
            layer2,
            { clipPath: 'inset(0% 0% 0% 0% round 16px)', ease: 'none', duration: 0.5 },
            0.58,
          );
        }
      }, pinContainerRef);

      return () => {
        storyTriggerRef.current = null;
        ctx.revert();
      };
    });

    return () => {
      mm.revert();
    };
  }, [reducedMotion, lang]);

  const handleSelectChapter = (idx: number) => {
    setActiveChapter(idx);
    const st = storyTriggerRef.current;
    if (st && !reducedMotion) {
      const targetProgress = idx === 0 ? 0.05 : idx === 1 ? 0.5 : 0.92;
      const targetY = st.start + (st.end - st.start) * targetProgress;
      scrollTo(targetY, { offset: 0 });
    } else {
      clipRefs.current.forEach((layer, layerIdx) => {
        if (!layer) return;
        gsap.set(layer, {
          clipPath:
            layerIdx <= idx
              ? 'inset(0% 0% 0% 0% round 16px)'
              : 'inset(100% 0% 0% 0% round 16px)',
        });
      });
    }
  };

  const currentTheme = chapterThemes[activeChapter] ?? chapterThemes[0];
  const currentChapter = t.story.chapters[activeChapter] ?? t.story.chapters[0];

  return (
    <section
      id="atmosphere-story"
      ref={sectionRef}
      className="relative hairline-t"
      aria-labelledby="story-section-heading"
    >
      {/* Desktop Pinned Narrative Stage (lg+) */}
      <div
        ref={pinContainerRef}
        className="hidden lg:block relative overflow-hidden"
        style={{
          // Subtle ambient wash shift across Morning -> Afternoon -> Evening without breaking global theme contrast
          backgroundImage: `radial-gradient(65% 70% at 78% 45%, ${currentTheme.accentHex}18 0%, transparent 70%)`,
        }}
      >
        <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col justify-between px-10 py-24">
          {/* Header Row */}
          <div className="flex items-end justify-between gap-8 hairline-b pb-6">
            <div className="space-y-2 max-w-2xl">
              <span className="block font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                {t.story.sectionEyebrow}
              </span>
              <h2
                id="story-section-heading"
                className="font-display text-[clamp(2rem,3.4vw,3.1rem)] text-[var(--ink-primary)]"
              >
                {t.story.sectionHeading}
              </h2>
            </div>

            {/* Chapter Selector Pills (Synced to Scroll + Clickable Jump) */}
            <div className="flex items-center gap-2">
              {t.story.chapters.map((chapter, idx) => {
                const isActive = idx === activeChapter;
                return (
                  <button
                    key={chapter.index}
                    type="button"
                    onClick={() => handleSelectChapter(idx)}
                    className={`rounded-full px-3.5 py-1.5 font-mono-meta text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-primary)]'
                        : 'hairline-border text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {chapter.index} · {chapter.timeWindow.split('–')[0]?.trim()}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main 12-Col Pinned Split */}
          <div className="my-auto grid grid-cols-12 items-center gap-12 py-10">
            {/* Left: Active Chapter Editorial Copy */}
            <div className="col-span-6 space-y-6">
              <div className="flex flex-wrap items-center gap-3 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                <span className="text-[var(--accent-primary)]">
                  {t.story.chapterProgressLabel} {currentChapter.index}
                </span>
                <span>·</span>
                <span>{currentChapter.timeWindow}</span>
                <span>·</span>
                <span>{currentChapter.kelvinLabel}</span>
              </div>

              <div key={`${lang}-ch-${activeChapter}`} className="space-y-4">
                <h3 className="font-display text-[clamp(2.15rem,3.5vw,3.35rem)] text-[var(--ink-primary)]">
                  {currentChapter.title}
                </h3>
                <p className="font-display text-xl italic text-[var(--accent-primary)]">
                  {currentChapter.subtitle}
                </p>
                <p className="max-w-xl text-[1.0625rem] text-[var(--ink-muted)]">
                  {currentChapter.body}
                </p>
              </div>

              {/* Sensory & Seating Metadata Cards */}
              <div className="grid grid-cols-2 gap-4 pt-2 hairline-t">
                <div className="pt-4">
                  <span className="block font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    {currentChapter.kelvinLabel}
                  </span>
                  <p className="mt-1.5 text-sm font-medium text-[var(--ink-primary)]">
                    {currentChapter.sensoryNote}
                  </p>
                </div>
                <div className="pt-4">
                  <span className="block font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    {t.nav.space}
                  </span>
                  <p className="mt-1.5 text-sm font-medium text-[var(--ink-primary)]">
                    {currentChapter.seatingCue}
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Layered Clip-Path Visual Frame */}
            <div className="col-span-6">
              <div className="relative aspect-[4/4.3] w-full overflow-hidden rounded-2xl hairline-border">
                {t.story.chapters.map((chapter, idx) => {
                  const theme = chapterThemes[idx];
                  return (
                    <div
                      key={chapter.index}
                      ref={(node) => {
                        clipRefs.current[idx] = node;
                      }}
                      className="absolute inset-0 overflow-hidden rounded-2xl"
                      style={{ zIndex: idx + 1 }}
                    >
                      <ChapterArchitecturalArtwork
                        chapterIndex={idx}
                        theme={theme}
                        label={`${chapter.timeWindow} · ${chapter.kelvinLabel}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Scrubbed Progress Hairline */}
          <div className="space-y-2">
            <div className="h-[2px] w-full overflow-hidden bg-[var(--hairline)]">
              <div
                ref={progressBarRef}
                className="h-full w-full origin-left bg-[var(--accent-primary)] transition-transform duration-150"
                style={{ transform: `scaleX(${(activeChapter + 1) / 3})` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Stacked Narrative (< 1024px) — Zero Pinning Cramp, Zero Clipping */}
      <div className="lg:hidden mx-auto max-w-[1440px] px-4 py-14 sm:px-6">
        <div className="space-y-2 pb-8 hairline-b">
          <span className="block font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
            {t.story.sectionEyebrow}
          </span>
          <TextReveal
            key={`mob-story-h-${lang}`}
            as="h2"
            className="font-display text-[clamp(1.85rem,6vw,2.6rem)] text-[var(--ink-primary)]"
          >
            {t.story.sectionHeading}
          </TextReveal>
        </div>

        <div className="divide-y divide-[var(--hairline)]">
          {t.story.chapters.map((chapter, idx) => {
            const theme = chapterThemes[idx];
            return (
              <article key={`${lang}-mob-ch-${chapter.index}`} className="py-9 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  <span className="text-[var(--accent-primary)]">
                    {chapter.index} · {chapter.timeWindow}
                  </span>
                  <span>{chapter.kelvinLabel}</span>
                </div>

                <div className="aspect-[16/11] w-full overflow-hidden rounded-xl hairline-border">
                  <ChapterArchitecturalArtwork
                    chapterIndex={idx}
                    theme={theme}
                    label={`${chapter.timeWindow} · ${chapter.kelvinLabel}`}
                  />
                </div>

                <div className="space-y-2.5">
                  <h3 className="font-display text-2xl text-[var(--ink-primary)]">
                    {chapter.title}
                  </h3>
                  <p className="font-display text-lg italic text-[var(--accent-primary)]">
                    {chapter.subtitle}
                  </p>
                  <p className="text-sm sm:text-base text-[var(--ink-muted)]">{chapter.body}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-[var(--ink-muted)]">
                  <div className="rounded-lg hairline-border bg-[var(--bg-elevated)]/50 px-3.5 py-2.5">
                    {chapter.sensoryNote}
                  </div>
                  <div className="rounded-lg hairline-border bg-[var(--bg-elevated)]/50 px-3.5 py-2.5">
                    {chapter.seatingCue}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
