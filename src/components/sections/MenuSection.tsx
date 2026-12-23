import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowUpRight, ChevronDown, Clock, Minus, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  MENU_CATEGORY_ORDER,
  MENU_FILTER_ORDER,
  MENU_ITEMS,
  type MenuItemConfig,
} from '@/data/citylink';
import { useLanguage, type MenuCategoryId, type MenuFilterId } from '@/i18n';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTableShortlist } from '@/context/TableShortlistContext';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { TextReveal } from '@/components/ui/TextReveal';
import { MagneticButton } from '@/components/ui/MagneticButton';

interface MenuSectionProps {
  onCarryToBooking?: () => void;
}

function DishVisualPlate({
  item,
  title,
  tastingNote,
  tastingLabel,
  prepLabel,
}: {
  item: MenuItemConfig;
  title: string;
  tastingNote: string;
  tastingLabel: string;
  prepLabel: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl hairline-border bg-[var(--bg-primary)] shadow-2xl">
      <div
        className="relative aspect-[16/10] w-full overflow-hidden"
        style={{ backgroundColor: `${item.accentHex}1D` }}
      >
        {item.photoUrl ? (
          <img
            src={item.photoUrl}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 360 220"
            className="h-full w-full"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <radialGradient id={`dish-glow-${item.id}`} cx="50%" cy="46%" r="55%">
                <stop offset="0%" stopColor={item.accentHex} stopOpacity="0.42" />
                <stop offset="100%" stopColor={item.accentHex} stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="360" height="220" fill={`url(#dish-glow-${item.id})`} />
            <circle
              cx="180"
              cy="110"
              r="72"
              fill="none"
              stroke={item.accentHex}
              strokeOpacity="0.42"
              strokeWidth="1.2"
            />
            <circle
              cx="180"
              cy="110"
              r="52"
              fill={item.accentHex}
              fillOpacity="0.16"
              stroke={item.accentHex}
              strokeOpacity="0.28"
              strokeWidth="0.9"
              strokeDasharray="3 5"
            />
            <line
              x1="44"
              y1="110"
              x2="316"
              y2="110"
              stroke={item.accentHex}
              strokeOpacity="0.2"
              strokeWidth="0.8"
            />
          </svg>
        )}

        <div className="absolute inset-x-3 top-3 flex items-center justify-between font-mono-meta text-[10px] uppercase tracking-[0.12em]">
          <span className="rounded-full bg-[var(--bg-primary)]/90 px-2.5 py-1 text-[var(--ink-primary)] hairline-border">
            ₹{item.priceInr}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-primary)]/90 px-2.5 py-1 text-[var(--ink-muted)] hairline-border">
            <Clock className="h-3 w-3 text-[var(--accent-primary)]" />
            {item.prepMinutes} {prepLabel}
          </span>
        </div>
      </div>

      <div className="space-y-1.5 p-4">
        <p className="font-display text-lg text-[var(--ink-primary)]">{title}</p>
        <p className="font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
          {tastingLabel}
        </p>
        <p className="text-xs text-[var(--ink-muted)]">{tastingNote}</p>
      </div>
    </div>
  );
}

