import type { InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function Input({ label, id, className = '', ...props }: InputProps) {
  const inputId = id || label.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="micro-label block">
        {label}
      </label>
      <input
        id={inputId}
        className={`min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 py-2.5 text-sm text-[#F5F7FA] placeholder:text-[#8A93A6]/60 focus:border-[#3DDC97] focus:outline-none ${className}`}
        {...props}
      />
    </div>
  );
}
