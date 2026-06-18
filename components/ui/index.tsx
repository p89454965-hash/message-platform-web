import React, { useState, useRef, useEffect } from 'react';
import { X, Save, AlertTriangle, Inbox } from 'lucide-react';

// ============ Button ============
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md';
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon,
  children,
  className = '',
  ...props
}) => {
  const baseClass = 'inline-flex items-center justify-center gap-1.5 rounded font-medium transition-colors disabled:opacity-50';
  const sizeClass = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm';
  const variantClass = {
    primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
    danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
    ghost: 'text-muted-foreground hover:bg-accent',
    outline: 'border border-border text-muted-foreground hover:bg-accent',
  }[variant];

  return (
    <button className={`${baseClass} ${sizeClass} ${variantClass} ${className}`} {...props}>
      {icon}
      {children}
    </button>
  );
};

// ============ IconButton ============
interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'danger' | 'primary';
  size?: 'sm' | 'md';
  children: React.ReactNode;
}

export const IconButton: React.FC<IconButtonProps> = ({
  variant = 'default',
  size = 'sm',
  children,
  className = '',
  ...props
}) => {
  const sizeClass = size === 'sm' ? 'p-1.5' : 'p-2';
  const variantClass = {
    default: 'text-primary hover:bg-accent',
    danger: 'text-destructive hover:bg-destructive/10',
    primary: 'text-primary hover:bg-accent',
  }[variant];

  return (
    <button className={`rounded transition-colors ${sizeClass} ${variantClass} ${className}`} {...props}>
      {children}
    </button>
  );
};

// ============ PageHeader ============
interface PageHeaderProps {
  icon?: React.ReactNode;
  title: string;
  iconColor?: string;
  action?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ icon, title, iconColor = 'text-primary', action }) => (
  <div className="flex justify-between items-center mb-4">
    <h1 className="text-lg font-bold flex items-center gap-2 text-foreground">
      {icon && <span className={iconColor}>{icon}</span>}
      {title}
    </h1>
    {action}
  </div>
);

// ============ Card ============
interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, className = '' }) => (
  <div className={`bg-card rounded-lg shadow-sm border border-border overflow-hidden ${className}`}>
    {children}
  </div>
);

