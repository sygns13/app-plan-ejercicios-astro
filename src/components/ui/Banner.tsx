import type { HTMLAttributes, ReactNode } from 'react';

export type BannerVariant = 'warning' | 'info' | 'success' | 'error';

export interface BannerProps extends HTMLAttributes<HTMLDivElement> {
  variant?: BannerVariant;
  title?: string;
  children: ReactNode;
}

const variantClasses: Record<BannerVariant, string> = {
  warning: 'border-l-coral bg-[#FFF7ED] text-[#7C2D12]',
  info: 'border-l-[#0284C7] bg-[#F0F9FF] text-[#0C4A6E]',
  success: 'border-l-teal bg-[#F0FDFA] text-[#115E59]',
  error: 'border-l-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]',
};

export function Banner({
  variant = 'warning',
  title,
  role,
  className = '',
  children,
  ...rest
}: BannerProps) {
  const computedRole = role ?? (variant === 'error' ? 'alert' : 'note');

  return (
    <div
      role={computedRole}
      className={`rounded-[10px] border-l-4 px-4 py-3.5 text-sm leading-relaxed ${variantClasses[variant]} ${className}`.trim()}
      {...rest}
    >
      {title && <strong className="mr-1 font-extrabold">{title}</strong>}
      {children}
    </div>
  );
}
