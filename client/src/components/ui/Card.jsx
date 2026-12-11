export function Card({ title, subtitle, action, className = '', bodyClassName = 'p-5', children }) {
  return (
    <section className={`rounded-lg border border-[#E2E8F0] bg-white ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] px-5 py-4">
          <div>
            {title && <h2 className="text-base font-semibold text-[#0F172A]">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-[#475569]">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'default',
  onClick,
}) {
  const toneStyles = {
    default: 'bg-[#F1F5F9] text-[#475569]',
    brand: 'bg-[#EFF6FF] text-[#2563EB]',
    success: 'bg-[#DCFCE7] text-[#15803D]',
    warning: 'bg-[#FEF3C7] text-[#B45309]',
    danger: 'bg-[#FEE2E2] text-[#B91C1C]',
  };

  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left rounded-lg border border-[#E2E8F0] bg-white p-5 ${
        onClick ? 'hover:border-[#CBD5E1] cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            {label}
          </p>
          <p className="mt-2 text-[28px] leading-none font-bold tabular-nums text-[#0F172A]">
            {value}
          </p>
          {subtext && <p className="mt-2 text-xs text-[#64748B]">{subtext}</p>}
        </div>
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
              toneStyles[tone] || toneStyles.default
            }`}
          >
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </div>
        )}
      </div>
    </Wrapper>
  );
}
