/**
 * MessageAccountController：POST /api/pos-message-account/*
 * 前端经 Vite 代理：`/api/pos-message-account/*` → `/api/pos-message-account/*`（本地后端见 VITE_POS_MESSAGE_API_URL）
 *
 * 与产品文档（page / detail / save / status / delete / options）字段对齐，摘要：
 * - page：supplierCode、accountName、page、size、sort；messageType / status 仅在筛选时传递（「全部」不传，避免 0 与枚举冲突）
 * - detail：{ id }
 * - save：见 MessageAccountSaveBody（字段与后端一致，全量提交）；必填由前端校验，后端已放开必填限制
 * - 详情另含 scenes[].sortNo 轮询序
 * - status：{ id, status, updatedBy }
 * - delete：当前实现仅传 { id }（若后端要求与 YApi 截图不一致再补参）
 * - options：POST `{}` → `messageTypes` / `suppliers` / `statuses`；每项 `{ label, value }`。
 *   `label` 可为空；`value` 可为 number、string 或对象（见 `coerceOptionNumber`、`extractSupplierCodeFromOption`、`getOptionDisplayLabel`）。
 */
import type {
  SmsEmailAccount,
  SmsEmailAccountKind,
  SmsEmailRecordStatus,
  SmsEmailScenario,
  SmsEmailVendorCode,
} from '../types';
import { httpClient } from './httpClient';
import {
  validateAccountSupplierCredentials,
  type SupplierResolveHints,
} from './accountSupplierFields';

const BASE = '/api/pos-message-account';

/** POST /pos-message-account/page */
export type MessageAccountPageBody = {
  /** 不传表示不按消息类型筛选（全部）；1/2/3 等为具体类型 */
  messageType?: number;
  supplierCode: string;
  accountName: string;
  /** 不传表示不按状态筛选（全部）；0/1 等由后端定义 */
  status?: number;
  page: number;
  size: number;
  /** 排序（若后端支持；2.2.1：按创建时间降序） */
  sort?: string;
};

/** POST /pos-message-account/detail */
export type MessageAccountDetailBody = {
  id: number;
};

/** POST /pos-message-account/save 请求体（与后端接口一致） */
export type MessageAccountSaveBody = {
  /** 关联供应商 ID */
  providerId: number;
  accountName: string;
  /** 1 国内短信、2 国际短信、3 邮件 */
  messageType: number;
  supplierCode: string;
  supplierName: string;
  positiveProxy: string;
  region: string;
  fromEmail: string;
  templateCode: string;
  templateContent: string;
  accessKeyId: string;
  accessKeySecret: string;
  sdkAppId: string;
  sceneIds: number[];
  createdBy: string;
  updatedBy: string;
  signature: string;
  status: number;
  remark: string;
  /** 编辑时传主键；新建不传 */
  id?: number;
};

/** POST /pos-message-account/status */
export type MessageAccountStatusBody = {
  id: number;
  status: number;
  updatedBy: string;
};

export function toMessageAccountNumericId(id: string): number {
  const n = Number(id);
  if (Number.isFinite(n)) return n;
  throw new Error('无效的账户 ID');
}

export function buildMessageAccountPageBody(params: {
  page: number;
  size: number;
  accountName?: string;
  /** 不传或 null：不按消息类型筛（全部）；勿用 0 表示全部（易与后端枚举 0 冲突） */
  messageType?: number | null;
  supplierCode?: string;
  /** 不传或 null：不按状态筛（全部） */
  status?: number | null;
  /** 默认按创建时间降序；后端字段名不一致时可改为 createTime,desc 等 */
  sort?: string;
}): MessageAccountPageBody {
  const size = Number(params.size);
  const body: MessageAccountPageBody = {
    supplierCode: params.supplierCode ?? '',
    accountName: (params.accountName ?? '').trim(),
    page: Math.max(0, Number(params.page)),
    size: Number.isFinite(size) && size > 0 ? size : 20,
  };
  if (params.messageType !== undefined && params.messageType !== null) {
    body.messageType = params.messageType;
  }
  if (params.status !== undefined && params.status !== null) {
    body.status = params.status;
  }
  const sort = params.sort ?? 'createdTime,desc';
  if (sort) body.sort = sort;
  return body;
}

type PageResult<T> = { items: T[]; total: number };

