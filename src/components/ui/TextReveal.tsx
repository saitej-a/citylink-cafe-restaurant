import { useEffect, useRef, type ElementType, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useReducedMotion } from '@/hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface TextRevealProps {
  /** Text string or React nodes. Never split into individual characters (Indic-safe). */
  children: ReactNode;
  as?: ElementType;
  className?: string;
  /** 'lines' animates the line block cleanly; 'words' splits only on whitespace so Indic ligatures remain intact. */
  splitBy?: 'lines' | 'words';
  delay?: number;
  duration?: number;
  stagger?: number;
  /** 'mount' animates immediately; 'scroll' triggers via ScrollTrigger. */
  trigger?: 'mount' | 'scroll';
}

/**
 * Script-safe TextReveal primitive.
 * Enforces generous vertical clip padding (py-[0.16em] -my-[0.16em]) so Telugu ottulu
 * and Devanagari matras never clip during vertical reveal transitions.
 */
export function TextReveal({
  children,
  as: Component = 'div',
  className = '',
  splitBy = 'lines',
  delay = 0,
  duration = 0.85,
  stagger = 0.06,
  trigger = 'scroll',
}: TextRevealProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const targets = el.querySelectorAll<HTMLElement>('[data-reveal-unit]');
    if (!targets.length) return;

    if (reducedMotion) {
      gsap.set(targets, { yPercent: 0, opacity: 1 });
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        targets,
        { yPercent: 108, opacity: 0.001 },
        {
          yPercent: 0,
          opacity: 1,
          duration,
          delay,
          stagger,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          ...(trigger === 'scroll'
            ? {
                scrollTrigger: {
                  trigger: el,
                  start: 'top 88%',
                  once: true,
                },
              }
            : {}),
        },
      );
    }, containerRef);

    return () => ctx.revert();
  }, [children, delay, duration, reducedMotion, stagger, trigger]);

  const renderContent = () => {
    if (splitBy === 'words' && typeof children === 'string') {
      const words = children.trim().split(/\s+/);
      return words.map((word, index) => (
        <span
          key={`${word}-${index}`}
          className="inline-block overflow-hidden align-baseline py-[0.16em] -my-[0.16em]"
        >
          <span data-reveal-unit className="inline-block will-change-transform">
            {word}
            {index < words.length - 1 ? '\u00A0' : ''}
          </span>
        </span>
      ));
    }

    return (
      <span className="block overflow-hidden py-[0.16em] -my-[0.16em]">
        <span data-reveal-unit className="block will-change-transform">
          {children}
        </span>
      </span>
    );
  };

  return (
    <Component ref={containerRef} className={className}>
      {renderContent()}
    </Component>
  );
}
