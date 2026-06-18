import type { SmsEmailAccountKind, SmsEmailVendorCode } from '../types';

export type SupplierResolveHints = {
  supplierName?: string;
  vendor?: SmsEmailVendorCode;
};

/** 供应商账号 save 时可填的扩展字段（supplierCode 由左侧供应商下拉统一提交） */
export type AccountSupplierFieldKey =
  | 'accessKeyId'
  | 'accessKeySecret'
  | 'sdkAppId'
  | 'signature'
  | 'templateCode'
  | 'templateContent'
  | 'region'
  | 'fromEmail';

export type AccountSupplierFieldSpec = {
  key: AccountSupplierFieldKey;
  required: boolean;
};

export type AccountSupplierDraftValues = {
  accessKeyId: string;
  secretKey: string;
  sdkAppId: string;
  signature: string;
  templateCode: string;
  templateContent: string;
  region: string;
  fromEmail: string;
};

export const accountSupplierFieldLabels: Record<AccountSupplierFieldKey, string> = {
  accessKeyId: 'AccessKey ID',
  accessKeySecret: 'AccessKey Secret',
  sdkAppId: 'SDK App ID',
  signature: '签名',
  templateCode: '模板 CODE',
  templateContent: '使用场景模版发送内容',
  region: '帐号地域',
  fromEmail: '帐号发件邮箱',
};

export type SupplierFamily = 'tencent' | 'aliyun' | 'onbuka' | 'aoksend' | 'generic';

const familyDisplayName: Record<SupplierFamily, string> = {
  tencent: '腾讯云',
  aliyun: '阿里云',
  onbuka: 'Onbuka',
  aoksend: 'AokSend',
  generic: '供应商',
};

const ALL_ACCOUNT_KINDS: readonly SmsEmailAccountKind[] = ['DOMESTIC_SMS', 'INTL_SMS', 'EMAIL'];

/** 各供应商支持的消息类型：腾讯云/阿里云=三种；Onbuka=仅国际短信；AokSend=仅邮件 */
const SUPPLIER_SUPPORTED_KINDS: Record<
  Exclude<SupplierFamily, 'generic'>,
  readonly SmsEmailAccountKind[]
> = {
  tencent: ALL_ACCOUNT_KINDS,
  aliyun: ALL_ACCOUNT_KINDS,
  onbuka: ['INTL_SMS'],
  aoksend: ['EMAIL'],
};

/**
 * 未识别供应商（通用行）：必填 supplierCode（左侧下拉）+ accessKeySecret；
 * 右侧仍展示常用凭证字段供填写，仅 accessKeySecret 校验必填。
 */
const GENERIC_SPECS: readonly AccountSupplierFieldSpec[] = [
  { key: 'accessKeySecret', required: true },
  { key: 'accessKeyId', required: false },
  { key: 'sdkAppId', required: false },
  { key: 'signature', required: false },
  { key: 'templateCode', required: false },
  { key: 'templateContent', required: false },
  { key: 'region', required: false },
  { key: 'fromEmail', required: false },
];

/**
 * 供应商账号参数必填整理（与产品表一致）
 * supplierCode 在左侧供应商下拉提交，此处配置右侧凭证区字段及必填/选填。
 * 必填/选填仅在前端校验与展示；后端 save 已放开必填限制。
 */
const FIELD_SPECS: Record<
  Exclude<SupplierFamily, 'generic'>,
  Partial<Record<SmsEmailAccountKind, readonly AccountSupplierFieldSpec[]>>
