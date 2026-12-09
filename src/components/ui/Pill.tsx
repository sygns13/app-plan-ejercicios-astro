import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type PillActiveVariant = 'teal' | 'coral';

export interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  activeVariant?: PillActiveVariant;
  children: ReactNode;
}

export function Pill({
  active = false,
  activeVariant = 'teal',
  type = 'button',
  className = '',
  children,
  ...rest
}: PillProps) {
  const activeClass =
    activeVariant === 'coral'
      ? 'bg-coral-dark border-coral-dark text-white shadow-sm'
      : 'bg-teal-dark border-teal-dark text-white shadow-sm';

  const inactiveClass = 'bg-bg border-border text-text hover:border-teal-dark hover:text-teal-dark';

  return (
    <button
      type={type}
      aria-pressed={active}
      className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-1.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${active ? activeClass : inactiveClass} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
