import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
}

export function Button({
  variant = 'primary',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'min-h-[44px] w-full rounded-2xl px-4 py-3 text-sm font-semibold transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100 cursor-pointer flex items-center justify-center';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#3DDC97] text-[#0F1115] hover:brightness-105',
    secondary:
      'bg-[#1A1D24] text-[#F5F7FA] border border-white/[0.08] hover:bg-white/[0.05]',
    ghost: 'bg-transparent text-[#8A93A6] hover:text-[#F5F7FA]',
  };

  return (
    <button className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}
