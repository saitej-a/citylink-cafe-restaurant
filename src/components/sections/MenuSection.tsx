import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Clock, Minus, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  MENU_CATEGORY_ORDER,
  MENU_FILTER_ORDER,
  MENU_ITEMS,
  type MenuItemConfig,
} from '@/data/citylink';
import { useLanguage, type MenuCategoryId, type MenuFilterId } from '@/i18n';
import { useTableShortlist } from '@/context/TableShortlistContext';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { TextReveal } from '@/components/ui/TextReveal';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface MenuSectionProps {
  onCarryToBooking?: () => void;
}

export function MenuSection({ onCarryToBooking }: MenuSectionProps) {
  const { lang, t } = useLanguage();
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
  const [inspectedItem, setInspectedItem] = useState<MenuItemConfig>(MENU_ITEMS[0]);

  const tabButtonRefs = useRef<Partial<Record<MenuCategoryId, HTMLButtonElement | null>>>({});
  const tabIndicatorRef = useRef<HTMLSpanElement | null>(null);

  // Sync sliding category tab underline on category, language, or viewport changes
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

  // Keep 3D Tasting Stage aligned when changing category tabs
  const handleCategoryChange = (nextCategory: string) => {
    const cat = nextCategory as MenuCategoryId;
    setActiveCategory(cat);
    if (cat !== 'all') {
      const firstInCat = MENU_ITEMS.find((m) => m.category === cat);
      if (firstInCat) setInspectedItem(firstInCat);
    }
  };

  const activeStageItem = useMemo(() => {
    if (filteredItems.length === 0) return inspectedItem;
    if (activeCategory !== 'all' && inspectedItem.category !== activeCategory) {
      return filteredItems[0];
    }
    return inspectedItem;
  }, [activeCategory, filteredItems, inspectedItem]);

  const stageLocalized = t.menu.items[activeStageItem.id];
  const stageQty = getQuantity(activeStageItem.id);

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

      {/* Category Tabs (shadcn Tabs) + Dietary Filters */}
      <Tabs value={activeCategory} onValueChange={handleCategoryChange}>
        <div className="flex flex-col gap-4 py-6 lg:flex-row lg:items-center lg:justify-between hairline-b">
          <div className="relative overflow-x-auto no-scrollbar touch-pan-x pb-1">
            <TabsList aria-label={t.nav.menu}>
              <span
                ref={tabIndicatorRef}
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[var(--accent-primary)] transition-[transform,width] duration-300 ease-out"
              />
              {MENU_CATEGORY_ORDER.map((catId) => (
                <TabsTrigger
                  key={catId}
                  value={catId}
                  ref={(node) => {
                    tabButtonRefs.current[catId] = node;
                  }}
                >
                  {t.menu.categories[catId]}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {/* Dietary Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {MENU_FILTER_ORDER.map((filterId) => {
              const active = activeFilters.includes(filterId);
              return (
                <Button
                  key={filterId}
                  variant={active ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={active}
                  onClick={() => toggleFilter(filterId)}
                  className="text-xs"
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
                </Button>
              );
            })}
          </div>
        </div>
      </Tabs>

      {/* Asymmetric Split: Interactive 3D Dish Tasting Stage (Left) + Menu Ledger (Right) */}
      <div className="grid grid-cols-1 gap-8 pt-8 lg:grid-cols-12 lg:gap-10">
        {/* Live Tasting Stage */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-[92px] overflow-hidden rounded-2xl hairline-border bg-[var(--bg-elevated)]/78 backdrop-blur-sm">
            <div className="relative aspect-[4/3.1] sm:aspect-[16/10] lg:aspect-[4/3.75] w-full overflow-hidden touch-pan-y">
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-3.5 sm:px-5 sm:pt-4 font-mono-meta text-[10px] uppercase tracking-[0.13em]">
                <Badge variant="outline" className="bg-[var(--bg-primary)]/90 text-[var(--ink-primary)] backdrop-blur-sm">
                  {t.menu.categories[activeStageItem.category]}
                </Badge>
                <span className="rounded-full bg-[#14110F]/70 px-2.5 py-0.5 text-[#F2EAE0] backdrop-blur-sm">
                  Google Maps
                </span>
              </div>

              {activeStageItem.photoUrl && (
                <img
                  key={activeStageItem.id}
                  src={activeStageItem.photoUrl}
                  alt={stageLocalized.name}
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="h-full w-full object-cover transition-transform duration-500"
                />
              )}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to bottom, rgba(20,17,15,0.28) 0%, transparent 40%, rgba(20,17,15,0.35) 100%)',
                }}
              />
            </div>

            <div className="space-y-3 p-5 sm:p-6 hairline-t bg-[var(--bg-primary)]/70">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="block font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                    {t.menu.tastingLabel}
                  </span>
                  <h3 className="mt-0.5 font-display text-2xl text-[var(--ink-primary)]">
                    {stageLocalized.name}
                  </h3>
                </div>
                <span className="font-mono-meta text-lg font-semibold text-[var(--ink-primary)] shrink-0">
                  ₹{activeStageItem.priceInr}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
                {stageLocalized.tastingNote}
              </p>

              <div className="flex items-center justify-between gap-3 pt-2 hairline-t">
                <span className="inline-flex items-center gap-1.5 font-mono-meta text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  {activeStageItem.prepMinutes} {t.menu.prepLabel}
                </span>

                {stageQty === 0 ? (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => addItem(activeStageItem.id)}
                    className="text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t.menu.addToNote}</span>
                  </Button>
                ) : (
                  <div className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--ink-primary)] px-1.5 text-[var(--bg-primary)]">
                    <button
                      type="button"
                      aria-label={`Remove one ${stageLocalized.name}`}
                      onClick={() => decrementItem(activeStageItem.id)}
                      className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--bg-primary)]/15 cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[18px] text-center font-mono-meta text-xs font-semibold">
                      {stageQty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Add one more ${stageLocalized.name}`}
                      onClick={() => addItem(activeStageItem.id)}
                      className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--bg-primary)]/15 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Menu Ledger */}
        <div className="lg:col-span-7">
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 py-16 text-center rounded-2xl hairline-border bg-[var(--bg-elevated)]/30">
              <p className="text-base text-[var(--ink-muted)]">{t.menu.emptyState}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveCategory('all');
                  setActiveFilters([]);
                }}
              >
                {t.menu.resetFilters}
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--hairline)]">
              {filteredItems.map((item) => {
                const localized = t.menu.items[item.id];
                const qty = getQuantity(item.id);
                const isExpanded = expandedId === item.id;
                const isInspected = activeStageItem.id === item.id;

                return (
                  <div
                    key={item.id}
                    onMouseEnter={() => setInspectedItem(item)}
                    className={`group py-5 transition-colors px-3 -mx-3 rounded-xl ${
                      isInspected
                        ? 'bg-[var(--bg-elevated)]/45'
                        : 'hover:bg-[var(--bg-elevated)]/30'
                    }`}
                  >
                    <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
                      {/* Left: Dietary emblem + Localized Title + Description + Badges */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        onClick={() => {
                          setInspectedItem(item);
                          setExpandedId(isExpanded ? null : item.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setInspectedItem(item);
                            setExpandedId(isExpanded ? null : item.id);
                          }
                        }}
                        className="flex-1 min-w-0 cursor-pointer focus:outline-none"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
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
                            <Badge variant="accent">{t.menu.filters['chef-pick']}</Badge>
                          )}

                          <ChevronDown
                            className={`h-4 w-4 text-[var(--ink-muted)] transition-transform duration-300 lg:hidden ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>

                        <p className="mt-1.5 max-w-xl text-sm text-[var(--ink-muted)]">
                          {localized.description}
                        </p>
                      </div>

                      {/* Right: Prep Time + Price + Table Note Stepper */}
                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <div className="flex items-baseline gap-2.5">
                          <span className="hidden md:inline font-mono-meta text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                            {item.prepMinutes} {t.menu.prepLabel}
                          </span>
                          <span className="font-mono-meta text-base font-medium text-[var(--ink-primary)]">
                            ₹{item.priceInr}
                          </span>
                        </div>

                        {qty === 0 ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setInspectedItem(item);
                              addItem(item.id);
                            }}
                            className="h-9 px-4 text-xs font-semibold hover:bg-[var(--accent-primary)] hover:text-[#F7F1E8] hover:border-[var(--accent-primary)]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>{t.menu.addToNote}</span>
                          </Button>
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

                    {/* Mobile / Touch Expandable Tasting Note */}
                    {isExpanded && (
                      <div className="mt-3 rounded-xl hairline-border bg-[var(--bg-elevated)]/55 p-3.5 text-xs space-y-1 lg:hidden">
                        <span className="block font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                          {t.menu.tastingLabel} · {item.prepMinutes} {t.menu.prepLabel}
                        </span>
                        <p className="text-[var(--ink-muted)]">{localized.tastingNote}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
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
                <Badge variant="solidAccent">
                  {totalCount} {t.menu.shortlistCountSuffix}
                </Badge>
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

              <Button
                variant="outline"
                onClick={clearAll}
                className="h-10 px-4 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t.menu.clearNote}</span>
              </Button>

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
