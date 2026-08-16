import type {
  SmsEmailAccount,
  SmsEmailAccountKind,
  SmsEmailRecordStatus,
  SmsEmailScenario,
} from '../types';
import { httpClient } from './httpClient';

const BASE = '/api/pos-message-account';

export type ProviderFieldType =
  | 'TEXT'
  | 'PASSWORD'
  | 'URL'
  | 'NUMBER'
  | 'BOOLEAN'
  | 'SELECT'
  | 'TEXTAREA';

export type ProviderFieldDefinition = {
  key: string;
  label: string;
  scope: 'ACCOUNT' | 'SCENE';
  type: ProviderFieldType;
  required: boolean;
  sensitive: boolean;
  defaultValue?: unknown;
  placeholder?: string;
  maxLength?: number;
  pattern?: string;
  options?: Array<Record<string, unknown>>;
  visibleWhen?: Record<string, unknown>;
  requiredWhen?: Record<string, unknown>;
  messageTypes?: number[];
};

export type ProviderOption = {
  providerId: number;
  providerCode: string;
  providerName: string;
  supportedMessageTypes: number[];
  supportedSendModes: string[];
  accountFields: ProviderFieldDefinition[];
  sceneFields: ProviderFieldDefinition[];
  supportsStatusQuery: boolean;
  supportsDeliveryCallback: boolean;
  supportsBatch: boolean;
  supportsScheduledSend: boolean;
};

export type AccountSceneBindingBody = {
  sceneId: number;
  templateCode: string;
  templateContent: string;
  sendConfig: Record<string, unknown>;
};

export type MessageAccountSaveBody = {
  id?: number;
  providerId: number;
  accountName: string;
  messageType: number;
  providerConfig: Record<string, unknown>;
  providerSecrets: Record<string, string>;
  clearSecretKeys: string[];
  sceneBindings: AccountSceneBindingBody[];
  status: number;
  remark: string;
  createdBy: string;
  updatedBy: string;
};

export type LabelValueOption<T = unknown> = { label: string; value: T };
type PageResult<T> = { items: T[]; total: number };

async function postJson<T>(path: string, body: object): Promise<T> {
  const response = await httpClient(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    let message = text;
    if (text) {
      try {
        const error = JSON.parse(text) as Record<string, unknown>;
        message = String(error.message ?? error.errorMessage ?? error.error_message ?? '').trim() || text;
      } catch {
        // Non-JSON errors keep their original response text.
      }
    }
    throw new Error(message || `请求失败 (${response.status})`);
  }
  return response.json() as Promise<T>;
}

function normalizePageResult(raw: unknown): PageResult<Record<string, unknown>> {
  const root = (raw as any)?.data ?? (raw as any)?.result ?? raw;
  const items =
    root?.content ?? root?.items ?? root?.records ?? root?.list ?? root?.rows ?? [];
  return {
    items: Array.isArray(items) ? items : [],
    total: Number(root?.totalElements ?? root?.total_elements ?? root?.total ?? root?.count ?? 0),
  };
}

export function messageTypeToKind(value: unknown): SmsEmailAccountKind {
  if (Number(value) === 2) return 'INTL_SMS';
  if (Number(value) === 3) return 'EMAIL';
  return 'DOMESTIC_SMS';
}

export function kindToMessageType(kind: SmsEmailAccountKind): number {
  return kind === 'INTL_SMS' ? 2 : kind === 'EMAIL' ? 3 : 1;
}

export function mapRawToAccount(raw: Record<string, unknown>): SmsEmailAccount {
  const providerCode = String(raw.providerCode ?? '').toLowerCase();
  const bindings = Array.isArray(raw.sceneBindings) ? raw.sceneBindings as any[] : [];
  const first = bindings[0] ?? {};
  return {
    id: String(raw.id ?? ''),
    kind: messageTypeToKind(raw.messageType),
    accountName: String(raw.accountName ?? ''),
    vendor: providerCode.toUpperCase(),
    providerId: Number(raw.providerId) || undefined,
    providerCode,
    providerName: String(raw.providerName ?? providerCode),
    providerConfig: (raw.providerConfig as Record<string, unknown>) ?? {},
    configuredSecretKeys: Array.isArray(raw.configuredSecretKeys)
      ? raw.configuredSecretKeys.map(String) : [],
    sceneBindings: bindings.map(binding => ({
      sceneId: Number(binding.sceneId),
      sceneCode: String(binding.sceneCode ?? ''),
      sceneName: String(binding.sceneName ?? ''),
      sortNo: Number(binding.sortNo) || undefined,
      templateCode: String(binding.templateCode ?? ''),
      templateContent: String(binding.templateContent ?? ''),
      sendConfig: (binding.sendConfig as Record<string, unknown>) ?? {},
    })),
    healthStatus: String(raw.healthStatus ?? 'HEALTHY'),
    forwardProxy: undefined,
    signature: '',
    accessKeyIdMask: '',
    secretMask: '',
    appId: undefined,
    templateCode: String(first.templateCode ?? ''),
    templateContent: String(first.templateContent ?? ''),
    remark: String(raw.remark ?? ''),
    scenarioId: first.sceneId != null ? String(first.sceneId) : '',
    status: Number(raw.status) === 1 ? 'active' : 'disabled',
    updatedAt: String(raw.updatedTime ?? raw.createdTime ?? '—'),
    operatorDisplay: String(raw.updatedBy ?? raw.createdBy ?? '—'),
  };
}

