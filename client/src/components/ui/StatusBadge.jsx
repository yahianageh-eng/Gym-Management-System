const STATUS_MAP = {
  Active: 'bg-[#DCFCE7] text-[#15803D]',
  Completed: 'bg-[#DCFCE7] text-[#15803D]',
  Paid: 'bg-[#DCFCE7] text-[#15803D]',
  'Expiring Soon': 'bg-[#FEF3C7] text-[#B45309]',
  'Partially Paid': 'bg-[#FEF3C7] text-[#B45309]',
  Expired: 'bg-[#FEE2E2] text-[#B91C1C]',
  Cancelled: 'bg-[#FEE2E2] text-[#B91C1C]',
  Voided: 'bg-[#FEE2E2] text-[#B91C1C]',
  Unpaid: 'bg-[#FEE2E2] text-[#B91C1C]',
  Inactive: 'bg-[#F1F5F9] text-[#475569]',
  Ended: 'bg-[#F1F5F9] text-[#475569]',
  Refunded: 'bg-[#F1F5F9] text-[#475569]',
  Admin: 'bg-[#DBEAFE] text-[#1D4ED8]',
  Staff: 'bg-[#F1F5F9] text-[#475569]',
};

export function StatusBadge({ status, label, className = '' }) {
  const style = STATUS_MAP[status] || 'bg-[#F1F5F9] text-[#475569]';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${style} ${className}`}
    >
      {label || status}
    </span>
  );
}