function normalizePageResult<T = Record<string, unknown>>(raw: unknown): PageResult<T> {
  const rawAny = raw as Record<string, unknown> | null | undefined;
  let root: unknown = rawAny?.data ?? rawAny?.result ?? raw;

  if (Array.isArray(root)) {
    const arr = root as T[];
    return { items: arr, total: arr.length };
  }

  if (root && typeof root === 'object' && !Array.isArray(root)) {
    const outer = root as Record<string, unknown>;
    const inner = outer.data;
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      const io = inner as Record<string, unknown>;
      if (
        Array.isArray(io.content) ||
        Array.isArray(io.items) ||
        Array.isArray(io.records) ||
        Array.isArray(io.list) ||
        Array.isArray(io.rows)
      ) {
        root = inner;
      }
    }
  }

  const r = root as Record<string, unknown> | null | undefined;
  if (!r || typeof r !== 'object' || Array.isArray(r)) {
    return { items: [], total: 0 };
  }

  const items: T[] =
    (r.content as T[]) ??
    (r.items as T[]) ??
    (r.records as T[]) ??
    (r.list as T[]) ??
    (r.rows as T[]) ??
    [];
  const total: number =
    Number(
      r.total_elements ??
      r.totalElements ??
      r.total ??
      r.totalRow ??
      r.totalRows ??
      r.count ??
      r.totalCount ??
      (r.pagination as Record<string, unknown> | undefined)?.total ??
      items.length
    ) || 0;
  return { items, total };
}

function readApiErrorMessage(text: string, status: number): string {
  const trimmed = text.trim();
  if (!trimmed) return `请求失败 (${status})`;
  try {
    const j = JSON.parse(trimmed) as Record<string, unknown>;
    const msg =
      (typeof j.message === 'string' && j.message.trim()) ||
      (typeof j.msg === 'string' && j.msg.trim()) ||
      (typeof j.error === 'string' && j.error.trim());
    if (msg) return msg;
    const data = j.data;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const dm = (data as Record<string, unknown>).message;
      if (typeof dm === 'string' && dm.trim()) return dm.trim();
    }
  } catch {
    /* 非 JSON 时沿用原文本 */
  }
  return trimmed;
}

