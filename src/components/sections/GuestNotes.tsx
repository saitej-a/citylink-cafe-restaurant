import { Star } from 'lucide-react';
import { CITYLINK_CONFIG } from '@/data/citylink';
import { useLanguage } from '@/i18n';
import { TextReveal } from '@/components/ui/TextReveal';

export function GuestNotes() {
  const { lang, t } = useLanguage();

  return (
    <section
      className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24 hairline-t"
      aria-labelledby="guest-notes-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-10 hairline-b">
        <span
          id="guest-notes-heading"
          className="font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]"
        >
          {t.guestNotes.sectionEyebrow}
        </span>

        <div className="inline-flex items-center gap-2 rounded-full hairline-border bg-[var(--bg-elevated)]/70 px-4 py-1.5">
          <Star className="h-3.5 w-3.5 fill-[var(--accent-primary)] text-[var(--accent-primary)]" />
          <span className="font-mono-meta text-xs font-semibold text-[var(--ink-primary)]">
            {CITYLINK_CONFIG.brand.rating}★
          </span>
          <span className="text-xs text-[var(--ink-muted)]">{t.guestNotes.ratingSummary}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[var(--hairline)] lg:grid-cols-3 lg:divide-y-0 lg:divide-x">
        {t.guestNotes.quotes.map((entry, idx) => (
          <blockquote
            key={`${lang}-${entry.id}`}
            className={`flex flex-col justify-between py-8 lg:py-10 ${
              idx === 0 ? 'lg:pr-9' : idx === 1 ? 'lg:px-9' : 'lg:pl-9'
            }`}
          >
            <div className="space-y-4">
              <span className="block font-mono-meta text-[10.5px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                0{idx + 1}
              </span>
              <TextReveal
                as="p"
                className="font-display text-[clamp(1.35rem,2.1vw,1.8rem)] text-[var(--ink-primary)]"
              >
                “{entry.quote}”
              </TextReveal>
            </div>

            <footer className="mt-8 pt-4 hairline-t flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--ink-primary)]">{entry.author}</span>
              <span className="text-[var(--ink-muted)]">{entry.context}</span>
            </footer>
          </blockquote>
        ))}
      </div>
    </section>
  );
}
