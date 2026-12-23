import { ArrowUpRight, Clock, MapPin, Phone } from 'lucide-react';
import { AMENITY_ORDER, CITYLINK_CONFIG, isVenueOpenNow } from '@/data/citylink';
import { useLanguage } from '@/i18n';
import { useTableShortlist } from '@/context/TableShortlistContext';
import { TextReveal } from '@/components/ui/TextReveal';
import { MagneticButton } from '@/components/ui/MagneticButton';

interface VisitAndBookProps {
  onOpenReservation: () => void;
}

export function VisitAndBook({ onOpenReservation }: VisitAndBookProps) {
  const { lang, t } = useLanguage();
  const { totalCount } = useTableShortlist();
  const isOpen = isVenueOpenNow();

  return (
    <section
      id="visit-book"
      className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28 hairline-t"
      aria-labelledby="visit-section-heading"
    >
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-14">
        {/* Left: Editorial Heading + Location & Amenities */}
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-3">
            <span className="block font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              {t.visit.sectionEyebrow}
            </span>
            <TextReveal
              key={`visit-h-${lang}`}
              as="h2"
              className="font-display text-[clamp(2.1rem,4.2vw,3.6rem)] text-[var(--ink-primary)]"
            >
              <span id="visit-section-heading">{t.visit.sectionHeading}</span>
            </TextReveal>
            <p className="max-w-xl text-sm sm:text-base text-[var(--ink-muted)]">
              {t.visit.sectionSubcopy}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 hairline-t">
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-mono-meta text-[10.5px] uppercase tracking-[0.13em] text-[var(--ink-muted)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>{t.visit.addressLabel}</span>
              </div>
              <p className="text-sm sm:text-base font-medium text-[var(--ink-primary)]">
                {t.common.karimnagarAddress}
              </p>
              <p className="font-mono-meta text-xs text-[var(--ink-muted)]">
                {CITYLINK_CONFIG.location.coordinatesLabel}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 font-mono-meta text-[10.5px] uppercase tracking-[0.13em] text-[var(--ink-muted)]">
                <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>{t.visit.hoursTitle}</span>
              </div>
              <p className="text-sm sm:text-base font-medium text-[var(--ink-primary)]">
                {t.status.hoursLabel}
              </p>
              <div className="inline-flex items-center gap-2 font-mono-meta text-xs text-[var(--ink-muted)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isOpen ? 'bg-emerald-600' : 'bg-[var(--accent-primary)]'
                  }`}
                />
                <span>{isOpen ? t.status.openNow : t.status.closedNow}</span>
              </div>
            </div>
          </div>

          {/* Amenity Pills */}
          <div className="space-y-3 pt-2">
            <span className="block font-mono-meta text-[10.5px] uppercase tracking-[0.13em] text-[var(--ink-muted)]">
              {t.visit.amenitiesTitle}
            </span>
            <div className="flex flex-wrap gap-2.5">
              {AMENITY_ORDER.map((amenityId) => (
                <span
                  key={amenityId}
                  className="rounded-full hairline-border bg-[var(--bg-elevated)]/65 px-4 py-2 text-xs sm:text-sm font-medium text-[var(--ink-primary)]"
                >
                  {t.visit.amenities[amenityId]}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Direct Booking & Directions Architectural Card */}
        <div className="lg:col-span-5">
          <div className="flex h-full flex-col justify-between rounded-2xl hairline-border bg-[var(--bg-elevated)]/60 p-6 sm:p-8 space-y-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                <span>{CITYLINK_CONFIG.location.colony}</span>
                <span>{CITYLINK_CONFIG.brand.rating}★</span>
              </div>

              <h3 className="font-display text-3xl text-[var(--ink-primary)]">
                {t.reservation.drawerTitle}
              </h3>
              <p className="text-sm text-[var(--ink-muted)]">{t.reservation.drawerSubtitle}</p>

              {totalCount > 0 && (
                <div className="rounded-xl hairline-border bg-[var(--bg-primary)]/85 px-4 py-3 text-xs font-medium text-[var(--accent-primary)]">
                  {totalCount} {t.menu.shortlistCountSuffix} · {t.visit.shortlistReadyHint}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <MagneticButton
                onClick={onOpenReservation}
                className="w-full rounded-full bg-[var(--accent-primary)] px-6 py-4 text-sm font-semibold text-[#F7F1E8] cursor-pointer"
              >
                <span>{t.visit.reserveCta}</span>
                <ArrowUpRight className="h-4 w-4" />
              </MagneticButton>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href={CITYLINK_CONFIG.location.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full hairline-border bg-[var(--bg-primary)] px-4 py-3 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)]"
                >
                  <span>{t.visit.directionsCta}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                </a>

                <div className="inline-flex items-center justify-center gap-2 rounded-full hairline-border bg-[var(--bg-primary)]/60 px-4 py-3 font-mono-meta text-xs text-[var(--ink-muted)]">
                  <Phone className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>{CITYLINK_CONFIG.contact.phoneDisplay}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