async function postJson<T = unknown>(path: string, body: object): Promise<T> {
  const res = await httpClient(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(readApiErrorMessage(text, res.status));
  }
  if (!text.trim()) {
    return {} as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}

export function parseVendor(v: unknown): SmsEmailVendorCode {
  const s = String(v ?? '').toUpperCase();
  if (s.includes('TENCENT')) return 'TENCENT';
  if (s.includes('ONBUKA') || s.includes('BUKA')) return 'ONBUKA';
  if (s.includes('AOKSEND') || s.includes('AOK')) return 'AOKSEND';
  return 'ALIYUN';
}

function parseAccountKind(v: unknown): SmsEmailAccountKind {
  const s = String(v ?? '').toUpperCase();
  if (s === '1' || s.includes('DOMESTIC')) return 'DOMESTIC_SMS';
  if (s === '2' || s.includes('INTL') || s.includes('INTERNATIONAL')) return 'INTL_SMS';
  if (s === '3' || s.includes('EMAIL')) return 'EMAIL';
  if (s === 'DOMESTIC_SMS' || s === 'INTL_SMS' || s === 'EMAIL') return s as SmsEmailAccountKind;
  return 'DOMESTIC_SMS';
}

/** 与发送记录等接口一致：1 国内短信类、2 国际短信、3 邮件（0 表示未指定） */
export function messageTypeToKind(mt: unknown): SmsEmailAccountKind {
  const n = Number(mt);
  if (Number.isFinite(n)) {
    if (n === 2) return 'INTL_SMS';
    if (n === 3) return 'EMAIL';
    if (n === 1) return 'DOMESTIC_SMS';
  }
  return parseAccountKind(mt);
}

export function kindToMessageType(kind: SmsEmailAccountKind): number {
  if (kind === 'INTL_SMS') return 2;
  if (kind === 'EMAIL') return 3;
  return 1;
}

function parseRecordStatus(v: unknown): SmsEmailRecordStatus {
  if (typeof v === 'number' && Number.isFinite(v)) {
    if (v === 0 || v === 2) return 'disabled';
    return 'active';
  }
  const s = String(v ?? '').toLowerCase();
  if (s === 'disabled' || s === '0' || s === 'inactive' || s === 'false' || s === '2') return 'disabled';
  return 'active';
}

/** 前端启用/停用 → 接口 status 数值（与列表/详情 number 互逆，可按后端枚举再调） */
export function recordStatusToApi(s: SmsEmailRecordStatus): number {
  return s === 'disabled' ? 0 : 1;
}

function maskKeyPreview(raw: unknown): string {
  const t = String(raw ?? '').trim();
  if (!t) return '****';
  if (t.includes('*')) return t;
  if (t.length <= 4) return '****';
  return `${t.slice(0, 4)}****`;
}

/** 详情里带 * 的展示值不作为表单明文回填 */
function isDetailMaskedPlaintext(s: string): boolean {
  return s.includes('*');
}

function pickDetailPlaintextField(raw: Record<string, unknown>, keys: readonly string[]): string {
  for (const k of keys) {
    const v = raw[k];
    if (v == null) continue;
    const t = String(v).trim();
    if (!t || isDetailMaskedPlaintext(t)) continue;
    return t;
  }
  return '';
}

/**
 * 详情接口若返回明文凭证则用于编辑表单回填；含 * 的值视为掩码，不回填。
 * 页面「AppId」与接口 sdkAppId / appId 同源；邮件优先读 appId，短信优先读 sdkAppId。
 */
export function extractDetailCredentialsForDraft(
  raw: Record<string, unknown>,
  ctx: { kind: SmsEmailAccountKind }
): {
  accessKeyId: string;
  secretKey: string;
  sdkAppId: string;
  region: string;
  fromEmail: string;
} {
  const accessKeyId = pickDetailPlaintextField(raw, [
    'accessKeyId',
    'secretId',
    'secret_id',
    'SecretId',
  ]);
  const secretKey = pickDetailPlaintextField(raw, [
    'accessKeySecret',
    'secretKey',
    'secret_key',
    'SecretKey',
    'secretAccessKey',
  ]);

  const sdkFromKeys = pickDetailPlaintextField(raw, ['sdkAppId', 'SDKAppID', 'sdk_app_id']);
  const plainAppId = pickDetailPlaintextField(raw, ['appId']);

  const sdkAppId =
    ctx.kind === 'EMAIL' ? plainAppId || sdkFromKeys : sdkFromKeys || plainAppId;

  return {
    accessKeyId,
    secretKey,
    sdkAppId,
    region: pickDetailPlaintextField(raw, ['region']),
    fromEmail: pickDetailPlaintextField(raw, ['fromEmail', 'from_email']),
  };
}

function pickScenarioId(raw: Record<string, unknown>): string {
  const ids = raw.sceneIds;
  if (Array.isArray(ids) && ids.length > 0) {
    const first = ids[0];
    if (typeof first === 'number' && Number.isFinite(first)) return String(first);
    if (typeof first === 'string' && first.trim()) return first.trim();
  }
  const scenes = raw.scenes;
  if (Array.isArray(scenes) && scenes.length > 0) {
    const s0 = scenes[0] as Record<string, unknown>;
    if (s0?.id != null) return String(s0.id);
  }
  return String(raw.scenarioId ?? raw.sceneId ?? raw.sceneCode ?? '');
}

/** 详情/选项里「绑定场景」列表 → 下拉数据（YApi：sceneCode、sceneName、id、status、sortNo） */
export function parseScenesFromApi(scenes: unknown): SmsEmailScenario[] {
  if (!Array.isArray(scenes)) return [];
  return scenes.map((row, i) => {
    const x = row as Record<string, unknown>;
    return {
      id: String(x.id ?? `sc_${i}`),
      name: String(x.sceneName ?? x.name ?? ''),
      code: String(x.sceneCode ?? x.code ?? ''),
      channel: String(x.channel ?? 'SMS').toUpperCase().includes('EMAIL') ? 'EMAIL' : 'SMS',
      businessTemplateCode: String(x.businessTemplateCode ?? x.templateCode ?? ''),
      description: x.description != null ? String(x.description) : undefined,
      status: parseRecordStatus(x.status),
      updatedAt: String(x.updatedAt ?? x.updatedTime ?? ''),
    };
  });
}

/** 将接口行数据映射为前端 SmsEmailAccount（兼容 list + detail 字段名） */
export function mapRawToAccount(raw: Record<string, unknown>): SmsEmailAccount {
  const proxy =
    raw.positiveProxy != null && String(raw.positiveProxy).trim()
      ? String(raw.positiveProxy)
      : raw.forwardProxy != null && String(raw.forwardProxy).trim()
        ? String(raw.forwardProxy)
        : undefined;

  const accessKeyRaw = raw.accessKeyId;
  const secretRaw = raw.accessKeySecret;

  const updatedTimeRaw = String(raw.updatedTime ?? raw.updatedAt ?? raw.updateTime ?? '').trim();
  const createdTimeRaw = String(raw.createdTime ?? raw.createdAt ?? raw.createTime ?? '').trim();
  const lastModifiedDisplay = updatedTimeRaw || createdTimeRaw;

  const updatedByRaw = String(raw.updatedBy ?? '').trim();
  const createdByRaw = String(raw.createdBy ?? '').trim();
  const operatorDisplay = updatedByRaw || createdByRaw || '—';

  const templateContentRaw = raw.templateContent;
  const remarkRaw = raw.remark;

  return {
    id: String(raw.id ?? ''),
    kind: messageTypeToKind(raw.messageType ?? raw.kind ?? raw.accountKind ?? raw.accountType ?? raw.type),
    accountName: String(raw.accountName ?? raw.name ?? ''),
    vendor: parseVendor(raw.supplierCode ?? raw.vendor ?? raw.supplierName),
    forwardProxy: proxy,
    signature: String(raw.signature ?? ''),
    accessKeyIdMask: String(
      raw.accessKeyIdMask ?? raw.accessKeyMask ?? raw.maskAccessKey ?? maskKeyPreview(accessKeyRaw)
    ),
    secretMask: String(raw.secretMask ?? raw.secretKeyMask ?? raw.maskSecret ?? maskKeyPreview(secretRaw)),
    appId:
      raw.sdkAppId != null && String(raw.sdkAppId).trim()
        ? String(raw.sdkAppId)
        : raw.appId != null && String(raw.appId).trim()
          ? String(raw.appId)
          : undefined,
    templateCode: raw.templateCode != null && String(raw.templateCode).trim() ? String(raw.templateCode) : undefined,
    templateContent:
      templateContentRaw != null && String(templateContentRaw).trim() ? String(templateContentRaw).trim() : undefined,
    remark: remarkRaw != null && String(remarkRaw).trim() ? String(remarkRaw).trim() : undefined,
    scenarioId: pickScenarioId(raw),
    status: parseRecordStatus(raw.status ?? raw.accountStatus),
    updatedAt: lastModifiedDisplay || '—',
    operatorDisplay,
  };
}

export function supplierCodeToApi(vendor: SmsEmailVendorCode): string {
  if (vendor === 'TENCENT') return 'tencent';
  if (vendor === 'ONBUKA') return 'onbuka';
  if (vendor === 'AOKSEND') return 'aoksend';
  return 'aliyun';
}

/** 从 /options 的 suppliers 项解析 supplierCode（小写），供下拉选择与 save 对齐 */
export function extractSupplierCodeFromOption(opt: LabelValueOption): string | undefined {
  const v = opt.value;
  if (typeof v === 'string' && v.trim()) return v.trim().toLowerCase();
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    for (const k of [
      'supplierCode',
      'supplier_code',
      'providerCode',
      'provider_code',
      'vendorCode',
      'code',
      'value',
      'key',
    ] as const) {
      const x = o[k];
      if (typeof x === 'string' && x.trim()) return x.trim().toLowerCase();
    }
  }
  return undefined;
}

