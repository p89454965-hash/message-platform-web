import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, ChevronRight, RotateCw, Search } from 'lucide-react';
import { Site, SmsEmailChannel, SmsEmailSendRecord, SmsEmailVendorCode } from '../../types';
import { useToast } from '../../contexts/ToastContext';
import { httpClient } from '../../services/httpClient';
import { siteService } from '../../services/siteService';
import {
  coerceOptionNumber,
  extractSupplierCodeFromOption,
  getOptionDisplayLabel,
  messageAccountApi,
  messageTypeToKind,
  parseMessageAccountFormOptions,
  type LabelValueOption,
} from '../../services/messageAccountApi';
import { accountKindLabel, vendorLabel } from './smsEmailUi';

const PAGE_SIZE = 10;

type TipRect = { left: number; top: number; maxW: number; transform?: string };

type TableHoverPlacement = 'right' | 'below';

const TIP_GAP = 6;
const TIP_MAX_WIDTH = 28 * 16;
const TIP_MIN_WIDTH = 160;

/** 贴在锚点下方；空间不足时贴上方（translateY(-100%)） */
function computeTableHoverRectBelow(anchor: DOMRect, estimateHeight = 120): TipRect {
  const pad = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxW = Math.min(TIP_MAX_WIDTH, Math.max(anchor.width, TIP_MIN_WIDTH), vw - 2 * pad);
  const left = Math.max(pad, Math.min(anchor.left, vw - maxW - pad));

  const spaceBelow = vh - pad - anchor.bottom;
  const spaceAbove = anchor.top - pad;
  const placeBelow = spaceBelow >= estimateHeight || spaceBelow >= spaceAbove;

  if (placeBelow) {
    return { left, top: anchor.bottom + TIP_GAP, maxW };
  }
  return { left, top: anchor.top - TIP_GAP, maxW, transform: 'translateY(-100%)' };
}

/** 优先贴在锚点右侧；空间不足时贴左侧（translateX(-100%) 右对齐锚点左缘） */
function computeTableHoverRectRight(anchor: DOMRect, estimateHeight = 96): TipRect {
  const pad = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const spaceRight = vw - pad - anchor.right;
  const spaceLeft = anchor.left - pad;
  const placeRight = spaceRight >= TIP_MIN_WIDTH || spaceRight >= spaceLeft;

  let left: number;
  let transform: string | undefined;
  let maxW: number;

  if (placeRight) {
    left = anchor.right + TIP_GAP;
    maxW = Math.min(TIP_MAX_WIDTH, Math.max(TIP_MIN_WIDTH, spaceRight));
  } else {
    left = anchor.left - TIP_GAP;
    maxW = Math.min(TIP_MAX_WIDTH, Math.max(TIP_MIN_WIDTH, spaceLeft));
    transform = 'translateX(-100%)';
  }

  const maxTop = Math.max(pad, vh - pad - estimateHeight);
  const top = Math.max(pad, Math.min(anchor.top, maxTop));

  return { left, top, maxW, transform };
}

function computeTableHoverRect(
  anchor: DOMRect,
  estimateHeight: number,
  placement: TableHoverPlacement,
): TipRect {
  return placement === 'below'
    ? computeTableHoverRectBelow(anchor, estimateHeight)
    : computeTableHoverRectRight(anchor, estimateHeight);
}

const tipPortalStyle = (rect: TipRect): React.CSSProperties => ({
  left: rect.left,
  top: rect.top,
  maxWidth: rect.maxW,
  transform: rect.transform,
});

/**
 * 截断单元格悬停展示全文：浮层挂在 document.body，避免表格外层 overflow 裁剪。
 * `always`：不检测是否溢出（多行会员信息、发送内容等）。
 */
