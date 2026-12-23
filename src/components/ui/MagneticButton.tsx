import {
  useEffect,
  useRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import gsap from 'gsap';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface BaseProps {
  children: ReactNode;
  className?: string;
  strength?: number;
  cursorLabel?: string;
}

type ButtonVariant = BaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & {
    href?: undefined;
  };

type AnchorVariant = BaseProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children' | 'className'> & {
    href: string;
  };

export type MagneticButtonProps = ButtonVariant | AnchorVariant;

export function MagneticButton(props: MagneticButtonProps) {
  const { children, className = '', strength = 0.28, cursorLabel, ...rest } = props;
  const wrapperRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLSpanElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const el = wrapperRef.current;
    const inner = innerRef.current;
    if (!el || !inner || reducedMotion) return;
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
      return;
    }

    const xTo = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3.out' });
    const innerXTo = gsap.quickTo(inner, 'x', { duration: 0.45, ease: 'power3.out' });
    const innerYTo = gsap.quickTo(inner, 'y', { duration: 0.45, ease: 'power3.out' });

    const handleMove = (event: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const relX = event.clientX - (rect.left + rect.width / 2);
      const relY = event.clientY - (rect.top + rect.height / 2);
      xTo(relX * strength);
      yTo(relY * strength);
      innerXTo(relX * (strength * 0.45));
      innerYTo(relY * (strength * 0.45));
    };

    const handleLeave = () => {
      xTo(0);
      yTo(0);
      innerXTo(0);
      innerYTo(0);
    };

    el.addEventListener('mousemove', handleMove);
    el.addEventListener('mouseleave', handleLeave);

    return () => {
      el.removeEventListener('mousemove', handleMove);
      el.removeEventListener('mouseleave', handleLeave);
      gsap.set([el, inner], { clearProps: 'transform' });
    };
  }, [reducedMotion, strength]);

  const sharedDataAttrs = {
    'data-cursor': 'interactive',
    ...(cursorLabel ? { 'data-cursor-label': cursorLabel } : {}),
  };

  if ('href' in props && props.href !== undefined) {
    const { href, ...anchorProps } = rest as Omit<AnchorVariant, keyof BaseProps>;
    return (
      <a
        ref={(node) => {
          wrapperRef.current = node;
        }}
        href={href}
        className={`inline-flex items-center justify-center will-change-transform ${className}`}
        {...sharedDataAttrs}
        {...anchorProps}
      >
        <span ref={innerRef} className="inline-flex items-center justify-center gap-2">
          {children}
        </span>
      </a>
    );
  }

  const buttonProps = rest as Omit<ButtonVariant, keyof BaseProps>;
  return (
    <button
      ref={(node) => {
        wrapperRef.current = node;
      }}
      type={buttonProps.type ?? 'button'}
      className={`inline-flex items-center justify-center will-change-transform ${className}`}
      {...sharedDataAttrs}
      {...buttonProps}
    >
      <span ref={innerRef} className="inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
}