export function recordStatusToApi(status: SmsEmailRecordStatus): number {
  return status === 'active' ? 1 : 0;
}

export function coerceOptionNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
  }
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    for (const key of ['messageType', 'type', 'value', 'code', 'id']) {
      const number = Number(object[key]);
      if (Number.isFinite(number)) return number;
    }
  }
  return undefined;
}

export function extractSupplierCodeFromOption(option: LabelValueOption): string | undefined {
  const value = option.value;
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    const code = String(object.providerCode ?? object.supplierCode ?? '').trim();
    return code || undefined;
  }
  return undefined;
}

export function getOptionDisplayLabel(option: LabelValueOption): string {
  if (option.label?.trim()) return option.label.trim();
  const value = option.value;
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return String(object.providerName ?? object.supplierName ?? object.name ?? '').trim();
  }
  return String(value ?? '');
}

export function parseMessageAccountFormOptions(raw: unknown): {
  messageTypes: LabelValueOption[];
  suppliers: LabelValueOption<ProviderOption>[];
  statuses: LabelValueOption[];
} {
  const root = (raw as any)?.data ?? (raw as any)?.result ?? raw;
  const map = <T,>(items: unknown): LabelValueOption<T>[] =>
    Array.isArray(items)
      ? items.map((item: any) => ({ label: String(item?.label ?? ''), value: item?.value as T }))
      : [];
  return {
    messageTypes: map(root?.messageTypes),
    suppliers: map<ProviderOption>(root?.suppliers),
    statuses: map(root?.statuses),
  };
}

export function parseScenarioOptionsFromResponse(raw: unknown): SmsEmailScenario[] {
  const root = (raw as any)?.data ?? (raw as any)?.result ?? raw;
  const scenes = root?.scenes ?? root?.scenarios ?? [];
  if (!Array.isArray(scenes)) return [];
  return scenes.map((scene: any) => ({
    id: String(scene.id ?? ''),
    name: String(scene.sceneName ?? scene.name ?? ''),
    code: String(scene.sceneCode ?? scene.code ?? ''),
    channel: String(scene.channel ?? '').toUpperCase().includes('EMAIL') ? 'EMAIL' : 'SMS',
    businessTemplateCode: String(scene.templateCode ?? ''),
    status: Number(scene.status) === 0 ? 'disabled' : 'active',
    updatedAt: String(scene.updatedTime ?? '—'),
  }));
}

export const messageAccountApi = {
  async page(params: {
    page: number;
    size: number;
    accountName?: string;
    messageType?: number;
    supplierCode?: string;
    status?: number;
  }): Promise<PageResult<SmsEmailAccount>> {
    const raw = await postJson<unknown>('/page', {
      page: params.page,
      size: params.size,
      accountName: params.accountName?.trim() ?? '',
      supplierCode: params.supplierCode ?? '',
      ...(params.messageType == null ? {} : { messageType: params.messageType }),
      ...(params.status == null ? {} : { status: params.status }),
    });
    const page = normalizePageResult(raw);
    return { items: page.items.map(mapRawToAccount), total: page.total };
  },

  detail(id: string | number): Promise<Record<string, unknown>> {
    return postJson('/detail', { id: Number(id) });
  },

  save(body: MessageAccountSaveBody): Promise<unknown> {
    return postJson('/save', body);
  },

  setStatus(id: string, status: SmsEmailRecordStatus, updatedBy = ''): Promise<unknown> {
    return postJson('/status', { id: Number(id), status: recordStatusToApi(status), updatedBy });
  },

  remove(id: string): Promise<unknown> {
    return postJson('/delete', { id: Number(id) });
  },

  options(messageType?: number): Promise<unknown> {
    return postJson('/options', messageType == null ? {} : { messageType });
  },
};
