import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CITYLINK_CONFIG } from '@/data/citylink';
import { useLanguage } from '@/i18n';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { TextReveal } from '@/components/ui/TextReveal';

gsap.registerPlugin(ScrollTrigger);

interface ChapterMetaTheme {
  id: 'morning' | 'afternoon' | 'evening';
  accentHex: string;
  photoUrl: string | null;
}

export function AtmosphereStory() {
  const { lang, t } = useLanguage();
  const reducedMotion = useReducedMotion();
  const { scrollTo } = useSmoothScroll();

  const sectionRef = useRef<HTMLElement | null>(null);
  const pinContainerRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const storyTriggerRef = useRef<ScrollTrigger | null>(null);
  const [activeChapter, setActiveChapter] = useState<number>(0);
  const [mobileChapter, setMobileChapter] = useState<number>(0);

  const chapterThemes: ReadonlyArray<ChapterMetaTheme> = [
    {
      id: 'morning',
      accentHex: '#B55635',
      photoUrl: CITYLINK_CONFIG.storyVisuals.morningPhotoUrl,
    },
    {
      id: 'afternoon',
      accentHex: '#303B31',
      photoUrl: CITYLINK_CONFIG.storyVisuals.afternoonPhotoUrl,
    },
    {
      id: 'evening',
      accentHex: '#C9A46B',
      photoUrl: CITYLINK_CONFIG.storyVisuals.eveningPhotoUrl,
    },
  ];

  useEffect(() => {
    const section = sectionRef.current;
    const pinEl = pinContainerRef.current;
    if (!section || !pinEl) return;

    if (reducedMotion) {
      storyTriggerRef.current = null;
      return;
    }

    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px)', () => {
      const ctx = gsap.context(() => {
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
    }
  };

  const currentTheme = chapterThemes[activeChapter] ?? chapterThemes[0];
  const currentChapter = t.story.chapters[activeChapter] ?? t.story.chapters[0];
  const mobileActive = t.story.chapters[mobileChapter] ?? t.story.chapters[0];
  const mobilePhotoUrl = chapterThemes[mobileChapter]?.photoUrl ?? null;

  return (
    <section
      id="atmosphere-story"
      ref={sectionRef}
      className="relative hairline-t"
      aria-labelledby="story-section-heading"
    >
      {/* Desktop Pinned 3D Narrative Stage (lg+) */}
      <div
        ref={pinContainerRef}
        className="hidden lg:block relative overflow-hidden"
        style={{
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

            {/* Right: Authentic CityLink Chapter Photograph */}
            <div className="col-span-6">
              <div className="relative aspect-[4/4.2] w-full overflow-hidden rounded-2xl hairline-border bg-[var(--bg-elevated)]/65">
                {currentTheme.photoUrl && (
                  <img
                    key={currentTheme.photoUrl}
                    src={currentTheme.photoUrl}
                    alt={currentChapter.title}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="h-full w-full object-cover transition-opacity duration-500"
                  />
                )}

                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(to bottom, rgba(20,17,15,0.48) 0%, rgba(20,17,15,0.04) 36%, rgba(20,17,15,0.10) 64%, rgba(20,17,15,0.72) 100%)',
                  }}
                />

                <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-6 pt-5 font-mono-meta text-[10.5px] uppercase tracking-[0.14em] text-[#F2EAE0]">
                  <span className="rounded-full bg-[#14110F]/68 px-3 py-1 backdrop-blur-sm">
                    CITYLINK · SAPTHAGIRI COLONY
                  </span>
                  <span className="rounded-full bg-[#14110F]/68 px-2.5 py-0.5 text-[#F2EAE0] backdrop-blur-sm">
                    {currentChapter.index} / 03
                  </span>
                </div>

                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-6 pb-5 font-mono-meta text-[10.5px] uppercase tracking-[0.12em] text-[#F2EAE0]">
                  <span className="text-[#E7C893]">{currentChapter.kelvinLabel}</span>
                  <span>{currentChapter.timeWindow}</span>
                </div>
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

      {/* Mobile & Tablet Interactive 3D Chapter Narrative (< 1024px) */}
      <div className="lg:hidden mx-auto max-w-[1440px] px-4 py-14 sm:px-6 space-y-6">
        <div className="space-y-2 pb-6 hairline-b">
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

        {/* Interactive Chapter Pills */}
        <div className="flex flex-wrap gap-2">
          {t.story.chapters.map((chapter, idx) => {
            const active = idx === mobileChapter;
            return (
              <button
                key={chapter.index}
                type="button"
                onClick={() => setMobileChapter(idx)}
                className={`rounded-full px-3.5 py-2 font-mono-meta text-[10.5px] uppercase tracking-[0.1em] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-primary)]'
                    : 'hairline-border bg-[var(--bg-elevated)]/55 text-[var(--ink-muted)]'
                }`}
              >
                {chapter.index} · {chapter.title}
              </button>
            );
          })}
        </div>

        {/* Mobile Google Maps Chapter Stage */}
        <div className="relative aspect-[4/3.6] w-full overflow-hidden rounded-2xl hairline-border bg-[var(--bg-elevated)]/65 touch-pan-y">
          {mobilePhotoUrl && (
            <img
              src={mobilePhotoUrl}
              alt={mobileActive.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          )}

          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, rgba(20,17,15,0.48) 0%, rgba(20,17,15,0.04) 36%, rgba(20,17,15,0.10) 64%, rgba(20,17,15,0.72) 100%)',
            }}
          />

          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-3.5 font-mono-meta text-[10px] uppercase tracking-[0.13em] text-[#F2EAE0]">
            <span className="rounded-full bg-[#14110F]/68 px-2.5 py-0.5 backdrop-blur-sm">
              {mobileActive.kelvinLabel}
            </span>
            <span className="rounded-full bg-[#14110F]/68 px-2.5 py-0.5 backdrop-blur-sm">
              {mobileActive.index} / 03
            </span>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-4 pb-3.5 font-mono-meta text-[10px] uppercase tracking-[0.1em] text-[#F2EAE0]">
            <span>{mobileActive.timeWindow}</span>
            <span>{CITYLINK_CONFIG.location.city}</span>
          </div>
        </div>

        {/* All 3 Chapters Readable Below (tapping any highlights & morphs 3D scene) */}
        <div className="divide-y divide-[var(--hairline)]">
          {t.story.chapters.map((chapter, idx) => {
            const isSelected = idx === mobileChapter;
            return (
              <article
                key={`${lang}-mob-ch-${chapter.index}`}
                onClick={() => setMobileChapter(idx)}
                className={`py-7 space-y-3 transition-opacity cursor-pointer ${
                  isSelected ? 'opacity-100' : 'opacity-80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  <span className="text-[var(--accent-primary)]">
                    {chapter.index} · {chapter.timeWindow}
                  </span>
                  <span>{chapter.kelvinLabel}</span>
                </div>

                <div className="space-y-2">
                  <h3 className="font-display text-2xl text-[var(--ink-primary)]">
                    {chapter.title}
                  </h3>
                  <p className="font-display text-lg italic text-[var(--accent-primary)]">
                    {chapter.subtitle}
                  </p>
                  <p className="text-sm sm:text-base text-[var(--ink-muted)]">{chapter.body}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs text-[var(--ink-muted)]">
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
