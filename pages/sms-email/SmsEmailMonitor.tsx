import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Cell,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
  MessageSquareMore,
  RefreshCw,
  Send,
  TrendingUp,
} from 'lucide-react';
import { httpClient } from '../../services/httpClient';

type TimeRange = 'today' | '7d' | '30d';
type Granularity = 'hour' | 'day';

type TrendRow = {
  time: string;
  total: number;
  success: number;
  failed: number;
  sending: number;
  exception: number;
  rate: number;
};

type DistributionRow = {
  code: string;
  name: string;
  total: number;
  success: number;
  failed: number;
  sending: number;
  exception: number;
  rate: number;
  color?: string;
};

type DetailRow = TrendRow & {
  domestic: number;
  international: number;
  email: number;
};

type MonitorSummary = {
  total: number;
  success: number;
  failed: number;
  sending: number;
  exception: number;
  rate: number;
  peakTime: string;
  peakTotal: number;
};

type MonitorData = {
  summary: MonitorSummary;
  trend: TrendRow[];
  suppliers: DistributionRow[];
  scenes: DistributionRow[];
  detailPage: {
    page: number;
    pageSize: number;
    total: number;
  };
  details: DetailRow[];
};

const rangeOptions: { id: TimeRange; label: string }[] = [
  { id: 'today', label: '今天' },
  { id: '7d', label: '近7天' },
  { id: '30d', label: '近30天' },
];

const granularityOptions: { id: Granularity; label: string }[] = [
  { id: 'hour', label: '按小时' },
  { id: 'day', label: '按天' },
];

const chartColors = ['#0f766e', '#14b8a6', '#38bdf8', '#818cf8', '#f59e0b'];
const detailPageSize = 10;

const emptyMonitorData: MonitorData = {
  summary: {
    total: 0,
    success: 0,
    failed: 0,
    sending: 0,
    exception: 0,
    rate: 0,
    peakTime: '-',
    peakTotal: 0,
  },
  trend: [],
  suppliers: [],
  scenes: [],
  detailPage: {
    page: 1,
    pageSize: detailPageSize,
    total: 0,
  },
  details: [],
};

const num = (value: unknown): number => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const normalizeTrendRow = (raw: any): TrendRow => ({
  time: String(raw?.time ?? '-'),
  total: num(raw?.total),
  success: num(raw?.success),
  failed: num(raw?.failed),
  sending: num(raw?.sending),
  exception: num(raw?.exception),
  rate: num(raw?.rate),
});

const normalizeDistributionRow = (raw: any, index: number): DistributionRow => ({
  code: String(raw?.code ?? ''),
  name: String(raw?.name ?? raw?.code ?? '未知'),
  total: num(raw?.total),
  success: num(raw?.success),
  failed: num(raw?.failed),
  sending: num(raw?.sending),
  exception: num(raw?.exception),
  rate: num(raw?.rate),
  color: chartColors[index % chartColors.length],
});

const normalizeDetailRow = (raw: any): DetailRow => ({
  ...normalizeTrendRow(raw),
  domestic: num(raw?.domestic),
  international: num(raw?.international),
  email: num(raw?.email),
});

const normalizeMonitorData = (raw: any): MonitorData => {
  const root = raw?.data ?? raw?.result ?? raw;
  const summary = root?.summary ?? {};
  const detailPage = root?.details ?? root?.detailPage ?? root?.detail_page ?? {};
  const detailContent = Array.isArray(detailPage?.content)
    ? detailPage.content
    : Array.isArray(root?.details)
      ? root.details
      : [];
  const details = detailContent.map(normalizeDetailRow);
  return {
    summary: {
      total: num(summary.total),
      success: num(summary.success),
      failed: num(summary.failed),
      sending: num(summary.sending),
      exception: num(summary.exception),
      rate: num(summary.successRate ?? summary.success_rate ?? summary.rate),
      peakTime: String(summary.peakTime ?? summary.peak_time ?? '-'),
      peakTotal: num(summary.peakTotal ?? summary.peak_total),
    },
    trend: Array.isArray(root?.trend) ? root.trend.map(normalizeTrendRow) : [],
    suppliers: Array.isArray(root?.suppliers) ? root.suppliers.map(normalizeDistributionRow) : [],
    scenes: Array.isArray(root?.scenes) ? root.scenes.map(normalizeDistributionRow) : [],
    detailPage: {
      page: num(detailPage.number) + 1 || 1,
      pageSize: num(detailPage.size) || detailPageSize,
      total: num(detailPage.totalElements ?? detailPage.total_elements ?? detailPage.total) || details.length,
    },
    details,
  };
};

