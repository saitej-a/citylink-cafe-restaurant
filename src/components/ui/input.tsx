import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'w-full rounded-xl hairline-border bg-[var(--bg-elevated)]/55 px-4 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/70 transition-colors focus:border-[var(--accent-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
