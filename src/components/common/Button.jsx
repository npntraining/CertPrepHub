import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-primary-600 text-white hover:bg-primary-700 active:bg-primary-800 shadow-sm hover:shadow border border-transparent',
  secondary:
    'bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-400 border border-slate-300 shadow-sm',
  ghost:
    'bg-transparent text-slate-700 hover:bg-slate-100 border border-transparent',
  danger:
    'bg-danger text-white hover:bg-red-700 border border-transparent shadow-sm',
  success:
    'bg-success text-white hover:bg-green-700 border border-transparent shadow-sm',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs gap-1.5 min-h-[34px]',
  md: 'px-4 py-2 text-sm gap-2 min-h-[40px]',
  lg: 'px-5 py-2.5 text-base gap-2 min-h-[44px]',
};

export const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    className = '',
    type = 'button',
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-xl font-semibold transition-all duration-150 active:scale-[0.99] focus-ring disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100 ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
});