export function MenuSection({ onCarryToBooking }: MenuSectionProps) {
  const { lang, t } = useLanguage();
  const reducedMotion = useReducedMotion();
  const { scrollTo } = useSmoothScroll();
  const {
    entries,
    totalCount,
    estimatedSubtotal,
    getQuantity,
    addItem,
    decrementItem,
    clearAll,
  } = useTableShortlist();

  const [activeCategory, setActiveCategory] = useState<MenuCategoryId>('all');
  const [activeFilters, setActiveFilters] = useState<MenuFilterId[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [hoveredItem, setHoveredItem] = useState<MenuItemConfig | null>(null);
  const [canHoverPreview, setCanHoverPreview] = useState(false);

  const tabButtonRefs = useRef<Partial<Record<MenuCategoryId, HTMLButtonElement | null>>>({});
  const tabIndicatorRef = useRef<HTMLSpanElement | null>(null);
  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const lastClientXRef = useRef<number>(0);

  const quickXRef = useRef<gsap.QuickToFunc | null>(null);
  const quickYRef = useRef<gsap.QuickToFunc | null>(null);
  const quickRotRef = useRef<gsap.QuickToFunc | null>(null);
  const quickSkewRef = useRef<gsap.QuickToFunc | null>(null);
  const decayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desktopFine = window.matchMedia(
      '(min-width: 1024px) and (hover: hover) and (pointer: fine)',
    );
    const update = () => setCanHoverPreview(desktopFine.matches && !reducedMotion);
    update();
    desktopFine.addEventListener('change', update);
    return () => desktopFine.removeEventListener('change', update);
  }, [reducedMotion]);

  // Setup GSAP quickTo for smooth velocity-skewed dish preview on desktop
  useEffect(() => {
    const card = previewCardRef.current;
    if (!card || !canHoverPreview) {
      quickXRef.current = null;
      quickYRef.current = null;
      quickRotRef.current = null;
      quickSkewRef.current = null;
      return;
    }

    quickXRef.current = gsap.quickTo(card, 'x', { duration: 0.34, ease: 'power3.out' });
    quickYRef.current = gsap.quickTo(card, 'y', { duration: 0.34, ease: 'power3.out' });
    quickRotRef.current = gsap.quickTo(card, 'rotation', { duration: 0.42, ease: 'power3.out' });
    quickSkewRef.current = gsap.quickTo(card, 'skewX', { duration: 0.42, ease: 'power3.out' });

    return () => {
      if (decayTimerRef.current !== null) {
        window.clearTimeout(decayTimerRef.current);
      }
      gsap.killTweensOf(card);
    };
  }, [canHoverPreview]);

  // Update sliding category tab indicator cleanly on category, language, or viewport changes
  const syncTabIndicator = useCallback(() => {
    const indicator = tabIndicatorRef.current;
    const activeBtn = tabButtonRefs.current[activeCategory];
    if (!indicator || !activeBtn) return;

    indicator.style.width = `${activeBtn.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
  }, [activeCategory]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(syncTabIndicator);
    window.addEventListener('resize', syncTabIndicator);
    if (typeof document !== 'undefined' && document.fonts) {
      void document.fonts.ready.then(syncTabIndicator);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncTabIndicator);
    };
  }, [syncTabIndicator, lang]);

  const toggleFilter = (filterId: MenuFilterId) => {
    setActiveFilters((prev) =>
      prev.includes(filterId) ? prev.filter((f) => f !== filterId) : [...prev, filterId],
    );
  };

  const filteredItems = useMemo(() => {
    return MENU_ITEMS.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      for (const filter of activeFilters) {
        if (!item.tags.includes(filter)) {
          return false;
        }
      }
      return true;
    });
  }, [activeCategory, activeFilters]);

  const handleRowPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canHoverPreview) return;
    const dx = e.clientX - (lastClientXRef.current || e.clientX);
    lastClientXRef.current = e.clientX;

    const rot = Math.max(-5.5, Math.min(5.5, dx * 0.28));
    const skew = Math.max(-4, Math.min(4, dx * 0.18));
    const clampedX = Math.min(window.innerWidth - 314, Math.max(16, e.clientX + 28));
    const clampedY = Math.min(window.innerHeight - 280, Math.max(84, e.clientY - 120));

    quickXRef.current?.(clampedX);
    quickYRef.current?.(clampedY);
    quickRotRef.current?.(rot);
    quickSkewRef.current?.(skew);

    if (decayTimerRef.current !== null) {
      window.clearTimeout(decayTimerRef.current);
    }
    decayTimerRef.current = window.setTimeout(() => {
      quickRotRef.current?.(0);
      quickSkewRef.current?.(0);
    }, 90);
  };

  const handleCarry = () => {
    if (onCarryToBooking) {
      onCarryToBooking();
    } else {
      scrollTo('#visit-book', { offset: -84 });
    }
  };

  return (
    <section
      id="menu-showcase"
      className="relative mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28 hairline-t"
      aria-labelledby="menu-section-heading"
    >
      {/* Header */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between pb-10 hairline-b">
        <div className="max-w-2xl space-y-3">
          <span className="block font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
            {t.menu.sectionEyebrow}
          </span>
          <TextReveal
            key={`menu-heading-${lang}`}
            as="h2"
            className="font-display text-[clamp(2rem,4vw,3.4rem)] text-[var(--ink-primary)]"
          >
            <span id="menu-section-heading">{t.menu.sectionHeading}</span>
          </TextReveal>
          <p className="text-sm sm:text-base text-[var(--ink-muted)]">{t.menu.sectionSubcopy}</p>
        </div>

        <div className="font-mono-meta text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          {t.menu.priceNote}
        </div>
      </div>

      {/* Category Tabs + Dietary Filters */}
      <div className="flex flex-col gap-4 py-6 lg:flex-row lg:items-center lg:justify-between hairline-b">
        {/* Category Tabs with Animated Indicator */}
        <div className="relative overflow-x-auto no-scrollbar touch-pan-x pb-1">
          <div role="tablist" aria-label={t.nav.menu} className="relative inline-flex items-center gap-1 sm:gap-2">
            <span
              ref={tabIndicatorRef}
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[var(--accent-primary)] transition-[transform,width] duration-300 ease-out"
            />
            {MENU_CATEGORY_ORDER.map((catId) => {
              const active = activeCategory === catId;
              return (
                <button
                  key={catId}
                  ref={(node) => {
                    tabButtonRefs.current[catId] = node;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(catId)}
                  className={`whitespace-nowrap px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--ink-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {t.menu.categories[catId]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dietary Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {MENU_FILTER_ORDER.map((filterId) => {
            const active = activeFilters.includes(filterId);
            return (
              <button
                key={filterId}
                type="button"
                aria-pressed={active}
                onClick={() => toggleFilter(filterId)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-primary)]'
                    : 'hairline-border bg-[var(--bg-elevated)]/55 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {filterId === 'veg' && (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      active ? 'bg-emerald-400' : 'bg-emerald-600'
                    }`}
                  />
                )}
                {filterId === 'chef-pick' && (
                  <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
                )}
                <span>{t.menu.filters[filterId]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Menu Ledger */}
      <div
        onPointerMove={handleRowPointerMove}
        onPointerLeave={() => setHoveredItem(null)}
        className="relative"
      >
        {filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <p className="text-base text-[var(--ink-muted)]">{t.menu.emptyState}</p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setActiveFilters([]);
              }}
              className="rounded-full hairline-border px-5 py-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
            >
              {t.menu.resetFilters}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--hairline)]">
            {filteredItems.map((item) => {
              const localized = t.menu.items[item.id];
              const qty = getQuantity(item.id);
              const isExpanded = expandedId === item.id;

              return (
                <div
                  key={item.id}
                  onMouseEnter={() => {
                    if (canHoverPreview) setHoveredItem(item);
                  }}
                  className="group py-5 sm:py-6 transition-colors hover:bg-[var(--bg-elevated)]/30 px-2 sm:px-3 -mx-2 sm:-mx-3 rounded-lg"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    {/* Left: Dietary emblem + Localized Title + Description + Badges */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedId(isExpanded ? null : item.id);
                        }
                      }}
                      className="flex-1 min-w-0 cursor-pointer lg:cursor-default focus:outline-none"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        {/* Veg / Non-Veg Architectural Indicator */}
                        <span
                          title={item.isVeg ? t.menu.filters.veg : t.menu.nonVegLabel}
                          className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${
                            item.isVeg
                              ? 'border-emerald-700/80'
                              : 'border-[var(--accent-primary)]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              item.isVeg ? 'bg-emerald-600' : 'bg-[var(--accent-primary)]'
                            }`}
                          />
                        </span>

                        <h3 className="font-display text-xl sm:text-2xl text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                          {localized.name}
                        </h3>

                        {item.tags.includes('chef-pick') && (
                          <span className="rounded-full bg-[var(--accent-primary)]/12 px-2.5 py-0.5 font-mono-meta text-[10px] uppercase tracking-[0.1em] text-[var(--accent-primary)]">
                            {t.menu.filters['chef-pick']}
                          </span>
                        )}

                        <ChevronDown
                          className={`h-4 w-4 text-[var(--ink-muted)] transition-transform duration-300 lg:hidden ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </div>

                      <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-muted)]">
                        {localized.description}
                      </p>
                    </div>

                    {/* Right: Prep Time + Price + Table Note Stepper */}
                    <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 shrink-0">
                      <div className="flex items-baseline gap-3">
                        <span className="hidden md:inline font-mono-meta text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                          {item.prepMinutes} {t.menu.prepLabel}
                        </span>
                        <span className="font-mono-meta text-base font-medium text-[var(--ink-primary)]">
                          ₹{item.priceInr}
                        </span>
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => addItem(item.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full hairline-border bg-[var(--bg-primary)] px-4 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[#F7F1E8] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{t.menu.addToNote}</span>
                        </button>
                      ) : (
                        <div className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--ink-primary)] px-1.5 text-[var(--bg-primary)]">
                          <button
                            type="button"
                            aria-label={`Remove one ${localized.name}`}
                            onClick={() => decrementItem(item.id)}
                            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--bg-primary)]/15 cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[20px] text-center font-mono-meta text-xs font-semibold">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Add one more ${localized.name}`}
                            onClick={() => addItem(item.id)}
                            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--bg-primary)]/15 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mobile / Touch Expandable Dish Card */}
                  {isExpanded && (
                    <div className="mt-4 lg:hidden">
                      <DishVisualPlate
                        item={item}
                        title={localized.name}
                        tastingNote={localized.tastingNote}
                        tastingLabel={t.menu.tastingLabel}
                        prepLabel={t.menu.prepLabel}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Desktop Cursor-Following Velocity-Skewed Dish Preview */}
        {canHoverPreview && (
          <div
            ref={previewCardRef}
            aria-hidden="true"
            className={`pointer-events-none fixed left-0 top-0 z-30 w-[290px] transition-opacity duration-200 ${
              hoveredItem ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {hoveredItem && (
              <DishVisualPlate
                item={hoveredItem}
                title={t.menu.items[hoveredItem.id].name}
                tastingNote={t.menu.items[hoveredItem.id].tastingNote}
                tastingLabel={t.menu.tastingLabel}
                prepLabel={t.menu.prepLabel}
              />
            )}
          </div>
        )}
      </div>

      {/* Table Shortlist ("Table Note") Summary Bar */}
      <div className="mt-10 rounded-2xl hairline-border bg-[var(--bg-elevated)]/65 p-5 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <h3 className="font-display text-2xl text-[var(--ink-primary)]">
                {t.menu.shortlistTitle}
              </h3>
              {totalCount > 0 && (
                <span className="rounded-full bg-[var(--accent-primary)] px-2.5 py-0.5 font-mono-meta text-[11px] font-medium text-[#F7F1E8]">
                  {totalCount} {t.menu.shortlistCountSuffix}
                </span>
              )}
            </div>
            <p className="text-sm text-[var(--ink-muted)]">
              {totalCount === 0 ? t.menu.shortlistEmpty : t.menu.shortlistSubtitle}
            </p>
          </div>

          {totalCount > 0 && (
            <div className="flex flex-wrap items-center gap-4">
              <div className="text-left sm:text-right">
                <span className="block font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  {t.menu.estimatedTotalLabel}
                </span>
                <span className="font-mono-meta text-xl font-semibold text-[var(--ink-primary)]">
                  ₹{estimatedSubtotal}
                </span>
              </div>

              <button
                type="button"
                onClick={clearAll}
                className="inline-flex h-10 items-center gap-1.5 rounded-full hairline-border px-4 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t.menu.clearNote}</span>
              </button>

              <MagneticButton
                onClick={handleCarry}
                className="h-10 w-full sm:w-auto rounded-full bg-[var(--ink-primary)] px-5 text-xs sm:text-sm font-semibold text-[var(--bg-primary)] cursor-pointer"
              >
                <span>{t.menu.carryToBooking}</span>
                <ArrowUpRight className="h-4 w-4 text-[var(--accent-primary)]" />
              </MagneticButton>
            </div>
          )}
        </div>

        {/* Shortlisted Dish Chips */}
        {entries.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2 pt-4 hairline-t">
            {entries.map(({ item, quantity }) => (
              <div
                key={item.id}
                className="inline-flex items-center gap-2 rounded-full hairline-border bg-[var(--bg-primary)]/90 py-1 pl-3 pr-1.5 text-xs text-[var(--ink-primary)]"
              >
                <span className="font-medium">{t.menu.items[item.id].name}</span>
                <span className="font-mono-meta text-[11px] text-[var(--ink-muted)]">
                  ×{quantity}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${t.menu.items[item.id].name}`}
                  onClick={() => decrementItem(item.id)}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