// ============ DataTable ============
interface Column<T> {
  key: string;
  header: string;
  width?: string;
  align?: 'left' | 'center' | 'right';
  render?: (item: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyField: keyof T;
  emptyText?: string;
}

export function DataTable<T>({ columns, data, keyField, emptyText = '暂无数据' }: DataTableProps<T>) {
  return (
    <table className="min-w-full text-left">
      <thead className="bg-muted border-b border-border text-sm text-muted-foreground font-semibold">
        <tr>
          {columns.map(col => (
            <th
              key={col.key}
              className={`px-4 py-2.5 ${col.width || ''} ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''}`}
            >
              {col.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border text-sm">
        {data.length === 0 ? (
          <tr>
            <td colSpan={columns.length}>
              <EmptyState text={emptyText} />
            </td>
          </tr>
        ) : (
          data.map(item => (
            <tr key={String(item[keyField])} className="hover:bg-muted transition-colors">
              {columns.map(col => (
                <td
                  key={col.key}
                  className={`px-4 py-2.5 ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''}`}
                >
                  {col.render ? col.render(item) : String((item as any)[col.key] ?? '')}
                </td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

// ============ Modal ============
interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, size = 'sm', children, footer }) => {
  if (!isOpen) return null;

  const sizeClass = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
  }[size];

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-overlay-in">
      <div className={`rounded-lg border border-border bg-card shadow-lg w-full ${sizeClass} animate-modal-in`}>
        <div className="flex justify-between items-center px-4 py-3 border-b border-border">
          <h3 className="font-semibold text-foreground">{title}</h3>
          <button onClick={onClose} className="p-1 hover:bg-accent rounded transition-colors">
            <X size={18} className="text-muted-foreground" />
          </button>
        </div>
        <div className="p-4">{children}</div>
        {footer && (
          <div className="px-4 py-3 border-t border-border flex justify-end gap-2">{footer}</div>
        )}
      </div>
    </div>
  );
};

// ============ FormField ============
interface FormFieldProps {
  label: string;
  hint?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({ label, hint, children }) => (
  <div>
    <label className="block text-xs font-medium text-muted-foreground mb-1">
      {label}
      {hint && <span className="text-muted-foreground font-normal ml-1">({hint})</span>}
    </label>
    {children}
  </div>
);

// ============ Input ============
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean;
}

export const Input: React.FC<InputProps> = ({ mono, className = '', ...props }) => (
  <input
    className={`w-full px-3 py-2 border border-input rounded text-sm outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-ring disabled:bg-muted ${mono ? 'font-mono' : ''} ${className}`}
    {...props}
  />
);

// ============ Tag ============
interface TagProps {
  variant?: 'purple' | 'green' | 'amber' | 'gray' | 'indigo' | 'pink';
  children: React.ReactNode;
  className?: string;
}

export const Tag: React.FC<TagProps> = ({ variant = 'gray', children, className = '' }) => {
  const variantClass = {
    purple: 'bg-purple-50 text-purple-700 border border-purple-100',
    green: 'bg-green-50 text-green-700 border border-green-100',
    amber: 'bg-amber-50 text-amber-700 border border-amber-100',
    gray: 'bg-muted text-muted-foreground',
    indigo: 'bg-indigo-50 text-indigo-700 border border-indigo-100',
    pink: 'bg-pink-50 text-pink-700 border border-pink-100',
  }[variant];

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${variantClass} ${className}`}>
      {children}
    </span>
  );
};

// ============ MonoText ============
interface MonoTextProps {
  children: React.ReactNode;
  className?: string;
}

export const MonoText: React.FC<MonoTextProps> = ({ children, className = '' }) => (
  <span className={`font-mono text-xs text-muted-foreground ${className}`}>{children}</span>
);

// ============ EmptyState ============
interface EmptyStateProps {
  text?: string;
  subText?: string;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ text = '暂无数据', subText, icon }) => (
  <div className="px-4 py-12 text-center text-muted-foreground">
    <div className="mb-3 flex justify-center">
      {icon || <Inbox size={40} strokeWidth={1.2} className="text-muted-foreground/40" />}
    </div>
    <p className="text-sm">{text}</p>
    {subText && <p className="mt-1 text-xs text-muted-foreground/60">{subText}</p>}
  </div>
);

// ============ Skeleton ============
interface SkeletonProps {
  className?: string;
  width?: string;
  height?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = '', width, height }) => (
  <div
    className={`animate-pulse rounded bg-muted-foreground/10 ${className}`}
    style={{ width, height }}
  />
);

// ============ TableSkeleton ============
interface TableSkeletonProps {
  columns: number;
  rows?: number;
}

export const TableSkeleton: React.FC<TableSkeletonProps> = ({ columns, rows = 5 }) => (
  <>
    {Array.from({ length: rows }).map((_, rowIdx) => (
      <tr key={rowIdx} className="border-b border-border">
        {Array.from({ length: columns }).map((_, colIdx) => (
          <td key={colIdx} className="px-4 py-2.5">
            <Skeleton className="h-4" width={colIdx === 0 ? '60%' : colIdx === columns - 1 ? '40%' : '75%'} />
          </td>
        ))}
      </tr>
    ))}
  </>
);

// ============ Popconfirm ============
interface PopconfirmProps {
  title: string;
  description?: string;
  onConfirm: () => void;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'default';
  children: React.ReactElement;
}

export const Popconfirm: React.FC<PopconfirmProps> = ({
  title,
  description,
  onConfirm,
  onCancel,
  confirmText = '确定',
  cancelText = '取消',
  variant = 'default',
  children,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<'top' | 'bottom'>('top');

  useEffect(() => {
    if (!open) return;
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setPosition(rect.top > 200 ? 'top' : 'bottom');
    }
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const iconColor = variant === 'danger' ? 'text-destructive' : variant === 'warning' ? 'text-amber-500' : 'text-primary';
  const btnClass = variant === 'danger'
    ? 'bg-destructive text-white hover:bg-destructive/90'
    : 'bg-primary text-white hover:bg-primary/90';

  return (
    <div ref={ref} className="relative inline-block">
      <div ref={triggerRef} onClick={() => setOpen(true)}>
        {children}
      </div>
      {open && (
        <div className={`absolute z-50 w-64 rounded-lg border border-border bg-card p-4 shadow-lg animate-slide-up ${
          position === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
        } right-0`}>
          <div className={`absolute right-4 h-2 w-2 rotate-45 border border-border bg-card ${
            position === 'top'
              ? 'bottom-[-5px] border-t-0 border-l-0'
              : 'top-[-5px] border-b-0 border-r-0'
          }`} />
          <div className="flex gap-2">
            <AlertTriangle size={16} className={`mt-0.5 shrink-0 ${iconColor}`} />
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{title}</p>
              {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              onClick={() => { setOpen(false); onCancel?.(); }}
              className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              {cancelText}
            </button>
            <button
              onClick={() => { setOpen(false); onConfirm(); }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${btnClass}`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
