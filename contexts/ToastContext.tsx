import React, { createContext, useContext, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle, Info } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within a ToastProvider");
  return context;
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  }, []);

  const success = useCallback((message: string) => showToast(message, 'success'), [showToast]);
  const error = useCallback((message: string) => showToast(message, 'error'), [showToast]);
  const info = useCallback((message: string) => showToast(message, 'info'), [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, success, error, info }}>
      {children}
      {/* Global Toast Container */}
      <div className="fixed top-20 right-6 z-[100] flex flex-col gap-2 pointer-events-none">
        {toasts.map(t => (
            <div key={t.id} className={`pointer-events-auto w-80 p-3 rounded-md shadow-lg border-l-4 flex items-start gap-3 animate-in slide-in-from-right bg-card text-foreground
                ${t.type === 'success' ? 'border-green-500' : t.type === 'error' ? 'border-destructive' : 'border-blue-500'}`}>
                <div className="mt-0.5">
                    {t.type === 'error' && <AlertCircle className="text-destructive" size={18}/>}
                    {t.type === 'success' && <CheckCircle className="text-green-500" size={18}/>}
                    {t.type === 'info' && <Info className="text-blue-500" size={18}/>}
                </div>
                <div className="text-sm font-medium leading-tight pt-0.5">{t.message}</div>
            </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
