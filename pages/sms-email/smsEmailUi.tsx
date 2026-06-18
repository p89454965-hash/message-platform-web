import React from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  SmsEmailAccountKind,
  SmsEmailChannel,
  SmsEmailRecordStatus,
  SmsEmailProviderChannelType,
  SmsEmailVendorCode,
} from '../../types';

export const statusLabel: Record<SmsEmailRecordStatus, string> = {
  active: '启用',
  disabled: '停用',
};

export const channelLabel: Record<SmsEmailChannel, string> = {
  SMS: '短信',
  EMAIL: '邮件',
};

export const providerChannelTypeLabel: Record<SmsEmailProviderChannelType, string> = {
  SMS: '短信',
  EMAIL: '邮件',
  BOTH: '短信+邮件',
};

export const vendorLabel: Record<SmsEmailVendorCode, string> = {
  ALIYUN: '阿里云',
  TENCENT: '腾讯云',
  ONBUKA: 'Onbuka',
  AOKSEND: 'AokSend',
};

export const accountKindLabel: Record<SmsEmailAccountKind, string> = {
  DOMESTIC_SMS: '国内短信',
  INTL_SMS: '国际短信',
  EMAIL: '邮件',
};

export const StatusBadge: React.FC<{ status: SmsEmailRecordStatus }> = ({ status }) => (
  <span
    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
      status === 'active' ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-100' : 'bg-muted text-muted-foreground'
    }`}
  >
    {statusLabel[status]}
  </span>
);

export const ChannelBadge: React.FC<{ channel: SmsEmailChannel }> = ({ channel }) => (
  <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium bg-accent text-primary ring-1 ring-inset ring-primary/15">
    {channelLabel[channel]}
  </span>
);

export const ProviderChannelBadge: React.FC<{ type: SmsEmailProviderChannelType }> = ({ type }) => (
  <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-100">
    {providerChannelTypeLabel[type]}
  </span>
);

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (p: number) => void;
};

/** 筛选条外层：与白卡边缘留白 + 与表格区分 */
export const smsFilterBarClass = 'border-b border-border px-4 pt-4 pb-3';

/**
 * 筛选区内层：商户运营 / Ant Design 内容区 — 直接铺在卡片白底上，不再套一层带边框阴影的子卡片
 */
export const smsFilterPanelClass = 'min-w-0 w-full';

/** @deprecated 使用 smsFilterPanelClass */
export const smsFilterBarPillClass = smsFilterPanelClass;

/**
 * 筛选控件：对齐 Ant Design Input 默认高度 32px、描边 #d9d9d9、圆角 6px
 */
export const smsFilterControlClass =
  'box-border h-8 rounded-[6px] border border-[#d9d9d9] bg-white px-[11px] text-sm leading-[22px] text-[rgba(0,0,0,0.88)] shadow-none outline-none transition-[border-color,box-shadow] placeholder:text-[rgba(0,0,0,0.25)] hover:border-primary focus:border-primary focus:ring-2 focus:ring-ring/25';

/** 筛选字段上方标签（AntD Form 纵向项：小号深灰字，与控件略紧） */
export const smsFilterFieldLabelClass =
  'text-sm font-normal leading-[22px] text-[rgba(0,0,0,0.88)]';

/**
 * 日期筛选：外层一体描边，输入区与日历按钮同高；圆角与筛选控件一致（6px）。
 */
export const SmsFilterDateInput: React.FC<{
  id: string;
  value: string;
  onValueChange: (next: string) => void;
  disabled?: boolean;
}> = ({ id, value, onValueChange, disabled }) => {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const has = Boolean(value);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el || disabled) return;
    if (typeof el.showPicker === 'function') {
      void Promise.resolve(el.showPicker()).catch(() => {
        el.focus();
        el.click();
      });
      return;
    }
    el.focus();
    el.click();
  };

  const inputInnerClass =
    'h-full w-full min-w-0 border-0 bg-transparent p-0 text-sm leading-[22px] text-[rgba(0,0,0,0.88)] shadow-none outline-none ring-0 ' +
    'focus:ring-0 font-mono tabular-nums [color-scheme:light] [&::-webkit-calendar-picker-indicator]:hidden';

  return (
    <div
      className={
        'flex h-8 w-full min-w-0 items-stretch overflow-hidden rounded-[6px] border border-[#d9d9d9] bg-white ' +
        'shadow-none transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/25'
      }
    >
      <div className="relative min-w-0 flex-1 pl-3 pr-1">
        <input
          ref={inputRef}
          id={id}
          type="date"
          value={value}
          disabled={disabled}
          onChange={e => onValueChange(e.target.value)}
          className={`${inputInnerClass} ${has ? '' : 'text-transparent caret-[rgba(0,0,0,0.88)]'}`}
        />
        {!has && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[rgba(0,0,0,0.25)]">
            年 / 月 / 日
          </span>
        )}
      </div>
      <div className="my-1.5 w-px shrink-0 self-stretch bg-[#d9d9d9]" aria-hidden />
      <button
        type="button"
        disabled={disabled}
        aria-label="选择日期"
        onClick={openPicker}
        className="inline-flex h-full w-9 shrink-0 items-center justify-center border-0 bg-transparent text-[rgba(0,0,0,0.45)] transition-colors hover:bg-black/[0.04] hover:text-[rgba(0,0,0,0.65)] disabled:cursor-not-allowed disabled:hover:bg-transparent"
      >
        <Calendar size={16} strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
};

/** 原生 select + 右侧箭头，贴近 Ant Design Select */
export const SmsFilterSelect: React.FC<React.ComponentProps<'select'>> = ({ className = '', children, ...rest }) => (
  <div className={`relative min-w-0 ${className}`}>
    <select
      {...rest}
      className={`w-full ${smsFilterControlClass} min-w-[120px] cursor-pointer appearance-none pr-9`}
    >
      {children}
    </select>
    <ChevronDown size={16} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[rgba(0,0,0,0.25)]" aria-hidden />
  </div>
);

/** 独立页：整块列表外壳（与 MessageCenter 单卡一致） */
export const smsTableCardClass = 'overflow-hidden rounded-md border border-border bg-card shadow-sm';

/** 表头：与 mos MessageCenter 表格 thead 一致 */
export const smsTableTheadClass = 'sticky top-0 border-b border-border bg-muted';

/** 表头单元格 */
export const smsTableThClass = 'px-4 py-2.5 text-left text-[13px] font-medium text-foreground';

export const smsTableThClassRight = 'px-4 py-2.5 text-right text-[13px] font-medium text-foreground';

export const TablePagination: React.FC<PaginationProps> = ({ page, pageSize, total, onPageChange }) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, totalPages);
  return (
    <div className="flex flex-col gap-2 border-t border-border bg-card px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <p>
        共 <span className="font-medium text-foreground">{total}</span> 条，第{' '}
        <span className="font-medium text-foreground">
          {total === 0 ? 0 : current}
        </span>{' '}
        / {totalPages} 页
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-foreground transition hover:bg-muted disabled:opacity-40"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="inline-flex min-w-[2rem] items-center justify-center rounded-md bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground">
          {total === 0 ? 0 : current}
        </span>
        <button
          type="button"
          disabled={current >= totalPages}
          onClick={() => onPageChange(current + 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-foreground transition hover:bg-muted disabled:opacity-40"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
};