function TableHoverTip({
  tip,
  always = false,
  placement = 'right',
  className,
  children,
}: {
  tip: string;
  always?: boolean;
  placement?: TableHoverPlacement;
  className?: string;
  children: React.ReactNode;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<TipRect | null>(null);

  const open = useCallback(() => {
    const m = measureRef.current;
    if (!m) return;
    const raw = tip.trim();
    if (!raw || raw === '—' || raw === '-') return;
    if (!always) {
      const overflowX = m.scrollWidth > m.clientWidth + 1;
      const overflowY = m.scrollHeight > m.clientHeight + 1;
      if (!overflowX && !overflowY) return;
    }
    const estH = placement === 'below' ? 120 : 40;
    setRect(computeTableHoverRect(m.getBoundingClientRect(), estH, placement));
  }, [tip, always, placement]);

  const close = useCallback(() => setRect(null), []);

  useEffect(() => {
    if (!rect) return;
    const onHide = () => setRect(null);
    window.addEventListener('scroll', onHide, true);
    window.addEventListener('resize', onHide);
    return () => {
      window.removeEventListener('scroll', onHide, true);
      window.removeEventListener('resize', onHide);
    };
  }, [rect]);

  return (
    <>
      <div className={className} onMouseEnter={open} onMouseLeave={close}>
        <div ref={measureRef} className="min-w-0 truncate">
          {children}
        </div>
      </div>
      {rect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-[300] max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground shadow-lg"
            style={tipPortalStyle(rect)}
          >
            {tip}
          </div>,
          document.body
        )}
    </>
  );
}

/** 多行块：悬停展示 tip，内部不做单行 truncate */
function TableHoverBlock({
  tip,
  className,
  children,
}: {
  tip: string;
  className?: string;
  children: React.ReactNode;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<TipRect | null>(null);

  const open = useCallback(() => {
    const m = measureRef.current;
    if (!m) return;
    const raw = tip.trim();
    if (!raw || raw === '—' || raw === '-') return;
    setRect(computeTableHoverRect(m.getBoundingClientRect(), 100, 'right'));
  }, [tip]);

  const close = useCallback(() => setRect(null), []);

  useEffect(() => {
    if (!rect) return;
    const onHide = () => setRect(null);
    window.addEventListener('scroll', onHide, true);
    window.addEventListener('resize', onHide);
    return () => {
      window.removeEventListener('scroll', onHide, true);
      window.removeEventListener('resize', onHide);
    };
  }, [rect]);

  return (
    <>
      <div className={className} onMouseEnter={open} onMouseLeave={close}>
        <div ref={measureRef} className="min-w-0">
          {children}
        </div>
      </div>
      {rect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-[300] max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground shadow-lg"
            style={tipPortalStyle(rect)}
          >
            {tip}
          </div>,
          document.body
        )}
    </>
  );
}

/** 与后端一致：userKeywordType 取值 id、mobile、email、username */
type UserKeywordType = 'username' | 'id' | 'mobile' | 'email';

const USER_KEYWORD_TYPE_OPTIONS: { value: UserKeywordType; label: string }[] = [
  { value: 'username', label: '会员账号' },
  { value: 'id', label: '会员ID' },
  { value: 'mobile', label: '手机号' },
  { value: 'email', label: '邮箱' },
];

/** /options 为空时的兜底：与接口 messageType 一致（1 国内短信、2 国际短信、3 邮件） */
const FALLBACK_MESSAGE_TYPE_OPTIONS: LabelValueOption[] = [
  { label: accountKindLabel.DOMESTIC_SMS, value: 1 },
  { label: accountKindLabel.INTL_SMS, value: 2 },
  { label: accountKindLabel.EMAIL, value: 3 },
];

const FALLBACK_SUPPLIER_OPTIONS: LabelValueOption[] = [
  { label: '阿里云', value: 'aliyun' },
  { label: '腾讯云', value: 'tencent' },
];

/** 与 mos `SmsEmailSendRecord` 一致：datetime-local 选完强制分钟为 00 */
function fixDatetimeLocalMinutesTo00(value: string): string {
  if (!value) return '';
  const m = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}):\d{2}$/);
  if (m) return `${m[1]}:00`;
  return value;
}

function datetimeLocalToApiStart(isoLocal: string): string {
  const fixed = fixDatetimeLocalMinutesTo00(isoLocal);
  if (!fixed) return '';
  const d = new Date(fixed);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  return `${y}-${mo}-${da} ${h}:00:00`;
}