/** 从 /options 的 suppliers 项解析 providerId（关联供应商 ID） */
export function extractProviderIdFromOption(opt: LabelValueOption): number | undefined {
  const v = opt.value;
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
    return Math.trunc(v);
  }
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.trim());
    if (Number.isFinite(n) && n > 0) return Math.trunc(n);
  }
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    for (const k of ['providerId', 'provider_id', 'id'] as const) {
      const n = Number(o[k]);
      if (Number.isFinite(n) && n > 0) return Math.trunc(n);
    }
  }
  return undefined;
}

export function extractSupplierNameFromOption(opt: LabelValueOption): string {
  const label = String(opt.label ?? '').trim();
  if (label) return label;
  const v = opt.value;
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    const n = String(o.supplierName ?? o.name ?? '').trim();
    if (n) return n;
  }
  return '';
}

/** save 时 supplierName 为空时的展示名兜底（非后端必填） */
const vendorSupplierNameFallback: Record<SmsEmailVendorCode, string> = {
  ALIYUN: '阿里云',
  TENCENT: '腾讯云',
  ONBUKA: 'Onbuka',
  AOKSEND: 'AokSend',
};

export type AccountSaveDraft = {
  kind: SmsEmailAccountKind;
  accountName: string;
  vendor: SmsEmailVendorCode;
  /** 来自 /options 下拉的编码，优先于 vendor → supplierCodeToApi */
  supplierCodeFromOptions?: string;
  /** 来自 /options 下拉的展示名，参与 save 的 supplierName */
  supplierNameFromOptions?: string;
  /** 来自 /options 下拉的关联供应商 ID → save.providerId */
  providerIdFromOptions?: number;
  positiveProxy: string;
  signature: string;
  accessKeyId: string;
  secretKey: string;
  /** 页面 AppId（选填），提交为 sdkAppId */
  sdkAppId: string;
  templateCode: string;
  templateContent: string;
  region: string;
  fromEmail: string;
  /** 选中的场景主键 id 列表（多选），保存为 sceneIds */
  scenarioIds: string[];
  remark: string;
  formStatus: SmsEmailRecordStatus;
};

