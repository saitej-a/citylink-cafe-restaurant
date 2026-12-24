import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono-meta text-[10px] uppercase tracking-[0.12em] transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-[var(--ink-primary)] text-[var(--bg-primary)]',
        accent: 'bg-[var(--accent-primary)]/14 text-[var(--accent-primary)]',
        solidAccent: 'bg-[var(--accent-primary)] text-[#F7F1E8]',
        outline: 'hairline-border bg-[var(--bg-elevated)]/60 text-[var(--ink-muted)]',
      },
    },
    defaultVariants: {
      variant: 'outline',
    },
  },
);

export interface BadgeProps
  extends ComponentProps<'span'>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { badgeVariants };
