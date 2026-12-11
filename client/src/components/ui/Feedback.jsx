import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
      <p className="mt-2.5 text-sm text-[#475569]">{message}</p>
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title = 'No records found',
  description = 'Try adjusting your search or filter criteria.',
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B]">
        <Icon className="h-5 w-5" strokeWidth={1.75} />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#475569]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorAlert({ message, details }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-sm text-[#B91C1C]"
    >
      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
      <div className="space-y-1">
        <p className="font-medium">{message}</p>
        {Array.isArray(details) && details.length > 0 && (
          <ul className="list-disc pl-4 text-xs space-y-0.5">
            {details.map((d, idx) => (
              <li key={idx}>
                {d.field ? <span className="font-semibold">{d.field}: </span> : null}
                {d.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