/** save 时由详情回填的 provider / supplierName（模板与备注以 draft 为主，ctx 作兜底） */
export type AccountSaveContext = {
  editingId: string | null;
  providerId?: number;
  /** 新建时由 /options 解析的默认 providerId */
  defaultProviderId?: number;
  /** 新建时由 /options 首条供应商解析的默认 supplierName */
  defaultSupplierName?: string;
  supplierName?: string;
  templateContent?: string;
  remark?: string;
};

/** 将多选场景 id 转为接口 sceneIds（正整数、去重） */
export function parseSceneIdsForSaveList(ids: string[]): number[] {
  const set = new Set<number>();
  for (const raw of ids) {
    const n = Number(String(raw ?? '').trim());
    if (Number.isFinite(n) && n > 0) set.add(Math.trunc(n));
  }
  return Array.from(set);
}

/** 基础信息步骤前端校验（账号名、供应商、凭证区必填表）；通过返回 null */
export function validateMessageAccountStep1(
  draft: AccountSaveDraft,
  options: {
    supplierCode: string;
    hasSupplierOptions: boolean;
    hints?: SupplierResolveHints;
    remarkMaxLen?: number;
  }
): string | null {
  const remarkMax = options.remarkMaxLen ?? 30;
  if (!draft.accountName.trim()) {
    return '请填写账号名称';
  }
  if (draft.remark.length > remarkMax) {
    return `备注最多 ${remarkMax} 个字`;
  }
  if (options.hasSupplierOptions && !(draft.supplierCodeFromOptions ?? '').trim()) {
    return '请选择供应商';
  }
  return validateAccountSupplierCredentials(
    draft,
    options.supplierCode,
    draft.kind,
    options.hints
  );
}

/** 提交保存前前端校验（含应用场景） */
export function validateMessageAccountSubmit(
  draft: AccountSaveDraft,
  options: Parameters<typeof validateMessageAccountStep1>[1]
): string | null {
  const step1Err = validateMessageAccountStep1(draft, options);
  if (step1Err) return step1Err;
  if (parseSceneIdsForSaveList(draft.scenarioIds).length === 0) {
    return '请至少选择一个应用场景';
  }
  return null;
}

/**
 * POST /pos-message-account/save 请求体（全量字段；是否必填由前端校验决定）
 */