function datetimeLocalToApiEnd(isoLocal: string): string {
  const fixed = fixDatetimeLocalMinutesTo00(isoLocal);
  if (!fixed) return '';
  const d = new Date(fixed);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  return `${y}-${mo}-${da} ${h}:00:00`;
}

type SendRecordFilterForm = {
  userKeywordType: UserKeywordType;
  userKeyword: string;
  /** 「全部」或 /options messageTypes 的数字字符串 */
  messageType: 'ALL' | string;
  /** 「全部」或 /options suppliers 解析出的 supplierCode（小写） */
  supplierCode: 'ALL' | string;
  status: 'ALL' | 'success' | 'failed' | 'pending';
  site: string;
  dateFrom: string;
  dateTo: string;
};

const emptySendRecordFilters: SendRecordFilterForm = {
  userKeywordType: 'username',
  userKeyword: '',
  messageType: 'ALL',
  supplierCode: 'ALL',
  status: 'ALL',
  site: 'ALL',
  dateFrom: '',
  dateTo: '',
};

type PageResult<T> = {
  items: T[];
  total: number;
};

type RawSendRecord = Record<string, any>;

function normalizePageResult<T = any>(raw: any): PageResult<T> {
  const root = raw?.data ?? raw?.result ?? raw;
  const items: T[] =
    (root?.content as T[]) ??
    (root?.items as T[]) ??
    (root?.records as T[]) ??
    (root?.list as T[]) ??
    (root?.rows as T[]) ??
    [];
  const total: number =
    Number(
      root?.total_elements ??
      root?.total ??
      root?.count ??
      root?.totalCount ??
      root?.pagination?.total ??
      items.length
    ) || 0;
  return { items, total };
}

function toChannel(v: any): SmsEmailChannel {
  const s = String(v ?? '').toUpperCase();
  if (s.includes('EMAIL')) return 'EMAIL';
  return 'SMS';
}

function toVendor(v: any): SmsEmailVendorCode {
  const s = String(v ?? '').toUpperCase();
  if (s.includes('TENCENT')) return 'TENCENT';
  return 'ALIYUN';
}

function toStatus(v: any): SmsEmailSendRecord['status'] {
  const s = String(v ?? '').toLowerCase();
  if (s === 'success' || s === 'succeeded' || s === '1' || s === 'true') return 'success';
  if (s === 'failed' || s === 'fail' || s === '2' || s === 'false') return 'failed';
  return 'pending';
}

/** 发送类型是否为邮件：仅依据接口字段，不用 recipient（手机与邮箱可能同时有值） */
function isEmailMessageType(v: any): boolean {
  if (v === 3 || v === '3') return true;
  const s = String(v ?? '').toLowerCase();
  return s.includes('email');
}

/** 列表「发送类型」列：1 国内短信、2 国际短信、3 邮件；其余按文案 / channel 兜底 */
function sendTypeDisplayLabel(messageTypeField: unknown): string {
  const n = Number(messageTypeField);
  if (Number.isFinite(n) && (n === 1 || n === 2 || n === 3)) {
    return accountKindLabel[messageTypeToKind(n)];
  }
  if (isEmailMessageType(messageTypeField)) return accountKindLabel.EMAIL;
  const s = String(messageTypeField ?? '').toUpperCase();
  if (s.includes('INTL') || s.includes('INTERNATIONAL') || s.includes('国际'))
    return accountKindLabel.INTL_SMS;
  if (s.includes('DOMESTIC') || s.includes('国内')) return accountKindLabel.DOMESTIC_SMS;
  if (toChannel(messageTypeField) === 'EMAIL') return accountKindLabel.EMAIL;
  return accountKindLabel.DOMESTIC_SMS;
}

function sendTypeFilterOptionLabel(n: number, opt: LabelValueOption): string {
  if (n === 1 || n === 2 || n === 3) return accountKindLabel[messageTypeToKind(n)];
  return getOptionDisplayLabel(opt) || String(n);
}

