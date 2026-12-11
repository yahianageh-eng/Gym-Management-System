import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-[#2563EB] text-white border-transparent hover:bg-[#1D4ED8] focus-visible:ring-[#2563EB]',
  secondary:
    'bg-white text-[#0F172A] border-[#E2E8F0] hover:bg-[#F8FAFC] focus-visible:ring-[#2563EB]',
  danger:
    'bg-[#B91C1C] text-white border-transparent hover:bg-[#991B1B] focus-visible:ring-[#B91C1C]',
  ghost:
    'bg-transparent text-[#475569] border-transparent hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:ring-[#2563EB]',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-10 px-4 text-sm gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-md border font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}
