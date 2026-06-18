import React, { createContext, useContext, useState, ReactNode } from 'react';
import { AlertTriangle, Info, CheckCircle, X } from 'lucide-react';

interface DialogOptions {
  title?: string;
  message: string | ReactNode;
  type?: 'danger' | 'info' | 'warning';
  confirmText?: string;
  cancelText?: string;
}

interface DialogContextType {
  showConfirm: (options: DialogOptions) => Promise<boolean>;
}

const DialogContext = createContext<DialogContextType | undefined>(undefined);

export const DialogProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<DialogOptions>({ message: '' });
  const [resolvePromise, setResolvePromise] = useState<(value: boolean) => void>(() => {});

  const showConfirm = (opts: DialogOptions): Promise<boolean> => {
    setOptions(opts);
    setIsOpen(true);
    return new Promise((resolve) => {
      setResolvePromise(() => resolve);
    });
  };

  const handleConfirm = () => {
    setIsOpen(false);
    resolvePromise(true);
  };

  const handleCancel = () => {
    setIsOpen(false);
    resolvePromise(false);
  };

  return (
    <DialogContext.Provider value={{ showConfirm }}>
      {children}
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 animate-in fade-in duration-200">
          <div className="rounded-lg border border-border bg-card w-full max-w-md p-6 transform transition-all scale-100 animate-in zoom-in-95 duration-200">
             <div className="flex items-start gap-4">
                 <div className={`shrink-0 rounded-lg p-2.5 ${
                   options.type === 'danger' ? 'bg-red-100 text-red-600' :
                   options.type === 'warning' ? 'bg-amber-100 text-amber-600' :
                   'bg-accent text-primary'
                 }`}>
                     {options.type === 'danger' ? <AlertTriangle size={24}/> : <Info size={24}/>}
                 </div>
                 <div className="flex-1">
                     <h3 className="text-lg font-semibold text-foreground mb-2">{options.title || '确认操作'}</h3>
                     <div className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">{options.message}</div>
                 </div>
             </div>

             <div className="mt-6 flex justify-end gap-3">
                 <button
                    onClick={handleCancel}
                    className="rounded-md border border-border bg-muted px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted transition-colors"
                 >
                     {options.cancelText || '取消'}
                 </button>
                 <button
                    onClick={handleConfirm}
                    className={`rounded-md px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors ${
                        options.type === 'danger'
                            ? 'bg-destructive hover:bg-destructive/90'
                            : options.type === 'warning'
                            ? 'bg-amber-500 hover:bg-amber-600'
                            : 'bg-primary hover:bg-primary/90'
                    }`}
                 >
                     {options.confirmText || '确定'}
                 </button>
             </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
};

export const useDialog = () => {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return context;
};