export function buildAccountSaveBody(
  draft: AccountSaveDraft,
  ctx: AccountSaveContext
): MessageAccountSaveBody {
  const sceneIds = parseSceneIdsForSaveList(draft.scenarioIds);

  const fromDraftProvider =
    draft.providerIdFromOptions != null &&
    Number.isFinite(Number(draft.providerIdFromOptions)) &&
    Number(draft.providerIdFromOptions) > 0
      ? Math.trunc(Number(draft.providerIdFromOptions))
      : undefined;
  const fromCtx =
    ctx.providerId != null && Number.isFinite(Number(ctx.providerId)) && Number(ctx.providerId) > 0
      ? Math.trunc(Number(ctx.providerId))
      : undefined;
  const fromDefault =
    ctx.defaultProviderId != null &&
    Number.isFinite(Number(ctx.defaultProviderId)) &&
    Number(ctx.defaultProviderId) > 0
      ? Math.trunc(Number(ctx.defaultProviderId))
      : undefined;
  const providerId = fromDraftProvider ?? fromCtx ?? fromDefault ?? 0;

  const supplierTrim = (ctx.supplierName ?? '').trim();
  const fromOptionsName = (draft.supplierNameFromOptions ?? '').trim();
  const supplierName =
    fromOptionsName ||
    supplierTrim ||
    (ctx.defaultSupplierName ?? '').trim() ||
    vendorSupplierNameFallback[draft.vendor] ||
    supplierCodeToApi(draft.vendor);

  const codeFromOptions = (draft.supplierCodeFromOptions ?? '').trim().toLowerCase();
  const supplierCode = codeFromOptions || supplierCodeToApi(draft.vendor);

  const body: MessageAccountSaveBody = {
    providerId,
    accountName: draft.accountName.trim(),
    messageType: kindToMessageType(draft.kind),
    supplierCode,
    supplierName,
    positiveProxy: (draft.positiveProxy ?? '').trim(),
    region: (draft.region ?? '').trim(),
    fromEmail: (draft.fromEmail ?? '').trim(),
    templateCode: (draft.templateCode ?? '').trim(),
    templateContent: (draft.templateContent ?? ctx.templateContent ?? '').trim(),
    accessKeyId: draft.accessKeyId.trim(),
    accessKeySecret: draft.secretKey.trim(),
    sdkAppId: (draft.sdkAppId ?? '').trim(),
    sceneIds,
    createdBy: '',
    updatedBy: '',
    signature: (draft.signature ?? '').trim(),
    status: recordStatusToApi(draft.formStatus),
    remark: (draft.remark ?? ctx.remark ?? '').trim(),
  };

  if (ctx.editingId) {
    body.id = toMessageAccountNumericId(ctx.editingId);
  }

  return body;
}

export type LabelValueOption<T = unknown> = { label: string; value: T };

/** 从表单选项的 value 解析数字（后端可能传 number / string / 嵌套对象） */
export function coerceOptionNumber(value: unknown): number | undefined {
  if (value == null) return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.trim());
    if (Number.isFinite(n)) return n;
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    const o = value as Record<string, unknown>;
    for (const k of [
      'messageType',
      'message_type',
      'type',
      'typeCode',
      'msgType',
      'value',
      'code',
      'id',
      'key',
    ] as const) {
      const inner = o[k];
      if (typeof inner === 'number' && Number.isFinite(inner)) return inner;
      if (typeof inner === 'string' && inner.trim() !== '') {
        const n = Number(inner.trim());
        if (Number.isFinite(n)) return n;
      }
    }
  }
  return undefined;
}

/**
 * options 项展示名：`label` 非空优先；否则从 `value` 对象上常见字段兜底（适配 label 为空、value 为对象的接口）。
 */
export function getOptionDisplayLabel(opt: LabelValueOption): string {
  const L = String(opt?.label ?? '').trim();
  if (L) return L;
  const v = opt?.value;
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    for (const k of [
      'supplierName',
      'name',
      'label',
      'messageTypeName',
      'typeName',
      'desc',
      'description',
      'text',
      'title',
      'displayName',
    ] as const) {
      const s = String(o[k] ?? '').trim();
      if (s) return s;
    }
  }
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return '';
}

/** options：messageTypes / suppliers / statuses（value 结构由后端定义，原样保留） */
export function parseMessageAccountFormOptions(json: unknown): {
  messageTypes: LabelValueOption[];
  suppliers: LabelValueOption[];
  statuses: LabelValueOption[];
} {
  const root = (json as any)?.data ?? (json as any)?.result ?? json;
  const asLv = (arr: unknown): LabelValueOption[] => {
    if (!Array.isArray(arr)) return [];
    return arr.map((x: any) => ({
      label: String(x?.label ?? ''),
      value: x?.value,
    }));
  };
  return {
    messageTypes: asLv(root?.messageTypes),
    suppliers: asLv(root?.suppliers),
    statuses: asLv(root?.statuses),
  };
}