> = {
  tencent: {
    DOMESTIC_SMS: [
      { key: 'accessKeyId', required: true },
      { key: 'accessKeySecret', required: true },
      { key: 'sdkAppId', required: true },
      { key: 'signature', required: true },
      { key: 'templateCode', required: true },
      { key: 'templateContent', required: true },
      { key: 'region', required: true },
    ],
    INTL_SMS: [
      { key: 'accessKeyId', required: true },
      { key: 'accessKeySecret', required: true },
      { key: 'sdkAppId', required: true },
      { key: 'templateCode', required: true },
      { key: 'templateContent', required: true },
      { key: 'region', required: true },
      { key: 'signature', required: false },
    ],
    EMAIL: [
      { key: 'accessKeyId', required: true },
      { key: 'accessKeySecret', required: true },
      { key: 'region', required: true },
      { key: 'fromEmail', required: true },
      { key: 'templateCode', required: false },
      { key: 'templateContent', required: false },
    ],
  },
  aliyun: {
    DOMESTIC_SMS: [
      { key: 'accessKeyId', required: true },
      { key: 'accessKeySecret', required: true },
      { key: 'signature', required: true },
      { key: 'templateCode', required: true },
      { key: 'templateContent', required: true },
    ],
    INTL_SMS: [
      { key: 'accessKeyId', required: true },
      { key: 'accessKeySecret', required: true },
      { key: 'templateContent', required: false },
    ],
    EMAIL: [
      { key: 'accessKeyId', required: true },
      { key: 'accessKeySecret', required: true },
      { key: 'fromEmail', required: true },
      { key: 'templateCode', required: false },
      { key: 'templateContent', required: false },
    ],
  },
  onbuka: {
    INTL_SMS: [
      { key: 'accessKeyId', required: true },
      { key: 'accessKeySecret', required: true },
      { key: 'sdkAppId', required: true },
      { key: 'templateContent', required: false },
    ],
  },
  aoksend: {
    EMAIL: [
      { key: 'accessKeySecret', required: true },
      { key: 'templateCode', required: true },
      { key: 'templateContent', required: true },
    ],
  },
};

export function resolveSupplierFamily(
  supplierCode: string,
  hints?: SupplierResolveHints
): SupplierFamily {
  const c = supplierCode.trim().toLowerCase();
  const name = (hints?.supplierName ?? '').trim().toLowerCase();
  const blob = `${c} ${name}`;

  if (blob.includes('tencent') || blob.includes('腾讯')) return 'tencent';
  if (blob.includes('aliyun') || blob.includes('阿里')) return 'aliyun';
  if (blob.includes('onbuka')) return 'onbuka';
  if (blob.includes('aoksend')) return 'aoksend';

  if (hints?.vendor === 'TENCENT') return 'tencent';
  if (hints?.vendor === 'ALIYUN') return 'aliyun';

  return 'generic';
}

/** 当前供应商支持的消息类型列表 */
/** 判断供应商（编码 + 名称）是否支持指定消息类型 */
export function doesSupplierSupportKind(
  supplierCode: string,
  supplierName: string,
  kind: SmsEmailAccountKind,
  hints?: SupplierResolveHints
): boolean {
  const family = resolveSupplierFamily(supplierCode, {
    supplierName,
    vendor: hints?.vendor,
  });
  if (family === 'generic') {
    return true;
  }
  return SUPPLIER_SUPPORTED_KINDS[family].includes(kind);
}

export function getSupportedAccountKinds(
  supplierCode: string,
  hints?: SupplierResolveHints
): readonly SmsEmailAccountKind[] {
  const family = resolveSupplierFamily(supplierCode, hints);
  if (family === 'generic') {
    return ALL_ACCOUNT_KINDS;
  }
  return SUPPLIER_SUPPORTED_KINDS[family];
}

export function isAccountKindSupportedForSupplier(
  supplierCode: string,
  kind: SmsEmailAccountKind,
  hints?: SupplierResolveHints
): boolean {
  return getSupportedAccountKinds(supplierCode, hints).includes(kind);
}

/** 若当前类型不支持则回落到该供应商第一个可用类型 */
export function normalizeAccountKindForSupplier(
  supplierCode: string,
  kind: SmsEmailAccountKind,
  hints?: SupplierResolveHints
): SmsEmailAccountKind {
  const supported = getSupportedAccountKinds(supplierCode, hints);
  if (supported.includes(kind)) return kind;
  return supported[0] ?? 'DOMESTIC_SMS';
}

export function getUnsupportedAccountKindMessage(
  supplierCode: string,
  kind: SmsEmailAccountKind,
  kindLabels: Record<SmsEmailAccountKind, string>,
  hints?: SupplierResolveHints
): string | null {
  if (isAccountKindSupportedForSupplier(supplierCode, kind, hints)) {
    return null;
  }
  const family = resolveSupplierFamily(supplierCode, hints);
  const name = familyDisplayName[family] ?? '该供应商';
  const allowed = getSupportedAccountKinds(supplierCode, hints)
    .map(k => kindLabels[k])
    .join('、');
  return `${name}不支持「${kindLabels[kind]}」，请选择：${allowed}`;
}