/** mos 列表发送时间：yyyy-MM-dd HH:mm:ss（本地解析） */
function formatSendTimeMos(iso: string): string {
  const raw = String(iso ?? '').trim();
  if (!raw) return '-';
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    const s = String(d.getSeconds()).padStart(2, '0');
    return `${y}-${mo}-${day} ${h}:${m}:${s}`;
  }
  const s = raw.slice(0, 19).replace('T', ' ');
  return s || '-';
}

function toSendRecord(raw: RawSendRecord, idx: number): SmsEmailSendRecord {
  const sentAt =
    raw.sendTime ?? raw.sentAt ?? raw.updatedTime ?? raw.updatedAt ?? raw.createdTime ?? raw.createdAt ?? '';

  /** 会员账户：接口 username（兼容旧字段，不从 recipient 推断） */
  const memberAccount = String(
    raw.username ?? raw.memberAccount ?? raw.loginName ?? raw.memberName ?? raw.userName ?? ''
  ).trim();
  /** 会员用户 ID：接口 userId（勿用 raw.id，多为发送记录主键） */
  const memberId = String(raw.userId ?? raw.memberId ?? raw.uid ?? '').trim();

  const phoneFromField = raw.mobile ?? raw.phone ?? raw.phoneNo;
  const emailFromField = raw.email ?? raw.mail;
  const phoneMask = String(phoneFromField ?? '').trim() || '—';
  const emailMask = String(emailFromField ?? '').trim() || '—';

  /** 发送站点列：仅用接口 appId（不依赖 siteName / 运营站点列表） */
  const sendSite = String(raw.appId ?? '').trim() || '—';

  const memberAccountDisplay = memberAccount || '—';

  const messageTypeField = raw.messageType ?? raw.channel;
  const channel: SmsEmailChannel = isEmailMessageType(messageTypeField)
    ? 'EMAIL'
    : toChannel(messageTypeField);
  const sendTypeLabel = sendTypeDisplayLabel(messageTypeField);

  const vendor = toVendor(
    raw.supplierCode ?? raw.vendor ?? raw.vendorCode ?? raw.supplierName
  );

  const sceneLabel =
    String(raw.sceneName ?? '').trim() ||
    String(raw.sceneCode ?? '').trim() ||
    '—';

  const accName = String(raw.accountName ?? '').trim();
  const accId = raw.accountId;
  const accountLabel =
    accName ||
    (accId != null && String(accId).trim() !== '' ? String(accId) : '') ||
    '—';

  return {
    id: String(raw.id ?? raw.recordId ?? raw.sendRecordId ?? `${idx}`),
    memberAccount: memberAccountDisplay,
    memberId: memberId || '—',
    phoneMask,
    emailMask,
    sendSite,
    scenarioName: sceneLabel,
    accountName: accountLabel,
    providerDisplay:
      String(raw.supplierName ?? raw.providerName ?? '').trim() || vendorLabel[vendor],
    vendor,
    channel,
    sendTypeLabel,
    content: String(raw.content ?? raw.templateContent ?? ''),
    status: toStatus(raw.sendStatus ?? raw.status ?? raw.result ?? raw.success),
    sentAt: String(sentAt || ''),
  };
}

const MOS_NATIVE_CONTROL =
  'rounded-md border border-border bg-card px-3 py-1.5 text-sm text-foreground outline-none transition-colors focus:border-border focus:ring-2 focus:ring-border/70';

const statusConfig: Record<
  SmsEmailSendRecord['status'],
  { text: string; className: string }
