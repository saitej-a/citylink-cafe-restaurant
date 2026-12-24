import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Minus, Plus, X } from 'lucide-react';
import { CITYLINK_CONFIG } from '@/data/citylink';
import { useLanguage } from '@/i18n';
import { useTableShortlist } from '@/context/TableShortlistContext';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

interface ReservationDrawerProps {
  open: boolean;
  onClose: () => void;
}

const TIME_SLOTS = [
  '09:30 AM',
  '11:30 AM',
  '01:30 PM',
  '04:30 PM',
  '07:00 PM',
  '08:30 PM',
  '09:45 PM',
] as const;

function getTodayIstDateString(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function ReservationDrawer({ open, onClose }: ReservationDrawerProps) {
  const { t } = useLanguage();
  const { entries, estimatedSubtotal, addItem, decrementItem, clearAll } = useTableShortlist();
  const { lenis } = useSmoothScroll();

  const [guestName, setGuestName] = useState('');
  const [date, setDate] = useState(getTodayIstDateString);
  const [timeSlot, setTimeSlot] = useState<string>('07:00 PM');
  const [partySize, setPartySize] = useState<number>(4);
  const [seating, setSeating] = useState<'indoor' | 'outdoor'>('outdoor');
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    lenis?.stop();
    return () => {
      lenis?.start();
    };
  }, [open, lenis]);

  const whatsappMessage = useMemo(() => {
    const lines: string[] = [
      t.reservation.greetingLine,
      '',
      `Venue: ${CITYLINK_CONFIG.brand.nameEn} (${CITYLINK_CONFIG.location.colony}, ${CITYLINK_CONFIG.location.city})`,
      `Guest: ${guestName.trim() || 'Walk-in / Café Guest'}`,
      `Date: ${date}`,
      `Time: ${timeSlot}`,
      `Party: ${partySize} guests`,
      `Seating: ${seating === 'outdoor' ? 'Outdoor Courtyard' : 'Indoor Café'}`,
    ];

    if (entries.length > 0) {
      lines.push('');
      lines.push('Table Note (Pre-shortlisted dishes):');
      for (const { item, quantity } of entries) {
        lines.push(`- ${item.titleEn} x${quantity} (₹${item.priceInr * quantity})`);
      }
      lines.push(`Estimated Subtotal: ₹${estimatedSubtotal}`);
    }

    if (notes.trim()) {
      lines.push('');
      lines.push(`Note: ${notes.trim()}`);
    }

    lines.push('');
    lines.push(t.reservation.closingLine);
    return lines.join('\n');
  }, [
    date,
    entries,
    estimatedSubtotal,
    guestName,
    notes,
    partySize,
    seating,
    t.reservation.closingLine,
    t.reservation.greetingLine,
    timeSlot,
  ]);

  const whatsappUrl = `https://wa.me/${CITYLINK_CONFIG.contact.whatsappDigits}?text=${encodeURIComponent(
    whatsappMessage,
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored if clipboard permissions restricted
    }
  };

  return (
    <Sheet open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <SheetContent>
        <SheetHeader>
          <div>
            <SheetTitle>{t.reservation.drawerTitle}</SheetTitle>
            <SheetDescription>{t.reservation.drawerSubtitle}</SheetDescription>
          </div>
          <SheetClose asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={t.reservation.closeAria}
              className="h-11 w-11 shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </SheetClose>
        </SheetHeader>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-7 space-y-6">
          {/* Guest Name */}
          <label className="block space-y-2">
            <span className="block font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              {t.reservation.guestNameLabel}
            </span>
            <Input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder={t.reservation.guestNamePlaceholder}
            />
          </label>

          {/* Date + Party Size */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-2">
              <span className="block font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                {t.reservation.dateLabel}
              </span>
              <Input
                type="date"
                value={date}
                min={getTodayIstDateString()}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>

            <div className="space-y-2">
              <span className="block font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                {t.reservation.partySizeLabel}
              </span>
              <div className="flex h-[42px] items-center justify-between rounded-xl hairline-border bg-[var(--bg-elevated)]/55 px-3">
                <button
                  type="button"
                  aria-label="Decrease guests"
                  onClick={() => setPartySize((p) => Math.max(1, p - 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-full hairline-border bg-[var(--bg-primary)] cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono-meta text-sm font-semibold">{partySize}</span>
                <button
                  type="button"
                  aria-label="Increase guests"
                  onClick={() => setPartySize((p) => Math.min(20, p + 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-full hairline-border bg-[var(--bg-primary)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Time Slot */}
          <div className="space-y-2">
            <span className="block font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              {t.reservation.timeLabel}
            </span>
            <div className="flex flex-wrap gap-2">
              {TIME_SLOTS.map((slot) => {
                const active = timeSlot === slot;
                return (
                  <Button
                    key={slot}
                    variant={active ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setTimeSlot(slot)}
                    className="font-mono-meta text-xs"
                  >
                    {slot}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Indoor / Outdoor Seating */}
          <div className="space-y-2">
            <span className="block font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              {t.reservation.seatingLabel}
            </span>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'indoor' as const, label: t.reservation.seatingIndoor },
                { id: 'outdoor' as const, label: t.reservation.seatingOutdoor },
              ].map((opt) => {
                const active = seating === opt.id;
                return (
                  <Button
                    key={opt.id}
                    variant={active ? 'accent' : 'outline'}
                    onClick={() => setSeating(opt.id)}
                    className="rounded-xl py-2.5 text-xs sm:text-sm"
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Attached Table Shortlist */}
          <div className="rounded-xl hairline-border bg-[var(--bg-elevated)]/55 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                {t.reservation.shortlistSectionTitle}
              </span>
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="font-mono-meta text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  {t.menu.clearNote}
                </button>
              )}
            </div>

            {entries.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">{t.reservation.shortlistEmptyHint}</p>
            ) : (
              <div className="space-y-2">
                {entries.map(({ item, quantity }) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <span className="truncate font-medium">{t.menu.items[item.id].name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => decrementItem(item.id)}
                        className="flex h-6 w-6 items-center justify-center rounded-full hairline-border bg-[var(--bg-primary)] cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-4 text-center font-mono-meta text-xs">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => addItem(item.id)}
                        className="flex h-6 w-6 items-center justify-center rounded-full hairline-border bg-[var(--bg-primary)] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[46px] text-right font-mono-meta text-xs text-[var(--ink-muted)]">
                        ₹{item.priceInr * quantity}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 hairline-t text-xs font-semibold">
                  <span>{t.menu.estimatedTotalLabel}</span>
                  <span className="font-mono-meta">₹{estimatedSubtotal}</span>
                </div>
              </div>
            )}
          </div>

          {/* Optional Note */}
          <label className="block space-y-2">
            <span className="block font-mono-meta text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              {t.reservation.notesLabel}
            </span>
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.reservation.notesPlaceholder}
            />
          </label>

          {/* Staff-Readable WhatsApp Preview */}
          <div className="space-y-2">
            <span className="block font-mono-meta text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              {t.reservation.messagePreviewTitle}
            </span>
            <pre className="whitespace-pre-wrap rounded-xl hairline-border bg-[var(--bg-elevated)]/45 p-3.5 font-mono-meta text-[11px] leading-relaxed text-[var(--ink-muted)]">
              {whatsappMessage}
            </pre>
          </div>
        </div>

        {/* Sticky Drawer Actions */}
        <div className="space-y-2.5 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7 hairline-t bg-[var(--bg-primary)]">
          <p className="text-[11px] text-[var(--ink-muted)]">{t.reservation.whatsappNotice}</p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Button asChild variant="accent" size="lg" className="flex-1 text-xs sm:text-sm">
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                <span>{t.reservation.whatsappCta}</span>
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>

            <Button
              variant="outline"
              size="lg"
              onClick={handleCopy}
              className="text-xs sm:text-sm"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  <span>{t.reservation.copiedFeedback}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>{t.reservation.copyCta}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