/** 从 /options 响应中解析默认 providerId（字段名按后端可扩展） */
export function parseDefaultProviderIdFromOptions(json: unknown): number | undefined {
  const root = (json as any)?.data ?? (json as any)?.result ?? json;
  if (!root || typeof root !== 'object' || Array.isArray(root)) return undefined;
  const r = root as Record<string, unknown>;
  const candidates = [
    r.defaultProviderId,
    r.providerId,
    (r.defaultProvider as Record<string, unknown> | undefined)?.id,
    (r.provider as Record<string, unknown> | undefined)?.id,
  ];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return Math.trunc(n);
  }
  const suppliers = r.suppliers;
  if (Array.isArray(suppliers) && suppliers.length > 0) {
    const first = suppliers[0] as Record<string, unknown>;
    const v0 = first?.value;
    if (v0 && typeof v0 === 'object' && !Array.isArray(v0)) {
      const o = v0 as Record<string, unknown>;
      for (const k of ['providerId', 'id', 'provider_id'] as const) {
        const n = Number(o[k]);
        if (Number.isFinite(n) && n > 0) return Math.trunc(n);
      }
    }
    if (typeof v0 === 'number' && v0 > 0) return Math.trunc(v0);
  }
  return undefined;
}

/** 从 /options.suppliers[0] 解析默认供应商展示名（与文档 supplierName 对应） */
export function parseDefaultSupplierNameFromOptions(json: unknown): string | undefined {
  const root = (json as any)?.data ?? (json as any)?.result ?? json;
  if (!root || typeof root !== 'object' || Array.isArray(root)) return undefined;
  const suppliers = (root as Record<string, unknown>).suppliers;
  if (!Array.isArray(suppliers) || suppliers.length === 0) return undefined;
  const first = suppliers[0] as Record<string, unknown>;
  const label = String(first?.label ?? '').trim();
  if (label) return label;
  const v = first?.value;
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    const name = String(o.supplierName ?? o.name ?? o.label ?? '').trim();
    if (name) return name;
  }
  return undefined;
}

/** 场景下拉：options 中的 scenes + 历史字段名兼容 */
export function parseScenarioOptionsFromResponse(json: unknown): SmsEmailScenario[] {
  const root = (json as any)?.data ?? (json as any)?.result ?? json;
  const buckets: unknown[] = [];
  if (root?.scenes) buckets.push(root.scenes);
  if (root?.scenarios) buckets.push(root.scenarios);
  if (root?.sceneList) buckets.push(root.sceneList);
  if (root?.scenarioOptions) buckets.push(root.scenarioOptions);
  if (root?.options && (root.options as any).scenarios) buckets.push((root.options as any).scenarios);
  const merged: SmsEmailScenario[] = [];
  const seen = new Set<string>();
  for (const b of buckets) {
    for (const s of parseScenesFromApi(b)) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      merged.push(s);
    }
  }
  return merged;
}

export const messageAccountApi = {
  async page(payload: MessageAccountPageBody): Promise<PageResult<Record<string, unknown>>> {
    const json = await postJson<unknown>('/page', payload);
    return normalizePageResult(json);
  },

  async detail(id: string | number): Promise<unknown> {
    const numericId = typeof id === 'number' ? id : toMessageAccountNumericId(id);
    if (!Number.isFinite(numericId)) {
      throw new Error('无效的账户 ID');
    }
    const body: MessageAccountDetailBody = { id: numericId };
    return postJson<unknown>('/detail', body);
  },

  async save(body: MessageAccountSaveBody): Promise<unknown> {
    return postJson<unknown>('/save', body);
  },

  async setStatus(id: string, next: SmsEmailRecordStatus, updatedBy = ''): Promise<unknown> {
    const body: MessageAccountStatusBody = {
      id: toMessageAccountNumericId(id),
      status: recordStatusToApi(next),
      updatedBy,
    };
    return postJson<unknown>('/status', body);
  },

  /** YApi 删除仅传主键；若后端需其它字段再扩展 */
  async remove(id: string): Promise<unknown> {
    return postJson<unknown>('/delete', { id: toMessageAccountNumericId(id) });
  },

  async options(messageType?: number): Promise<unknown> {
    return postJson<unknown>('/options', messageType == null ? {} : { messageType });
  },
};