/** 按供应商编码 + 消息类型返回右侧字段及必填/选填 */
export function getAccountSupplierFieldSpecs(
  supplierCode: string,
  kind: SmsEmailAccountKind,
  hints?: SupplierResolveHints
): readonly AccountSupplierFieldSpec[] {
  const family = resolveSupplierFamily(supplierCode, hints);
  if (family === 'generic') {
    return GENERIC_SPECS;
  }
  if (!isAccountKindSupportedForSupplier(supplierCode, kind, hints)) {
    return [];
  }
  const row = FIELD_SPECS[family][kind];
  return row?.length ? row : [];
}

export function getAccountSupplierFields(
  supplierCode: string,
  kind: SmsEmailAccountKind,
  hints?: SupplierResolveHints
): AccountSupplierFieldKey[] {
  return getAccountSupplierFieldSpecs(supplierCode, kind, hints).map(s => s.key);
}

export function isAccountSupplierFieldRequired(
  supplierCode: string,
  kind: SmsEmailAccountKind,
  key: AccountSupplierFieldKey,
  hints?: SupplierResolveHints
): boolean {
  const spec = getAccountSupplierFieldSpecs(supplierCode, kind, hints).find(s => s.key === key);
  return spec?.required ?? false;
}

export function getDraftSupplierFieldValue(
  draft: AccountSupplierDraftValues,
  key: AccountSupplierFieldKey
): string {
  switch (key) {
    case 'accessKeyId':
      return draft.accessKeyId;
    case 'accessKeySecret':
      return draft.secretKey;
    case 'sdkAppId':
      return draft.sdkAppId;
    case 'signature':
      return draft.signature;
    case 'templateCode':
      return draft.templateCode;
    case 'templateContent':
      return draft.templateContent;
    case 'region':
      return draft.region;
    case 'fromEmail':
      return draft.fromEmail;
    default:
      return '';
  }
}

/** 校验右侧凭证区必填项（仅前端）；返回首个错误文案，通过则 null */
export function validateAccountSupplierCredentials(
  draft: AccountSupplierDraftValues,
  supplierCode: string,
  kind: SmsEmailAccountKind,
  hints?: SupplierResolveHints
): string | null {
  if (!(supplierCode ?? '').trim()) {
    return '请填写供应商编码';
  }
  const kindErr = getUnsupportedAccountKindMessage(
    supplierCode,
    kind,
    { DOMESTIC_SMS: '国内短信', INTL_SMS: '国际短信', EMAIL: '邮件' },
    hints
  );
  if (kindErr) {
    return kindErr;
  }
  for (const { key, required } of getAccountSupplierFieldSpecs(supplierCode, kind, hints)) {
    if (!required) continue;
    if (!getDraftSupplierFieldValue(draft, key).trim()) {
      return `请填写${getAccountSupplierFieldLabel(key, supplierCode)}`;
    }
  }
  return null;
}

export function getAccountSupplierFieldLabel(
  key: AccountSupplierFieldKey,
  supplierCode: string,
  hints?: SupplierResolveHints
): string {
  const family = resolveSupplierFamily(supplierCode, hints);
  if (key === 'sdkAppId' && family === 'tencent') {
    return '腾讯云 SDK App ID';
  }
  if (key === 'sdkAppId' && family === 'onbuka') {
    return 'SDK App ID';
  }
  return accountSupplierFieldLabels[key];
}

export function getAccountSupplierPanelTitle(
  supplierName: string,
  supplierCode: string,
  kind: SmsEmailAccountKind,
  kindLabels: Record<SmsEmailAccountKind, string>,
  hints?: SupplierResolveHints
): string {
  const family = resolveSupplierFamily(supplierCode, hints);
  const name = supplierName.trim();
  const prefix = name || familyDisplayName[family];
  return `${prefix}${kindLabels[kind]}`;
}
