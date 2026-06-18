import React, { useEffect, useState } from 'react';
import { Route } from 'lucide-react';
import { SmsEmailScenario, SmsEmailRecordStatus } from '../../types';
import { buildMessageScenePageBody, messageSceneApi } from '../../services/messageSceneApi';
import { useToast } from '../../contexts/ToastContext';
import { useDialog } from '../../contexts/DialogContext';
import { EmptyState } from '../../components/ui/index';
import {
  StatusBadge,
  TablePagination,
  smsFilterBarClass,
  smsFilterPanelClass,
  smsFilterControlClass,
  smsFilterFieldLabelClass,
  smsTableCardClass,
  smsTableThClass,
  smsTableThClassRight,
  smsTableTheadClass,
} from './smsEmailUi';

const PAGE_SIZE = 20;

function parseStatusApplied(v: string): number | undefined {
  if (v === '1') return 1;
  if (v === '0') return 0;
  return undefined;
}

/** 发送场景：对接 POST /pos-message-scene/page、/status（文档见 YApi） */
export const SmsEmailScenarioManagement: React.FC<{
  embedded?: boolean;
}> = ({ embedded = false }) => {
  const { showToast } = useToast();
  const { showConfirm } = useDialog();
  const [rows, setRows] = useState<SmsEmailScenario[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [listVersion, setListVersion] = useState(0);

  const [sceneNameDraft, setSceneNameDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState('');
  const [sceneNameApplied, setSceneNameApplied] = useState('');
  const [statusApplied, setStatusApplied] = useState<number | undefined>(undefined);

  const bumpList = () => setListVersion(v => v + 1);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const payload = buildMessageScenePageBody({
          page,
          size: PAGE_SIZE,
          sceneName: sceneNameApplied,
          statusFilter: statusApplied,
        });
        const { items, total: t } = await messageSceneApi.page(payload);
        if (cancelled) return;
        setRows(items);
        setTotal(t);
      } catch (e) {
        if (!cancelled) {
          setRows([]);
          setTotal(0);
          setLoadError(e instanceof Error ? e.message : '加载失败');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [page, sceneNameApplied, statusApplied, listVersion]);

  const applyFilters = () => {
    setSceneNameApplied(sceneNameDraft.trim());
    setStatusApplied(parseStatusApplied(statusDraft));
    setPage(1);
  };

  const handleStatus = async (row: SmsEmailScenario, next: SmsEmailRecordStatus) => {
    const label = next === 'active' ? '启用' : '禁用';
    if (
      !(await showConfirm({
        title: `${label}发送场景`,
        message: `确定${label}「${row.name || row.code}」？`,
        type: next === 'active' ? 'info' : 'warning',
      }))
    ) {
      return;
    }
    try {
      await messageSceneApi.setStatus(row.id, next);
      showToast(`已${label}`, 'success');
      bumpList();
    } catch (e) {
      showToast(e instanceof Error ? e.message : '操作失败', 'error');
    }
  };

  const emptyText = loading ? '加载中…' : loadError ?? '暂无发送场景';

  const filterSection = (
    <div className={smsFilterBarClass}>
      <div className={smsFilterPanelClass}>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-4">
          <div className="flex w-full flex-col gap-1 sm:w-64 sm:shrink-0">
            <label htmlFor="sms-sc-scene-name" className={smsFilterFieldLabelClass}>
              场景名称
            </label>
            <input
              id="sms-sc-scene-name"
              value={sceneNameDraft}
              onChange={e => setSceneNameDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') applyFilters();
              }}
              placeholder="模糊查询场景名称"
              autoComplete="off"
              className={`w-full ${smsFilterControlClass}`}
            />
          </div>
          <div className="flex w-full flex-col gap-1 sm:w-[132px] sm:shrink-0">
            <label htmlFor="sms-sc-status" className={smsFilterFieldLabelClass}>
              启用状态
            </label>
            <select
              id="sms-sc-status"
              value={statusDraft}
              onChange={e => setStatusDraft(e.target.value)}
              className={`w-full ${smsFilterControlClass}`}
            >
              <option value="">全部</option>
              <option value="1">启用</option>
              <option value="0">禁用</option>
            </select>
          </div>
          <div className="flex shrink-0 flex-col gap-1">
            <span className={`${smsFilterFieldLabelClass} invisible select-none`} aria-hidden>
              查询
            </span>
            <button
              type="button"
              onClick={applyFilters}
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-[6px] bg-primary px-4 text-sm font-normal text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              查询
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const tableSection = (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className={smsTableTheadClass}>
            <tr>
              <th className={smsTableThClass}>场景名称</th>
              <th className={smsTableThClass}>启用状态</th>
              <th className={smsTableThClass}>最近修改时间</th>
              <th className={smsTableThClass}>修改人</th>
              <th className={smsTableThClassRight}>操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(row => {
              const operatorDisplay =
                (row.updatedBy && row.updatedBy.trim()) || (row.createdBy && row.createdBy.trim()) || '—';
              return (
                <tr key={row.id} className="transition-colors hover:bg-muted">
                  <td className="px-4 py-3 font-medium text-foreground">{row.name || '—'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{row.updatedAt}</td>
                  <td className="px-4 py-3 text-muted-foreground">{operatorDisplay}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {row.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => void handleStatus(row, 'disabled')}
                        className="text-amber-700 hover:underline dark:text-amber-500"
                      >
                        禁用
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStatus(row, 'active')}
                        className="text-primary hover:underline"
                      >
                        启用
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <EmptyState text={emptyText} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
    </>
  );

  return (
    <>
      {embedded ? (
        <div className="space-y-0">
          {filterSection}
          {tableSection}
        </div>
      ) : (
        <div className="mx-auto max-w-7xl space-y-4 p-4">
          <div className="flex gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent ring-1 ring-inset ring-primary/15">
              <Route className="text-primary" size={22} strokeWidth={2} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">发送场景</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                分页与状态对接接口 pos-message-scene（page / status）；启用列表见 active。
              </p>
            </div>
          </div>

          <div className={smsTableCardClass}>
            {filterSection}
            {tableSection}
          </div>
        </div>
      )}
    </>
  );
};
