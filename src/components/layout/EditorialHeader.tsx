import { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, Moon, Sun, X } from 'lucide-react';
import { CITYLINK_CONFIG, isVenueOpenNow } from '@/data/citylink';
import { useLanguage, type LanguageCode } from '@/i18n';
import { useAtmosphere } from '@/context/AtmosphereContext';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { MagneticButton } from '@/components/ui/MagneticButton';

interface EditorialHeaderProps {
  onReserveClick?: () => void;
}

const LANG_OPTIONS: ReadonlyArray<{ code: LanguageCode; labelKey: 'enShort' | 'teShort' | 'hiShort'; name: string }> = [
  { code: 'en', labelKey: 'enShort', name: 'English' },
  { code: 'te', labelKey: 'teShort', name: 'తెలుగు' },
  { code: 'hi', labelKey: 'hiShort', name: 'हिन्दी' },
];

export function EditorialHeader({ onReserveClick }: EditorialHeaderProps) {
  const { lang, setLanguage, t } = useLanguage();
  const { isNight, toggleAtmosphere } = useAtmosphere();
  const { scrollTo } = useSmoothScroll();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOpenNow, setIsOpenNow] = useState(() => isVenueOpenNow());

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setIsOpenNow(isVenueOpenNow());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const handleNavClick = (targetId: string) => {
    setMobileMenuOpen(false);
    scrollTo(targetId, { offset: -84 });
  };

  const handleReserve = () => {
    setMobileMenuOpen(false);
    if (onReserveClick) {
      onReserveClick();
      return;
    }
    scrollTo('#visit-book', { offset: -84 });
  };

  const activeLangIndex = LANG_OPTIONS.findIndex((item) => item.code === lang);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,backdrop-filter,border-color] duration-500 ${
        scrolled || mobileMenuOpen
          ? 'bg-[var(--bg-primary)]/90 backdrop-blur-md hairline-b'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
        {/* Left: Brand wordmark + live hours status dot */}
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollTo(0);
            }}
            className="group flex flex-col focus:outline-none"
          >
            <span className="font-display text-[1.4rem] sm:text-[1.65rem] leading-none tracking-tight text-[var(--ink-primary)] transition-colors">
              {CITYLINK_CONFIG.brand.shortWordmark}
            </span>
            <span className="hidden sm:block mt-0.5 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)] truncate">
              {t.brand.locationTag}
            </span>
          </a>

          <div
            className="hidden 2xl:flex items-center gap-2 whitespace-nowrap rounded-full hairline-border bg-[var(--bg-elevated)]/65 px-3 py-1"
            title={CITYLINK_CONFIG.hours.displayEn}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isOpenNow
                  ? 'bg-emerald-600 shadow-[0_0_0_3px_rgba(5,150,105,0.18)]'
                  : 'bg-[var(--accent-primary)]/75'
              }`}
            />
            <span className="font-mono-meta text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-primary)]">
              {isOpenNow ? t.status.openNow : t.status.closedNow}
            </span>
            <span className="text-[var(--ink-muted)]">·</span>
            <span className="font-mono-meta text-[10.5px] text-[var(--ink-muted)]">
              {CITYLINK_CONFIG.hours.displayEn}
            </span>
          </div>
        </div>

        {/* Center: Editorial nav (Desktop) */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 xl:gap-7 text-[13.5px] font-medium text-[var(--ink-muted)]"
        >
          {[
            { id: '#atmosphere-story', label: t.nav.story },
            { id: '#menu-showcase', label: t.nav.menu },
            { id: '#space-gallery', label: t.nav.space },
            { id: '#visit-book', label: t.nav.visit },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className="relative whitespace-nowrap py-1 text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Right: Language Switcher (EN | తె | हिं), Atmosphere Toggle & Reserve CTA */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {/* Compact Language Switcher */}
          <div
            role="group"
            aria-label={t.language.switcherLabel}
            className="relative grid grid-cols-3 items-center rounded-full hairline-border bg-[var(--bg-elevated)]/85 p-0.5"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-full bg-[var(--ink-primary)] transition-transform duration-300 ease-out"
              style={{
                transform: `translateX(${Math.max(0, activeLangIndex) * 100}%)`,
              }}
            />
            {LANG_OPTIONS.map((option) => {
              const active = option.code === lang;
              const compactLabel =
                option.code === 'en' ? 'EN' : option.code === 'te' ? 'తె' : 'हिं';
              return (
                <button
                  key={option.code}
                  type="button"
                  lang={option.code}
                  aria-label={option.name}
                  aria-pressed={active}
                  onClick={() => setLanguage(option.code)}
                  className={`relative z-10 min-w-[32px] sm:min-w-[40px] whitespace-nowrap rounded-full px-1.5 sm:px-2 py-1 text-center text-[11px] font-medium transition-colors duration-300 cursor-pointer ${
                    active
                      ? 'text-[var(--bg-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span className="sm:hidden">{compactLabel}</span>
                  <span className="hidden sm:inline">{t.language[option.labelKey]}</span>
                </button>
              );
            })}
          </div>

          {/* Day / Night Atmosphere Toggle */}
          <button
            type="button"
            onClick={toggleAtmosphere}
            aria-label={t.atmosphere.toggleAria}
            aria-pressed={isNight}
            className="inline-flex h-9 sm:h-8 items-center gap-1.5 whitespace-nowrap rounded-full hairline-border bg-[var(--bg-elevated)]/85 px-2.5 sm:px-3 text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] cursor-pointer"
          >
            {isNight ? (
              <Moon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
            ) : (
              <Sun className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
            )}
            <span className="hidden md:inline font-mono-meta text-[10.5px] uppercase tracking-[0.12em]">
              {isNight ? t.atmosphere.nightLabel : t.atmosphere.dayLabel}
            </span>
          </button>

          {/* Direct Reserve Table CTA (hidden on mobile; rendered inside mobile drawer) */}
          <div className="hidden sm:flex shrink-0">
            <MagneticButton
              onClick={handleReserve}
              className="h-8 whitespace-nowrap rounded-full bg-[var(--accent-primary)] px-4 text-[12px] font-semibold text-[#F7F1E8] transition-colors hover:opacity-92 cursor-pointer"
            >
              <span className="whitespace-nowrap">{t.nav.reserveCta}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
            </MagneticButton>
          </div>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full hairline-border bg-[var(--bg-elevated)]/85 text-[var(--ink-primary)] lg:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="hairline-t bg-[var(--bg-primary)] px-5 py-6 lg:hidden">
          <div className="mb-1 font-mono-meta text-[10.5px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            {t.brand.locationTag}
          </div>
          <div className="mb-4 flex items-center gap-2 font-mono-meta text-[11px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
            <span
              className={`h-2 w-2 rounded-full ${
                isOpenNow ? 'bg-emerald-600' : 'bg-[var(--accent-primary)]'
              }`}
            />
            <span>{isOpenNow ? t.status.openNow : t.status.closedNow}</span>
            <span>·</span>
            <span>{CITYLINK_CONFIG.hours.displayEn}</span>
          </div>

          <nav aria-label="Mobile navigation" className="flex flex-col divide-y divide-[var(--hairline)]">
            {[
              { id: '#atmosphere-story', label: t.nav.story },
              { id: '#menu-showcase', label: t.nav.menu },
              { id: '#space-gallery', label: t.nav.space },
              { id: '#visit-book', label: t.nav.visit },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className="flex items-center justify-between py-3.5 text-left font-display text-xl text-[var(--ink-primary)] cursor-pointer"
              >
                <span>{item.label}</span>
                <ArrowUpRight className="h-4 w-4 text-[var(--ink-muted)]" />
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleReserve}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-primary)] py-3 text-sm font-semibold text-[#F7F1E8] cursor-pointer"
          >
            <span>{t.nav.reserveCta}</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </header>
  );
}