export const SmsEmailMonitor: React.FC = () => {
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [granularity, setGranularity] = useState<Granularity>('day');
  const [monitorData, setMonitorData] = useState<MonitorData>(emptyMonitorData);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detailPage, setDetailPage] = useState(1);

  const fetchMonitorData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await httpClient('/api/pos-message-send-record/stat/monitor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          range: timeRange,
          granularity,
          page: Math.max(0, detailPage - 1),
          size: detailPageSize,
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || `请求失败 (${res.status})`);
      }
      const json = await res.json();
      setMonitorData(normalizeMonitorData(json));
    } catch (e) {
      const message = e instanceof Error ? e.message : '加载监测数据失败';
      setMonitorData(emptyMonitorData);
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, [detailPage, granularity, timeRange]);

  useEffect(() => {
    fetchMonitorData();
  }, [fetchMonitorData]);

  useEffect(() => {
    setDetailPage(1);
  }, [granularity, timeRange]);

  const trendData = monitorData.trend;
  const summary = monitorData.summary;
  const providerData = monitorData.suppliers;
  const sceneData = monitorData.scenes;
  const detailRows = monitorData.details;
  const detailTotal = monitorData.detailPage.total;
  const detailTotalPages = Math.max(1, Math.ceil(detailTotal / detailPageSize));
  const safeDetailPage = Math.min(monitorData.detailPage.page || detailPage, detailTotalPages);
  const detailPageNumbers = useMemo(() => {
    const maxVisible = 5;
    let start = Math.max(1, safeDetailPage - Math.floor(maxVisible / 2));
    let end = Math.min(detailTotalPages, start + maxVisible - 1);
    if (end - start < maxVisible - 1) {
      start = Math.max(1, end - maxVisible + 1);
    }
    const pages: number[] = [];
    for (let page = start; page <= end; page += 1) {
      pages.push(page);
    }
    return pages;
  }, [detailTotalPages, safeDetailPage]);
  const hasTrendData = trendData.length > 0;

  useEffect(() => {
    if (detailPage > detailTotalPages) {
      setDetailPage(detailTotalPages);
    }
  }, [detailPage, detailTotalPages]);

  const summaryCards = [
    {
      label: '发送总量',
      value: summary.total.toLocaleString(),
      note: `发送中 ${summary.sending.toLocaleString()}，异常 ${summary.exception.toLocaleString()}`,
      noteClass: 'text-white/70',
      icon: Send,
      shellClass: 'border-white/12 bg-white/8 text-white shadow-[0_24px_60px_rgba(13,148,136,0.22)] backdrop-blur',
      iconClass: 'bg-white/14 text-white',
      valueClass: 'text-white',
      labelClass: 'text-white/70',
    },
    {
      label: '成功率',
      value: `${summary.rate.toFixed(2)}%`,
      note: `成功 ${summary.success.toLocaleString()}，失败 ${summary.failed.toLocaleString()}`,
      noteClass: 'text-white/70',
      icon: TrendingUp,
      shellClass: 'border-sky-200/70 bg-sky-50 text-sky-900 shadow-sm',
      iconClass: 'bg-sky-100 text-sky-700',
      valueClass: 'text-sky-950',
      labelClass: 'text-sky-700',
    },
    {
      label: '峰值时段',
      value: summary.peakTime,
      note: `峰值发送量 ${summary.peakTotal.toLocaleString()}`,
      noteClass: 'text-amber-700',
      icon: AlertTriangle,
      shellClass: 'border-amber-200/80 bg-amber-50 text-amber-900 shadow-sm',
      iconClass: 'bg-amber-100 text-amber-700',
      valueClass: 'text-amber-950',
      labelClass: 'text-amber-700',
    },
  ];

  const trendMetrics = [
    { label: '总发送', value: summary.total.toLocaleString(), color: 'text-slate-950', bg: 'bg-slate-50', border: 'border-slate-200' },
    { label: '成功量', value: summary.success.toLocaleString(), color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-100' },
    { label: '发送中', value: summary.sending.toLocaleString(), color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-100' },
    { label: '失败量', value: summary.failed.toLocaleString(), color: 'text-rose-700', bg: 'bg-rose-50', border: 'border-rose-100' },
    { label: '峰值', value: `${summary.peakTime} / ${summary.peakTotal.toLocaleString()}`, color: 'text-sky-700', bg: 'bg-sky-50', border: 'border-sky-100' },
  ];

  const topProvider = providerData[0];
  const riskProvider = providerData.reduce<DistributionRow | null>(
    (max, item) => (!max || item.failed > max.failed ? item : max),
    null
  );
  const topScene = sceneData[0];
  const riskScene = sceneData.reduce<DistributionRow | null>(
    (max, item) => (!max || item.failed > max.failed ? item : max),
    null
  );

  const TrendTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;

    const row = payload[0]?.payload as TrendRow | undefined;
    if (!row) return null;

    return (
      <div className="min-w-48 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_18px_45px_rgba(15,23,42,0.14)] backdrop-blur">
        <div className="mb-2 flex items-center justify-between gap-4 border-b border-slate-100 pb-2">
          <span className="text-sm font-semibold text-slate-950">{label}</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{row.rate.toFixed(1)}%</span>
        </div>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-2 text-slate-500"><i className="h-2 w-2 rounded-full bg-emerald-500" />成功量</span>
            <span className="font-semibold text-slate-900">{row.success.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-2 text-slate-500"><i className="h-2 w-2 rounded-full bg-amber-500" />发送中</span>
            <span className="font-semibold text-slate-900">{row.sending.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-2 text-slate-500"><i className="h-2 w-2 rounded-full bg-rose-500" />失败量</span>
            <span className="font-semibold text-slate-900">{row.failed.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between gap-6 pt-1">
            <span className="text-slate-500">发送总量</span>
            <span className="font-bold text-slate-950">{row.total.toLocaleString()}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pb-8 pt-8 sm:px-6 sm:pt-10">
      <section className="relative overflow-hidden rounded-[28px] border border-teal-950/10 bg-[radial-gradient(circle_at_top_left,_rgba(45,212,191,0.2),_transparent_30%),linear-gradient(135deg,#0f172a_0%,#0f766e_52%,#164e63_100%)] px-5 py-6 shadow-[0_30px_80px_rgba(15,23,42,0.2)] sm:px-7 sm:py-7">
        <div className="absolute -right-12 top-0 h-40 w-40 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-28 w-28 rounded-full bg-cyan-300/20 blur-2xl" />
        <div className="relative space-y-6">
          <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-white/75">
                <Activity size={14} />
                Message Operations
              </div>
              <h1 className="mt-4 flex items-center gap-2 text-2xl font-bold tracking-tight text-white sm:text-[30px]">
                短信/邮件监测
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/72">
                聚焦发送量、成功率与异常抖动，帮助运营和平台同学快速识别峰值时段、通道波动与关键场景变化。
              </p>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/8 p-3 backdrop-blur">
              <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/55">视图控制</div>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex flex-wrap gap-2">
                  {rangeOptions.map(option => {
                    const active = timeRange === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setTimeRange(option.id)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-white bg-white text-slate-900 shadow-sm'
                            : 'border-white/15 bg-white/8 text-white/72 hover:border-white/35 hover:text-white'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2">
                  {granularityOptions.map(option => {
                    const active = granularity === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setGranularity(option.id)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-cyan-200 bg-cyan-100 text-cyan-950 shadow-sm'
                            : 'border-white/15 bg-white/8 text-white/72 hover:border-cyan-200/55 hover:text-white'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={fetchMonitorData}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white/72 transition-colors hover:border-white/35 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                    刷新
                  </button>
                </div>
              </div>
            </div>
          </header>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {summaryCards.map(card => {
              const Icon = card.icon;
              return (
                <div key={card.label} className={`rounded-2xl border p-5 transition-transform hover:-translate-y-0.5 ${card.shellClass}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className={`text-xs font-medium ${card.labelClass}`}>{card.label}</p>
                      <p className={`mt-3 text-3xl font-bold tracking-tight ${card.valueClass}`}>{card.value}</p>
                    </div>
                    <div className={`rounded-2xl p-2.5 ${card.iconClass}`}>
                      <Icon size={18} />
                    </div>
                  </div>
                  <p className={`mt-4 text-xs ${card.noteClass}`}>{card.note}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {loadError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {loadError}
        </div>
      )}

      <section className="overflow-hidden rounded-[26px] border border-slate-200/80 bg-white shadow-[0_22px_70px_rgba(15,23,42,0.08)]">
        <div className="flex flex-col gap-4 border-b border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] px-5 py-5 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Activity size={17} />
              </span>
              <h2 className="text-base font-bold text-foreground">发送趋势</h2>
            </div>
            <p className="text-xs text-muted-foreground">堆叠柱展示成功/失败结构，折线跟踪成功率，峰值和质量波动一眼能扫出来。</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
              <i className="h-2 w-2 rounded-full bg-emerald-500" />成功
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-100 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700">
              <i className="h-2 w-2 rounded-full bg-amber-500" />发送中
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700">
              <i className="h-2 w-2 rounded-full bg-rose-500" />失败
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700">
              <i className="h-2 w-2 rounded-full bg-sky-500" />成功率
            </span>
          </div>
        </div>
        <div className="grid gap-4 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_220px]">
          <div className="relative h-[360px] rounded-[22px] border border-slate-200 bg-[linear-gradient(180deg,#f8fafc_0%,#ffffff_45%,#f0fdfa_100%)] px-2 pb-2 pt-4 sm:px-4">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendData} margin={{ top: 14, right: 8, bottom: 2, left: -12 }}>
                <defs>
                  <linearGradient id="successBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.72} />
                  </linearGradient>
                  <linearGradient id="failedBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fb7185" stopOpacity={0.96} />
                    <stop offset="100%" stopColor="#f43f5e" stopOpacity={0.72} />
                  </linearGradient>
                  <linearGradient id="sendingBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#fbbf24" stopOpacity={0.72} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 6" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} dy={10} />
                <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[90, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  tickFormatter={value => `${value}%`}
                />
                <Tooltip content={<TrendTooltip />} cursor={{ fill: 'rgba(13, 148, 136, 0.08)' }} />
                <Bar yAxisId="left" dataKey="success" name="成功量" stackId="send" radius={[0, 0, 7, 7]} fill="url(#successBarGradient)" maxBarSize={42} />
                <Bar yAxisId="left" dataKey="sending" name="发送中" stackId="send" fill="url(#sendingBarGradient)" maxBarSize={42} />
                <Bar yAxisId="left" dataKey="failed" name="失败量" stackId="send" radius={[7, 7, 0, 0]} fill="url(#failedBarGradient)" maxBarSize={42} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="rate"
                  name="成功率"
                  stroke="#2563eb"
                  strokeWidth={3}
                  dot={{ r: 3.5, strokeWidth: 2, fill: '#ffffff', stroke: '#2563eb' }}
                  activeDot={{ r: 6, strokeWidth: 3, fill: '#2563eb', stroke: '#dbeafe' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
            {!loading && !hasTrendData && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-500">
                暂无统计数据
              </div>
            )}
          </div>
          <aside className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            {trendMetrics.map(item => (
              <div key={item.label} className={`rounded-2xl border px-4 py-3 ${item.border} ${item.bg}`}>
                <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">{item.label}</div>
                <div className={`mt-2 text-lg font-bold tracking-tight ${item.color}`}>{item.value}</div>
              </div>
            ))}
          </aside>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-[26px] border border-border/80 bg-card p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-primary/10 p-2 text-primary">
                <MessageSquareMore size={18} />
              </div>
              <h2 className="text-base font-bold text-foreground">供应商发送分布</h2>
            </div>
            <div className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">Top 4</div>
          </div>
          <div className="h-72 rounded-[22px] border border-border/70 bg-muted/20 p-3 sm:p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={providerData} margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#eef2f7" />
                <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
                <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#374151', fontSize: 12 }} width={72} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #e5e7eb', boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)' }}
                  formatter={(value: number, name: string) => [value.toLocaleString(), name === 'total' ? '发送量' : '失败量']}
                />
                <Bar dataKey="total" radius={[0, 8, 8, 0]}>
                  {providerData.map(item => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-border/70 bg-muted/30 px-4 py-3">
              <div className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">主力供应商</div>
              <div className="mt-2 text-base font-bold text-foreground">{topProvider?.name ?? '-'}</div>
              <div className="mt-1 text-xs text-muted-foreground">发送量 {(topProvider?.total ?? 0).toLocaleString()}</div>
            </div>
            <div className="rounded-2xl border border-border/70 bg-muted/30 px-4 py-3">
              <div className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">风险观察</div>
              <div className="mt-2 text-base font-bold text-foreground">{riskProvider?.name ?? '-'}</div>
              <div className="mt-1 text-xs text-rose-600">失败量 {(riskProvider?.failed ?? 0).toLocaleString()}</div>
            </div>
          </div>
        </div>

        <div className="rounded-[26px] border border-border/80 bg-card p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-sky-100 p-2 text-sky-700">
                <Mail size={18} />
              </div>
              <h2 className="text-base font-bold text-foreground">发送场景分布</h2>
            </div>
            <div className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700">Scene Mix</div>
          </div>
          <div className="rounded-[22px] border border-border/70 bg-[linear-gradient(180deg,rgba(56,189,248,0.06),rgba(255,255,255,0.02))] p-4">
            <div className="space-y-4">
              {sceneData.map((item, index) => {
                const base = sceneData[0]?.total || 1;
                const width = `${(item.total / base) * 100}%`;
                const colorClass = ['bg-teal-500', 'bg-sky-500', 'bg-indigo-500', 'bg-amber-500', 'bg-rose-500'][index] ?? 'bg-primary';
                return (
                  <div key={item.name}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-medium text-foreground">{item.name}</span>
                      <span className="text-muted-foreground">{item.total.toLocaleString()}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-muted">
                      <div className={`h-2.5 rounded-full ${colorClass}`} style={{ width }} />
                    </div>
                  </div>
                );
              })}
              {!loading && sceneData.length === 0 && (
                <div className="py-10 text-center text-sm text-muted-foreground">暂无场景统计数据</div>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
              <div className="text-xs text-emerald-700">高峰场景</div>
              <div className="mt-2 text-lg font-bold text-foreground">{topScene?.name ?? '-'}</div>
              <div className="mt-1 text-xs text-emerald-700">发送量 {(topScene?.total ?? 0).toLocaleString()}</div>
            </div>
            <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-4">
              <div className="text-xs text-rose-700">异常观察</div>
              <div className="mt-2 text-lg font-bold text-foreground">{riskScene?.name ?? '-'}</div>
              <div className="mt-1 text-xs text-rose-700">失败量 {(riskScene?.failed ?? 0).toLocaleString()}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-[26px] border border-border/80 bg-card shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col gap-1 border-b border-border px-5 py-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">趋势明细</h2>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-semibold">时间</th>
                <th className="px-5 py-3 font-semibold">发送总量</th>
                <th className="px-5 py-3 font-semibold">成功量</th>
                <th className="px-5 py-3 font-semibold">发送中</th>
                <th className="px-5 py-3 font-semibold">失败量</th>
                <th className="px-5 py-3 font-semibold">成功率</th>
                <th className="px-5 py-3 font-semibold">国内短信</th>
                <th className="px-5 py-3 font-semibold">国际短信</th>
                <th className="px-5 py-3 font-semibold">邮件</th>
              </tr>
            </thead>
            <tbody>
              {detailRows.map((row, index) => (
                <tr
                  key={`${row.time}-${index}`}
                  className={`border-t border-border/80 transition-colors hover:bg-muted/20 ${
                    safeDetailPage === 1 && index === 0 ? 'bg-primary/[0.03]' : ''
                  }`}
                >
                  <td className="px-5 py-3 font-medium text-foreground">{row.time}</td>
                  <td className="px-5 py-3">{row.total.toLocaleString()}</td>
                  <td className="px-5 py-3 text-emerald-600">{row.success.toLocaleString()}</td>
                  <td className="px-5 py-3 text-amber-600">{row.sending.toLocaleString()}</td>
                  <td className="px-5 py-3 text-rose-600">{row.failed.toLocaleString()}</td>
                  <td className="px-5 py-3">{row.rate.toFixed(1)}%</td>
                  <td className="px-5 py-3">{row.domestic.toLocaleString()}</td>
                  <td className="px-5 py-3">{row.international.toLocaleString()}</td>
                  <td className="px-5 py-3">{row.email.toLocaleString()}</td>
                </tr>
              ))}
              {!loading && detailRows.length === 0 && (
                <tr>
                  <td className="px-5 py-10 text-center text-muted-foreground" colSpan={9}>
                    暂无趋势明细
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {detailTotal > 0 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3">
            <div className="text-sm text-muted-foreground">
              共 {detailTotal} 条，当前第 {safeDetailPage} / {detailTotalPages} 页
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDetailPage(page => Math.max(1, page - 1))}
                disabled={safeDetailPage <= 1}
                className="rounded-md border border-border bg-card p-2 text-muted-foreground hover:bg-muted disabled:opacity-40"
              >
                <ChevronLeft size={14} />
              </button>
              {detailPageNumbers.map(page => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setDetailPage(page)}
                  className={`min-w-8 rounded-md px-2.5 py-1.5 text-sm ${
                    page === safeDetailPage
                      ? 'bg-primary text-white'
                      : 'border border-border bg-card text-foreground hover:bg-muted'
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setDetailPage(page => Math.min(detailTotalPages, page + 1))}
                disabled={safeDetailPage >= detailTotalPages}
                className="rounded-md border border-border bg-card p-2 text-muted-foreground hover:bg-muted disabled:opacity-40"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
