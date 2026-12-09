import type { HTMLAttributes, ReactNode } from 'react';

export type CardAccent = 'none' | 'navy' | 'teal' | 'sky' | 'muted' | 'coral';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  accent?: CardAccent;
  padded?: boolean;
  children: ReactNode;
}

const accentClasses: Record<CardAccent, string> = {
  none: '',
  navy: 'border-l-[5px] border-l-navy',
  teal: 'border-l-[5px] border-l-teal',
  sky: 'border-l-[5px] border-l-[#0284C7]',
  muted: 'border-l-[5px] border-l-slate-400',
  coral: 'border-l-[5px] border-l-coral',
};

export function Card({
  accent = 'none',
  padded = true,
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`bg-card border-border rounded-[var(--radius-card)] border-[1.5px] shadow-[0_2px_8px_rgba(15,23,42,0.04)] ${accentClasses[accent]} ${padded ? 'p-4 sm:p-5' : ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
