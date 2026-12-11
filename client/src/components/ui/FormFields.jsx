export function FormField({ label, htmlFor, required = false, error, helper, children }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-semibold uppercase tracking-wider text-[#475569]"
        >
          {label}
          {required && <span className="ml-0.5 text-[#B91C1C]">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs font-medium text-[#B91C1C]">{error}</p>
      ) : helper ? (
        <p className="text-xs text-[#64748B]">{helper}</p>
      ) : null}
    </div>
  );
}

const baseInputClasses =
  'w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 disabled:bg-[#F1F5F9] disabled:text-[#64748B]';

export function Input({ className = '', error, ...props }) {
  return (
    <input
      className={`${baseInputClasses} h-9 ${
        error ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/20' : ''
      } ${className}`}
      {...props}
    />
  );
}

export function Select({ className = '', error, children, ...props }) {
  return (
    <select
      className={`${baseInputClasses} h-9 ${
        error ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/20' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ className = '', error, rows = 3, ...props }) {
  return (
    <textarea
      rows={rows}
      className={`${baseInputClasses} py-2 ${
        error ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/20' : ''
      } ${className}`}
      {...props}
    />
  );
}
