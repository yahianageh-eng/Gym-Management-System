import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const STYLES = {
  success: {
    container: 'border-[#BBF7D0] bg-white text-[#0F172A]',
    icon: CheckCircle2,
    iconColor: 'text-[#15803D]',
  },
  error: {
    container: 'border-[#FECACA] bg-white text-[#0F172A]',
    icon: AlertCircle,
    iconColor: 'text-[#B91C1C]',
  },
  warning: {
    container: 'border-[#FDE68A] bg-white text-[#0F172A]',
    icon: AlertTriangle,
    iconColor: 'text-[#B45309]',
  },
  info: {
    container: 'border-[#BFDBFE] bg-white text-[#0F172A]',
    icon: Info,
    iconColor: 'text-[#2563EB]',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'success') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => dismiss(id), 4000);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => {
          const cfg = STYLES[toast.type] || STYLES.info;
          const Icon = cfg.icon;
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 shadow-md ${cfg.container}`}
            >
              <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${cfg.iconColor}`} />
              <p className="text-sm font-medium flex-1">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="text-[#94A3B8] hover:text-[#475569] cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
