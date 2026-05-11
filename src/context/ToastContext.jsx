import { createContext, useContext, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertCircle, CheckCircle, WifiOff, Info } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const toast = useCallback(({ type = 'error', message, duration = 5000 }) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    if (duration > 0) {
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration);
    }
    return id;
  }, []);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  // Graceful fallback — components that call useToast before provider is in tree won't crash
  if (!ctx) return { toast: () => {} };
  return ctx;
}

/* ── Container ── */

function ToastContainer({ toasts, onDismiss }) {
  return (
    <div className="fixed bottom-20 md:bottom-6 inset-x-0 flex flex-col items-center gap-2 z-[200] pointer-events-none px-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => onDismiss(t.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ── Individual toast ── */

const STYLES = {
  error:   { Icon: AlertCircle,   iconCls: 'text-red-400',   borderCls: 'border-red-500/30',   bgCls: 'bg-red-500/10'   },
  success: { Icon: CheckCircle,   iconCls: 'text-green-400', borderCls: 'border-green-500/30', bgCls: 'bg-green-500/10' },
  offline: { Icon: WifiOff,       iconCls: 'text-amber-400', borderCls: 'border-amber-500/30', bgCls: 'bg-amber-500/10' },
  info:    { Icon: Info,          iconCls: 'text-blue-400',  borderCls: 'border-blue-500/30',  bgCls: 'bg-blue-500/10'  },
};

function ToastItem({ toast, onDismiss }) {
  const s = STYLES[toast.type] || STYLES.error;
  const { Icon } = s;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.95 }}
      className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border backdrop-blur-md max-w-sm w-full ${s.borderCls} ${s.bgCls}`}
      style={{ background: 'rgba(10,22,40,0.92)' }}
    >
      <Icon size={16} className={`${s.iconCls} flex-shrink-0`} />
      <span className="text-sm text-slate-200 flex-1 min-w-0">{toast.message}</span>
      <button
        onClick={onDismiss}
        className="text-slate-500 hover:text-white transition-colors flex-shrink-0 ml-1"
      >
        <X size={14} />
      </button>
    </motion.div>
  );
}
