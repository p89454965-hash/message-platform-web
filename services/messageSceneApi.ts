/**
 * 发送场景：POST /api/pos-message-scene/*
 * 前端经 Vite 代理走 /api → /api（本地后端见 VITE_POS_MESSAGE_API_URL）
 *
 * 文档：分页 page、启用的列表 active、修改状态 status。
 */
import type { SmsEmailChannel, SmsEmailRecordStatus, SmsEmailScenario } from '../types';
import { httpClient } from './httpClient';

const BASE = '/api/pos-message-scene';

export type MessageScenePageBody = {
  sceneName: string;
  page: number;
  size: number;
  /** 筛选：0-禁用，1-启用；不传表示不限（由后端约定） */
  status?: number;
};

type PageResult<T> = { items: T[]; total: number };

function normalizePageResult<T = Record<string, unknown>>(raw: unknown): PageResult<T> {
  const root = (raw as any)?.data ?? (raw as any)?.result ?? raw;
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

async function postJson<T = unknown>(path: string, body: object): Promise<T> {
  const res = await httpClient(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `请求失败 (${res.status})`);
  }
  return (await res.json()) as T;
}

function recordStatusFromApi(v: unknown): SmsEmailRecordStatus {
  return Number(v) === 1 ? 'active' : 'disabled';
}

export function recordSceneStatusToApi(s: SmsEmailRecordStatus): number {
  return s === 'active' ? 1 : 0;
}

function parseChannel(raw: Record<string, unknown>): SmsEmailChannel {
  const ch = String(raw.channel ?? '').toUpperCase();
  if (ch.includes('EMAIL')) return 'EMAIL';
  const code = String(raw.sceneCode ?? raw.code ?? '').toUpperCase();
  if (code.includes('EMAIL') || code.includes('MAIL')) return 'EMAIL';
  return 'SMS';
}

/** 将 pos-message-scene 行映射为前端 SmsEmailScenario */
export function mapRawToScenario(raw: Record<string, unknown>): SmsEmailScenario {
  const id = raw.id != null ? String(raw.id) : '';
  const updated = String(raw.updatedTime ?? raw.updatedAt ?? '').trim();
  const created = String(raw.createdTime ?? raw.createdAt ?? '').trim();
  const updatedBy = String(raw.updatedBy ?? '').trim();
  const createdBy = String(raw.createdBy ?? '').trim();
  return {
    id,
    name: String(raw.sceneName ?? raw.name ?? ''),
    code: String(raw.sceneCode ?? raw.code ?? ''),
    channel: parseChannel(raw),
    businessTemplateCode: String(
      raw.businessTemplateCode ?? raw.templateCode ?? raw.business_template_code ?? ''
    ),
    description: raw.description != null ? String(raw.description) : undefined,
    status: recordStatusFromApi(raw.status ?? raw.sceneStatus),
    updatedAt: updated || created || '—',
    createdTime: created || undefined,
    updatedBy: updatedBy || undefined,
    createdBy: createdBy || undefined,
  };
}

export function buildMessageScenePageBody(params: {
  /** 前端列表页码，从 1 开始 */
  page: number;
  size: number;
  sceneName?: string;
  /** 不传或 undefined：不限；0 仅停用；1 仅启用 */
  statusFilter?: number;
}): MessageScenePageBody {
  const size = Number(params.size);
  const body: MessageScenePageBody = {
    sceneName: (params.sceneName ?? '').trim(),
    page: Math.max(0, Number(params.page) - 1),
    size: Number.isFinite(size) && size > 0 ? size : 20,
  };
  if (params.statusFilter === 0 || params.statusFilter === 1) {
    body.status = params.statusFilter;
  }
  return body;
}

export const messageSceneApi = {
  async page(
    payload: MessageScenePageBody
  ): Promise<{ items: SmsEmailScenario[]; total: number }> {
    const json = await postJson<unknown>('/page', payload);
    const { items, total } = normalizePageResult<Record<string, unknown>>(json);
    return { items: items.map(r => mapRawToScenario(r)), total };
  },

  /** 查询启用的发送场景（下拉/轮询等） */
  async active(): Promise<SmsEmailScenario[]> {
    const json = await postJson<unknown>('/active', {});
    const root = (json as any)?.data ?? (json as any)?.result ?? json;
    const arr = Array.isArray(root) ? root : [];
    return arr.map((r: Record<string, unknown>) => mapRawToScenario(r));
  },

  async setStatus(id: string, next: SmsEmailRecordStatus, updatedBy = ''): Promise<unknown> {
    const n = Number(id);
    if (!Number.isFinite(n)) {
      throw new Error('无效的场景 ID');
    }
    return postJson<unknown>('/status', {
      id: n,
      status: recordSceneStatusToApi(next),
      updatedBy,
    });
  },
};

/** 账号向导「应用场景」多选：分页拉全量（含禁用），与发送场景管理 /page 一致（不传 status） */
const SCENE_PICKER_PAGE_SIZE = 100;

export async function fetchAllScenesForPicker(): Promise<SmsEmailScenario[]> {
  const merged: SmsEmailScenario[] = [];
  const seen = new Set<string>();
  let page = 1;
  for (; ;) {
    const payload = buildMessageScenePageBody({
      page,
      size: SCENE_PICKER_PAGE_SIZE,
      sceneName: '',
      statusFilter: undefined,
    });
    const { items, total } = await messageSceneApi.page(payload);
    for (const s of items) {
      if (!s.id || seen.has(s.id)) continue;
      seen.add(s.id);
      merged.push(s);
    }
    if (merged.length >= total || items.length === 0) break;
    page += 1;
    if (page > 50) break;
  }
  return merged;
}