> = {
  pending: { text: '发送中', className: 'bg-blue-50 text-blue-700 ring-blue-200' },
  success: { text: '成功', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  failed: { text: '发送失败', className: 'bg-red-50 text-red-700 ring-red-200' },
};

const statusDefault = { text: '--', className: 'bg-zinc-100 text-zinc-700 ring-zinc-200' };

/** 对齐 mos `SmsEmailSendRecord` 页面 */
export const SmsEmailSendRecords: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { showToast } = useToast();
  const [rows, setRows] = useState<SmsEmailSendRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [messageTypeOptions, setMessageTypeOptions] = useState<LabelValueOption[]>([]);
  const [supplierOptions, setSupplierOptions] = useState<LabelValueOption[]>([]);
  const [page, setPage] = useState(1);

  const [filterDraft, setFilterDraft] = useState<SendRecordFilterForm>(() => ({ ...emptySendRecordFilters }));
  const [filterApplied, setFilterApplied] = useState<SendRecordFilterForm>(() => ({ ...emptySendRecordFilters }));

  const patchDraft = (patch: Partial<SendRecordFilterForm>) => {
    setFilterDraft(prev => ({ ...prev, ...patch }));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await siteService.getAllSites();
        if (!cancelled) setSites(Array.isArray(list) ? list : []);
      } catch {
        if (!cancelled) setSites([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const json = await messageAccountApi.options();
        if (cancelled) return;
        const o = parseMessageAccountFormOptions(json);
        setMessageTypeOptions(o.messageTypes);
        setSupplierOptions(o.suppliers);
      } catch {
        if (!cancelled) {
          setMessageTypeOptions([]);
          setSupplierOptions([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setLoadError(null);

      try {
        const payload: Record<string, any> = {
          page: Math.max(0, page - 1),
          size: PAGE_SIZE,
        };

        const userKw = filterApplied.userKeyword.trim();
        if (userKw) {
          payload.userKeywordType = filterApplied.userKeywordType;
          payload.userKeyword = userKw;
        }
        if (filterApplied.messageType !== 'ALL') {
          const n = Number(filterApplied.messageType);
          if (Number.isFinite(n)) payload.messageType = n;
        }
        if (filterApplied.supplierCode !== 'ALL' && filterApplied.supplierCode.trim()) {
          payload.supplierCode = filterApplied.supplierCode.trim().toLowerCase();
        }
        if (filterApplied.status !== 'ALL')
          payload.sendStatus =
            filterApplied.status === 'success' ? 1 : filterApplied.status === 'failed' ? 2 : 0;
        if (filterApplied.site !== 'ALL') payload.appId = filterApplied.site;

        const from = datetimeLocalToApiStart(filterApplied.dateFrom);
        const to = datetimeLocalToApiEnd(filterApplied.dateTo);
        if (from) payload.startTime = from;
        if (to) payload.endTime = to;

        const res = await httpClient('/api/pos-message-send-record/page', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(text || `请求失败 (${res.status})`);
        }
        const json = await res.json();
        const { items, total: totalCount } = normalizePageResult<RawSendRecord>(json);

        if (cancelled) return;
        setRows(items.map((raw, i) => toSendRecord(raw, i)));
        setTotal(totalCount);
      } catch (e) {
        if (cancelled) return;
        setRows([]);
        setTotal(0);
        setLoadError(e instanceof Error ? e.message : '加载失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [page, filterApplied]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageNumbers = useMemo(() => {
    const currentPage = page;
    const maxVisible = 5;
    let start = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    let end = Math.min(totalPages, start + maxVisible - 1);
    if (end - start < maxVisible - 1) {
      start = Math.max(1, end - maxVisible + 1);
    }
    const arr: number[] = [];
    for (let i = start; i <= end; i++) arr.push(i);
    return arr;
  }, [page, totalPages]);

  const messageTypesForSelect = useMemo(
    () => (messageTypeOptions.length > 0 ? messageTypeOptions : FALLBACK_MESSAGE_TYPE_OPTIONS),
    [messageTypeOptions]
  );

  const suppliersForSelect = useMemo(
    () => (supplierOptions.length > 0 ? supplierOptions : FALLBACK_SUPPLIER_OPTIONS),
    [supplierOptions]
  );

  const applyFiltersAndSearch = () => {
    const { dateFrom, dateTo } = filterDraft;
    if (dateFrom && dateTo) {
      const start = new Date(fixDatetimeLocalMinutesTo00(dateFrom)).getTime();
      const end = new Date(fixDatetimeLocalMinutesTo00(dateTo)).getTime();
      if (start > end) {
        showToast('开始时间不能晚于结束时间！', 'error');
        return;
      }
    }
    setFilterApplied({ ...filterDraft });
    setPage(1);
  };

  const mosFieldLabel = 'mb-1 block text-xs font-medium text-muted-foreground';

  const dash = (v: string) => (v === '—' || v.trim() === '' ? '-' : v);

  const resetFilters = () => {
    setFilterDraft({ ...emptySendRecordFilters });
    setFilterApplied({ ...emptySendRecordFilters });
    setPage(1);
  };

  const renderStatusBadge = (s: SmsEmailSendRecord['status']) => {
    const current = statusConfig[s] ?? statusDefault;
    return (
      <span
        className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ring-1 ring-inset ${current.className}`}
      >
        {current.text}
      </span>
    );
  };

  const mosTh =
    'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300';

  const filterCardClass =
    'mb-4 flex flex-col gap-3 rounded-md border border-border bg-card p-3 shadow-sm';

  const filterSection = (
    <div className={filterCardClass}>
      <div className="flex min-w-0 flex-wrap items-end gap-3">
        {/* 与 mos 一致：类型约 95px + 关键词约 180px，避免 flex-1 撑满导致整行折成三行 */}
        <div className="w-[272px] shrink-0">
          <label htmlFor="sms-rec-user-keyword-type" className={mosFieldLabel}>
            会员查询方式
          </label>
          <div
            className={
              'flex min-h-[38px] w-full items-stretch overflow-hidden rounded-md border border-border bg-card ' +
              'transition-[box-shadow] focus-within:border-border focus-within:ring-2 focus-within:ring-border/70'
            }
          >
            <div className="relative w-[95px] shrink-0 border-r border-border">
              <select
                id="sms-rec-user-keyword-type"
                aria-label="会员查询字段"
                value={filterDraft.userKeywordType}
                onChange={e =>
                  patchDraft({
                    userKeywordType: e.target.value as UserKeywordType,
                    userKeyword: '',
                  })
                }
                className="h-full w-full min-w-0 cursor-pointer appearance-none border-0 bg-transparent py-1.5 pl-2 pr-7 text-sm text-foreground outline-none"
              >
                {USER_KEYWORD_TYPE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
            </div>
            <input
              id="sms-rec-user-keyword"
              className="min-w-0 flex-1 border-0 bg-transparent px-2 py-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground"
              value={filterDraft.userKeyword}
              onChange={e => patchDraft({ userKeyword: e.target.value })}
              placeholder="请输入"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="w-[130px] shrink-0">
          <label htmlFor="sms-rec-supplier" className={mosFieldLabel}>
            供应商
          </label>
          <select
            id="sms-rec-supplier"
            className={`w-full ${MOS_NATIVE_CONTROL}`}
            value={filterDraft.supplierCode}
            onChange={e => {
              patchDraft({ supplierCode: e.target.value as 'ALL' | string });
            }}
          >
            <option value="ALL">全部</option>
            {suppliersForSelect.map((opt, i) => {
              const code = extractSupplierCodeFromOption(opt);
              if (!code) return null;
              return (
                <option key={`sc-${code}-${i}`} value={code}>
                  {getOptionDisplayLabel(opt) || code}
                </option>
              );
            })}
          </select>
        </div>

        <div className="w-[120px] shrink-0">
          <label htmlFor="sms-rec-message-type" className={mosFieldLabel}>
            发送类型
          </label>
          <select
            id="sms-rec-message-type"
            className={`w-full ${MOS_NATIVE_CONTROL}`}
            value={filterDraft.messageType}
            onChange={e => {
              patchDraft({ messageType: e.target.value as 'ALL' | string });
            }}
          >
            <option value="ALL">全部</option>
            {messageTypesForSelect.map((opt, i) => {
              const n = coerceOptionNumber(opt.value);
              if (n === undefined) return null;
              return (
                <option key={`mt-${n}-${i}`} value={String(n)}>
                  {sendTypeFilterOptionLabel(n, opt)}
                </option>
              );
            })}
          </select>
        </div>

        <div className="w-[120px] shrink-0">
          <label htmlFor="sms-rec-status" className={mosFieldLabel}>
            发送状态
          </label>
          <select
            id="sms-rec-status"
            className={`w-full ${MOS_NATIVE_CONTROL}`}
            value={filterDraft.status}
            onChange={e => {
              patchDraft({ status: e.target.value as SendRecordFilterForm['status'] });
            }}
          >
            <option value="ALL">全部</option>
            <option value="pending">发送中</option>
            <option value="success">成功</option>
            <option value="failed">发送失败</option>
          </select>
        </div>

        <div className="w-[140px] shrink-0">
          <label htmlFor="sms-rec-site" className={mosFieldLabel}>
            发送站点
          </label>
          <select
            id="sms-rec-site"
            className={`w-full ${MOS_NATIVE_CONTROL}`}
            value={filterDraft.site}
            onChange={e => {
              patchDraft({ site: e.target.value });
            }}
          >
            <option value="ALL">全部</option>
            {sites
              .filter(s => Boolean(s?.appId))
              .map(s => (
                <option key={s.appId} value={s.appId}>
                  {s.name || s.appId}
                </option>
              ))}
          </select>
        </div>

        {/* mos：开始/结束时间同一 flex 块，避免只占半行把「结束时间」挤到下一行 */}
        <div className="flex min-w-[300px] max-w-[360px] shrink-0 gap-3">
          <div className="min-w-0 flex-1">
            <label htmlFor="sms-rec-from" className={mosFieldLabel}>
              开始时间
            </label>
            <input
              id="sms-rec-from"
              type="datetime-local"
              step={3600}
              className={`w-full min-w-0 ${MOS_NATIVE_CONTROL}`}
              value={filterDraft.dateFrom}
              onChange={e => {
                const v = e.target.value;
                patchDraft({ dateFrom: v ? fixDatetimeLocalMinutesTo00(v) : '' });
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor="sms-rec-to" className={mosFieldLabel}>
              结束时间
            </label>
            <input
              id="sms-rec-to"
              type="datetime-local"
              step={3600}
              className={`w-full min-w-0 ${MOS_NATIVE_CONTROL}`}
              value={filterDraft.dateTo}
              onChange={e => {
                const v = e.target.value;
                patchDraft({ dateTo: v ? fixDatetimeLocalMinutesTo00(v) : '' });
              }}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={applyFiltersAndSearch}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary/90"
        >
          <Search size={14} strokeWidth={2} aria-hidden />
          查询
        </button>
        <button
          type="button"
          onClick={resetFilters}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
        >
          <RotateCw size={14} strokeWidth={2} aria-hidden />
          重置
        </button>
      </div>
    </div>
  );

  const listBody =
    loading ? (
      <div className="p-6 text-sm text-muted-foreground">加载中...</div>
    ) : rows.length === 0 ? (
      <div className="bg-muted/50 py-12 text-center text-muted-foreground">
        <p className="text-sm">{loadError ? `加载失败：${loadError}` : '暂无匹配数据'}</p>
      </div>
    ) : (
      <table className="w-full min-w-[960px] table-fixed border-collapse">
        <thead className="sticky top-0 z-[1] bg-zinc-100 dark:bg-zinc-800">
          <tr>
            <th className={`${mosTh} min-w-0 w-[24%]`}>会员信息</th>
            <th className={`${mosTh} w-20 whitespace-nowrap`}>发送站点</th>
            <th className={`${mosTh} min-w-0 w-[12%]`}>场景</th>
            <th className={`${mosTh} min-w-0 w-[14%]`}>账号</th>
            <th className={`${mosTh} w-28 whitespace-nowrap`}>供应商</th>
            <th className={`${mosTh} w-24 whitespace-nowrap`}>发送类型</th>
            <th className={`${mosTh} min-w-0 w-[22%]`}>发送内容</th>
            <th className={`${mosTh} w-28 whitespace-nowrap`}>发送状态</th>
            <th className={`${mosTh} w-44 whitespace-nowrap`}>发送时间</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white dark:divide-zinc-700 dark:bg-zinc-900">
          {rows.map(row => {
            const memberTip = [
              `会员账号：${dash(row.memberAccount)}`,
              `会员ID：${dash(row.memberId)}`,
              `手机号：${dash(row.phoneMask)}`,
              `邮箱：${dash(row.emailMask)}`,
            ].join('\n');
            return (
              <tr key={row.id} className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                <td className="min-w-0 px-4 py-3 align-top text-sm">
                  <TableHoverBlock tip={memberTip} className="min-w-0">
                    <div className="space-y-1 text-zinc-900 dark:text-zinc-200">
                      <div className="truncate">会员账号：{dash(row.memberAccount)}</div>
                      <div className="truncate text-zinc-500">会员ID：{dash(row.memberId)}</div>
                      <div className="truncate">手机号：{dash(row.phoneMask)}</div>
                      <div className="truncate text-zinc-500">邮箱：{dash(row.emailMask)}</div>
                    </div>
                  </TableHoverBlock>
                </td>
                <td className="min-w-0 max-w-20 px-4 py-3 text-center text-sm text-zinc-900 dark:text-zinc-200">
                  <TableHoverTip tip={dash(row.sendSite)} className="min-w-0">
                    {dash(row.sendSite)}
                  </TableHoverTip>
                </td>
                <td className="min-w-0 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-200">
                  <TableHoverTip tip={dash(row.scenarioName)} className="min-w-0">
                    {dash(row.scenarioName)}
                  </TableHoverTip>
                </td>
                <td className="min-w-0 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-200">
                  <TableHoverTip tip={dash(row.accountName)} className="min-w-0">
                    {dash(row.accountName)}
                  </TableHoverTip>
                </td>
                <td className="min-w-0 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-200">
                  <TableHoverTip tip={row.providerDisplay} className="min-w-0">
                    {row.providerDisplay}
                  </TableHoverTip>
                </td>
                <td className="min-w-0 whitespace-nowrap px-4 py-3 text-sm text-zinc-900 dark:text-zinc-200">
                  {row.sendTypeLabel || '—'}
                </td>
                <td className="min-w-0 px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400">
                  <TableHoverTip tip={row.content || '-'} placement="below" className="min-w-0 cursor-default">
                    {row.content || '-'}
                  </TableHoverTip>
                </td>
                <td className="min-w-0 whitespace-nowrap px-4 py-3">{renderStatusBadge(row.status)}</td>
                <td className="w-44 min-w-0 whitespace-nowrap px-4 py-3 text-sm text-zinc-500 dark:text-zinc-400">
                  {formatSendTimeMos(row.sentAt)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );

  const paginationFooter =
    !loading && total > 0 ? (
      <div className="flex items-center justify-between border-t border-border px-4 py-3">
        <div className="text-sm text-muted-foreground">
          共 {total} 条，当前第 {page} / {totalPages} 页
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="rounded-md border border-border bg-card p-2 text-muted-foreground hover:bg-muted disabled:opacity-40"
          >
            <ChevronLeft size={14} />
          </button>
          {pageNumbers.map(p => (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p)}
              className={`min-w-8 rounded-md px-2.5 py-1.5 text-sm ${p === page
                  ? 'bg-primary text-white'
                  : 'border border-border bg-card text-foreground hover:bg-muted'
                }`}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="rounded-md border border-border bg-card p-2 text-muted-foreground hover:bg-muted disabled:opacity-40"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    ) : null;

  const tableCard = (
    <div className="flex flex-1 flex-col overflow-hidden rounded-md border border-border bg-card shadow-sm">
      <div className="flex-1 overflow-auto">{listBody}</div>
      {paginationFooter}
    </div>
  );

  const pageInner = (
    <>
      {!embedded && (
        <div className="mb-4 flex shrink-0 justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold text-foreground">短信/邮件发送记录</h1>
            <p className="mt-1 text-xs text-muted-foreground">查看消息发送历史与状态</p>
          </div>
        </div>
      )}
      {filterSection}
      {tableCard}
    </>
  );

  return <div className="mx-auto max-w-7xl space-y-4 p-4">{pageInner}</div>;
};
