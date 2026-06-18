import React, { useEffect, useMemo, useState } from 'react';
import { Users, Plus, X, Save, ChevronRight } from 'lucide-react';
import {
  SmsEmailAccount,
  SmsEmailAccountKind,
  SmsEmailRecordStatus,
  SmsEmailScenario,
  SmsEmailVendorCode,
} from '../../types';
import {
  buildAccountSaveBody,
  buildMessageAccountPageBody,
  validateMessageAccountStep1,
  validateMessageAccountSubmit,
  coerceOptionNumber,
  extractProviderIdFromOption,
  extractSupplierCodeFromOption,
  extractSupplierNameFromOption,
  mapRawToAccount,
  messageAccountApi,
  parseDefaultProviderIdFromOptions,
  parseDefaultSupplierNameFromOptions,
  parseMessageAccountFormOptions,
  parseSceneIdsForSaveList,
  parseScenesFromApi,
  parseVendor,
  supplierCodeToApi,
  extractDetailCredentialsForDraft,
  type AccountSaveDraft,
  type LabelValueOption,
} from '../../services/messageAccountApi';
import {
  getAccountSupplierFieldLabel,
  getAccountSupplierFieldSpecs,
  getAccountSupplierPanelTitle,
  doesSupplierSupportKind,
  getSupportedAccountKinds,
  normalizeAccountKindForSupplier,
  type AccountSupplierFieldKey,
  type SupplierResolveHints,
} from '../../services/accountSupplierFields';
import { fetchAllScenesForPicker } from '../../services/messageSceneApi';
import { useToast } from '../../contexts/ToastContext';
import { useDialog } from '../../contexts/DialogContext';
import { EmptyState } from '../../components/ui/index';
import {
  StatusBadge,
  TablePagination,
  accountKindLabel,
  smsFilterBarClass,
  smsFilterPanelClass,
  smsFilterControlClass,
  smsFilterFieldLabelClass,
  SmsFilterSelect,
  smsTableCardClass,
  smsTableThClass,
  smsTableThClassRight,
  smsTableTheadClass,
  vendorLabel,
} from './smsEmailUi';

const PAGE_SIZE = 20;

const filterFieldColCls = 'flex shrink-0 flex-col gap-1';

/** 公共字段：备注最大字数 */
const REMARK_MAX_LEN = 30;

/** 必填：红色星号 */
const ReqStar = () => <span className="text-red-500">*</span>;

/** 应用场景表格「状态」列：与设计稿「启用 / 禁用」一致（列表等处仍用 StatusBadge 的「停用」） */
const scenarioTableStatusLabel: Record<SmsEmailRecordStatus, string> = {
  active: '启用',
  disabled: '禁用',
};

const FALLBACK_MESSAGE_TYPE_OPTIONS: { label: string; n: number }[] = [
  { label: accountKindLabel.DOMESTIC_SMS, n: 1 },
  { label: accountKindLabel.INTL_SMS, n: 2 },
  { label: accountKindLabel.EMAIL, n: 3 },
];

const FALLBACK_STATUS_OPTIONS: { label: string; n: number }[] = [
  { label: '启用', n: 1 },
  { label: '禁用', n: 0 },
];

/** 编辑 save 时由详情回填的 provider 等（模板/备注/状态以表单 draft 为准） */
type AccountSaveExtras = {
  providerId?: number;
  supplierName?: string;
  templateContent?: string;
  remark?: string;
};

type WizardDraft = AccountSaveDraft;

/** 账号弹窗左右栏统一：紧凑标签 + 输入框 */
const wizardFormLabelClass = 'mb-0.5 block text-[11px] text-muted-foreground';
const wizardFormInputClass =
  'w-full rounded border border-border bg-card px-2 py-1.5 text-xs outline-none focus:border-primary';
const wizardFormInputMonoClass = `${wizardFormInputClass} font-mono`;
const wizardFormTextareaClass = `${wizardFormInputClass} resize-y`;
const wizardFormSectionClass = 'rounded-lg border border-border bg-muted/30 p-3';
const wizardFormSectionTitleClass = 'mb-2 text-xs font-semibold text-foreground';
const wizardFormFieldsClass = 'space-y-2';
const wizardFormRadioLabelClass = 'inline-flex cursor-pointer items-center gap-1.5 text-xs text-foreground';

function draftSupplierCode(draft: WizardDraft): string {
  return (draft.supplierCodeFromOptions ?? supplierCodeToApi(draft.vendor)).trim().toLowerCase();
}

function draftSupplierResolveHints(draft: WizardDraft): SupplierResolveHints {
  return {
    supplierName: draft.supplierNameFromOptions,
    vendor: draft.vendor,
  };
}

function withSupplierKindSync(draft: WizardDraft): WizardDraft {
  const code = draftSupplierCode(draft);
  if (!code) return draft;
  const kind = normalizeAccountKindForSupplier(code, draft.kind, draftSupplierResolveHints(draft));
  return kind === draft.kind ? draft : { ...draft, kind };
}

function supplierOptionCode(opt: LabelValueOption): string {
  return (
    extractSupplierCodeFromOption(opt) ??
    supplierCodeToApi(parseVendor(`${opt.label}${String(opt.value ?? '')}`))
  )
    .trim()
    .toLowerCase();
}

function supplierOptionSupportsKind(opt: LabelValueOption, kind: SmsEmailAccountKind): boolean {
  const code = supplierOptionCode(opt);
  const name = extractSupplierNameFromOption(opt) || String(opt.label ?? '');
  return doesSupplierSupportKind(code, name, kind, { supplierName: name, vendor: parseVendor(code) });
}

function filterSuppliersForKind(
  suppliers: LabelValueOption[],
  kind: SmsEmailAccountKind
): LabelValueOption[] {
  return suppliers.filter(opt => supplierOptionSupportsKind(opt, kind));
}

function supplierOptionMatchesCode(opt: LabelValueOption, code: string): boolean {
  const c = code.trim().toLowerCase();
  if (!c) return false;
  return supplierOptionCode(opt) === c;
}

function applyDraftKindChange(draft: WizardDraft, kind: SmsEmailAccountKind): WizardDraft {
  const next = { ...draft, kind };
  const code = draftSupplierCode(next);
  if (!code) return next;
  return supplierOptionSupportsKind(
    { label: next.supplierNameFromOptions ?? '', value: next.supplierCodeFromOptions },
    kind
  ) || doesSupplierSupportKind(code, next.supplierNameFromOptions ?? '', kind, draftSupplierResolveHints(next))
    ? next
    : {
        ...next,
        supplierCodeFromOptions: undefined,
        supplierNameFromOptions: undefined,
        providerIdFromOptions: undefined,
      };
}

function applyFirstSupplierOption(
  base: WizardDraft,
  suppliers: LabelValueOption[]
): WizardDraft {
  const list = filterSuppliersForKind(suppliers, base.kind);
  const first = list[0];
  if (!first) return base;
  const code = supplierOptionCode(first);
  const name = extractSupplierNameFromOption(first) || first.label;
  if (!code) return base;
  return {
    ...base,
    supplierCodeFromOptions: code,
    supplierNameFromOptions: name,
    providerIdFromOptions: extractProviderIdFromOption(first),
    vendor: parseVendor(code),
  };
}

function readDraftField(draft: WizardDraft, key: AccountSupplierFieldKey): string {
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

function patchDraftField(
  draft: WizardDraft,
  key: AccountSupplierFieldKey,
  value: string
): WizardDraft {
  switch (key) {
    case 'accessKeyId':
      return { ...draft, accessKeyId: value };
    case 'accessKeySecret':
      return { ...draft, secretKey: value };
    case 'sdkAppId':
      return { ...draft, sdkAppId: value };
    case 'signature':
      return { ...draft, signature: value };
    case 'templateCode':
      return { ...draft, templateCode: value };
    case 'templateContent':
      return { ...draft, templateContent: value };
    case 'region':
      return { ...draft, region: value };
    case 'fromEmail':
      return { ...draft, fromEmail: value };
    default:
      return draft;
  }
}

const SupplierCredentialPanel: React.FC<{
  draft: WizardDraft;
  setDraft: React.Dispatch<React.SetStateAction<WizardDraft>>;
  suppliersFromOptions: boolean;
}> = ({ draft, setDraft, suppliersFromOptions }) => {
  const supplierCode = draftSupplierCode(draft);
  const resolveHints = useMemo(() => draftSupplierResolveHints(draft), [
    draft.supplierNameFromOptions,
    draft.vendor,
  ]);
  const supportedKinds = useMemo(
    () => getSupportedAccountKinds(supplierCode, resolveHints),
    [supplierCode, resolveHints]
  );
  const fieldSpecs = useMemo(
    () => getAccountSupplierFieldSpecs(supplierCode, draft.kind, resolveHints),
    [supplierCode, draft.kind, resolveHints]
  );
  const title = getAccountSupplierPanelTitle(
    draft.supplierNameFromOptions ?? '',
    supplierCode,
    draft.kind,
    accountKindLabel,
    resolveHints
  );

  if (suppliersFromOptions && !supplierCode) {
    return (
      <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-6 text-center text-xs text-muted-foreground">
        请先选择供应商
      </p>
    );
  }

  if (supplierCode && supportedKinds.length > 0 && !supportedKinds.includes(draft.kind)) {
    return (
      <p className="rounded-lg border border-dashed border-amber-200 bg-amber-50/80 px-3 py-6 text-center text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
        当前供应商仅支持：{supportedKinds.map(k => accountKindLabel[k]).join('、')}
      </p>
    );
  }

  return (
    <div className={wizardFormSectionClass}>
      <p className={wizardFormSectionTitleClass}>{title}</p>
      <div className={wizardFormFieldsClass}>
        <div>
          <label className={wizardFormLabelClass}>
            供应商编码 <ReqStar />
          </label>
          <input
            readOnly
            value={supplierCode}
            className={`${wizardFormInputMonoClass} cursor-default bg-muted/40`}
            placeholder="请先选择供应商"
          />
        </div>
        {fieldSpecs.map(({ key, required }) => {
          const label = getAccountSupplierFieldLabel(key, supplierCode, resolveHints);
          const value = readDraftField(draft, key);
          const isTextarea = key === 'templateContent';
          const placeholder = required ? '必填' : '选填';
          return (
            <div key={key}>
              <label className={wizardFormLabelClass}>
                {label}
                {required ? (
                  <>
                    {' '}
                    <ReqStar />
                  </>
                ) : null}
              </label>
              {isTextarea ? (
                <textarea
                  value={value}
                  onChange={e => setDraft(prev => patchDraftField(prev, key, e.target.value))}
                  rows={4}
                  placeholder={placeholder}
                  className={wizardFormTextareaClass}
                />
              ) : (
                <input
                  value={value}
                  onChange={e => setDraft(prev => patchDraftField(prev, key, e.target.value))}
                  placeholder={placeholder}
                  className={wizardFormInputMonoClass}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** 供应商下拉展示：名称 - code（与筛选、弹窗内选择一致） */
function supplierOptionLabel(o: LabelValueOption): string {
  const code =
    extractSupplierCodeFromOption(o) ??
    supplierCodeToApi(parseVendor(`${o.label}${String(o.value ?? '')}`));
  const name = (
    extractSupplierNameFromOption(o) ||
    String(o.label ?? '').trim() ||
    String(code ?? '').trim()
  ).trim();
  const c = String(code ?? '').trim().toLowerCase();
  if (name && c) return `${name} - ${c}`;
  return name || c || '供应商';
}

function savedSupplierDisplay(name?: string, code?: string): string {
  const n = (name ?? '').trim();
  const c = (code ?? '').trim().toLowerCase();
  if (n && c) return `${n} - ${c}`;
  return n || c || '当前供应商';
}

const emptyDraft = (suppliers?: LabelValueOption[]): WizardDraft => {
  const base: WizardDraft = {
    kind: 'DOMESTIC_SMS',
    accountName: '',
    vendor: 'ALIYUN',
    supplierCodeFromOptions: undefined,
    supplierNameFromOptions: undefined,
    positiveProxy: '',
    signature: '',
    accessKeyId: '',
    secretKey: '',
    sdkAppId: '',
    templateCode: '',
    templateContent: '',
    region: '',
    fromEmail: '',
    remark: '',
    formStatus: 'active',
    scenarioIds: [],
  };
  return suppliers?.length ? applyFirstSupplierOption(base, suppliers) : base;
};

function draftFromAccount(row: SmsEmailAccount): WizardDraft {
  return {
    kind: row.kind,
    accountName: row.accountName,
    vendor: row.vendor,
    supplierCodeFromOptions: supplierCodeToApi(row.vendor),
    supplierNameFromOptions: vendorLabel[row.vendor],
    positiveProxy: row.forwardProxy ?? '',
    signature: row.signature,
    accessKeyId: '',
    secretKey: '',
    sdkAppId: row.appId ?? '',
    templateCode: row.templateCode ?? '',
    templateContent: row.templateContent ?? '',
    region: '',
    fromEmail: '',
    remark: row.remark ?? '',
    formStatus: row.status,
    scenarioIds: row.scenarioId ? [row.scenarioId] : [],
  };
}

function unwrapRecord(json: unknown): Record<string, unknown> | null {
  const root = (json as any)?.data ?? (json as any)?.result ?? json;
  if (!root || typeof root !== 'object' || Array.isArray(root)) return null;
  const inner = (root as any).account ?? (root as any).detail ?? root;
  if (!inner || typeof inner !== 'object' || Array.isArray(inner)) return null;
  return inner as Record<string, unknown>;
}

/** Wiki：账号列表 + 创建（第一步基本信息，第二步选择应用场景）；对接 MessageAccountController */
export const SmsEmailAccountManagement: React.FC<{
  embedded?: boolean;
}> = ({ embedded = false }) => {
  const { showToast } = useToast();
  const { showConfirm } = useDialog();
  const [rows, setRows] = useState<SmsEmailAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [listVersion, setListVersion] = useState(0);

  const [supplierDraft, setSupplierDraft] = useState('');
  const [messageTypeDraft, setMessageTypeDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState('');
  const [supplierApplied, setSupplierApplied] = useState('');
  /** null 表示「全部」；1/2/3 与接口 messageType 一致（勿用 0 表示全部） */
  const [messageTypeApplied, setMessageTypeApplied] = useState<number | null>(null);
  /** null 表示「全部」；0=禁用、1=启用 等与 options 数值一致 */
  const [statusApplied, setStatusApplied] = useState<number | null>(null);

  const [scenarios, setScenarios] = useState<SmsEmailScenario[]>([]);
  const [scenariosLoading, setScenariosLoading] = useState(false);
  const [formOptions, setFormOptions] = useState<{
    messageTypes: LabelValueOption[];
    suppliers: LabelValueOption[];
    statuses: LabelValueOption[];
  }>({ messageTypes: [], suppliers: [], statuses: [] });
  const [optionsDefaultProviderId, setOptionsDefaultProviderId] = useState<number | undefined>(undefined);
  const [optionsDefaultSupplierName, setOptionsDefaultSupplierName] = useState<string | undefined>(undefined);

  const [modalOpen, setModalOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [draft, setDraft] = useState<WizardDraft>(emptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveExtras, setSaveExtras] = useState<AccountSaveExtras>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const json = await messageAccountApi.options();
        if (cancelled) return;
        setFormOptions(parseMessageAccountFormOptions(json));
        setOptionsDefaultProviderId(parseDefaultProviderIdFromOptions(json));
        setOptionsDefaultSupplierName(parseDefaultSupplierNameFromOptions(json));
      } catch {
        if (!cancelled) {
          setFormOptions({ messageTypes: [], suppliers: [], statuses: [] });
          setOptionsDefaultProviderId(undefined);
          setOptionsDefaultSupplierName(undefined);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** 新增弹窗已打开但 /options 晚到：补全默认供应商 */
  useEffect(() => {
    if (!modalOpen || editingId) return;
    if (formOptions.suppliers.length === 0) return;
    setDraft(d => {
      if ((d.supplierCodeFromOptions ?? '').trim()) return d;
      return applyFirstSupplierOption(d, formOptions.suppliers);
    });
  }, [modalOpen, editingId, formOptions.suppliers]);

  /** 应用场景与「发送场景」同源：pos-message-scene/page 全量（不传 status，含禁用） */
  useEffect(() => {
    if (!modalOpen || (!editingId && wizardStep !== 2)) return;
    let cancelled = false;
    (async () => {
      setScenariosLoading(true);
      try {
        const list = await fetchAllScenesForPicker();
        if (!cancelled) setScenarios(list);
      } catch {
        if (!cancelled) setScenarios([]);
      } finally {
        if (!cancelled) setScenariosLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [modalOpen, editingId, wizardStep]);

  const scenarioRowIds = useMemo(() => scenarios.map(s => s.id), [scenarios]);
  const allScenariosSelected =
    scenarioRowIds.length > 0 && scenarioRowIds.every(id => draft.scenarioIds.includes(id));

  const suppliersForDraftKind = useMemo(
    () => filterSuppliersForKind(formOptions.suppliers, draft.kind),
    [formOptions.suppliers, draft.kind]
  );

  const supplierSelectIndex = useMemo(() => {
    const list = suppliersForDraftKind;
    const code = (draft.supplierCodeFromOptions ?? '').trim().toLowerCase();
    if (!list.length || !code) return -1;
    return list.findIndex(o => supplierOptionMatchesCode(o, code));
  }, [suppliersForDraftKind, draft.supplierCodeFromOptions]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const payload = buildMessageAccountPageBody({
          page: Math.max(0, page - 1),
          size: PAGE_SIZE,
          accountName: '',
          supplierCode: supplierApplied,
          messageType: messageTypeApplied === null ? undefined : messageTypeApplied,
          status: statusApplied === null ? undefined : statusApplied,
          sort: 'createdTime,desc',
        });
        const { items, total: t } = await messageAccountApi.page(payload);
        if (cancelled) return;
        const mapped = items.map(r => mapRawToAccount(r as Record<string, unknown>));
        setRows(mapped);
        setTotal(t);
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
  }, [page, supplierApplied, messageTypeApplied, statusApplied, listVersion]);

  const bumpList = () => setListVersion(v => v + 1);

  const applySearch = () => {
    setSupplierApplied(supplierDraft.trim());
    if (messageTypeDraft === '') {
      setMessageTypeApplied(null);
    } else {
      const mt = Number(messageTypeDraft);
      setMessageTypeApplied(Number.isFinite(mt) ? mt : null);
    }
    if (statusDraft === '') {
      setStatusApplied(null);
    } else {
      const st = Number(statusDraft);
      setStatusApplied(Number.isFinite(st) ? st : null);
    }
    setPage(1);
  };

  const openCreate = () => {
    setEditingId(null);
    setSaveExtras({});
    setDraft(emptyDraft(formOptions.suppliers));
    setWizardStep(1);
    setScenarios([]);
    setModalOpen(true);
  };

  const openEdit = async (row: SmsEmailAccount) => {
    setEditingId(row.id);
    setSaveExtras({});
    setDraft(draftFromAccount(row));
    setWizardStep(1);
    setModalOpen(true);
    try {
      const json = await messageAccountApi.detail(row.id);
      const raw = unwrapRecord(json);
      if (raw) {
        const pid = Number(raw.providerId);
        const providerId = Number.isFinite(pid) ? pid : 0;
        setSaveExtras({
          providerId,
          supplierName: String(raw.supplierName ?? ''),
          templateContent: String(raw.templateContent ?? ''),
          remark: String(raw.remark ?? ''),
        });
        const acc = mapRawToAccount(raw);
        const nextDraft = draftFromAccount(acc);
        const creds = extractDetailCredentialsForDraft(raw, { kind: nextDraft.kind });
        const sid = raw.sceneIds;
        if (Array.isArray(sid) && sid.length > 0) {
          nextDraft.scenarioIds = sid.map(x => String(x)).filter(Boolean);
        }
        const sc = String(raw.supplierCode ?? '').trim().toLowerCase();
        const sn = String(raw.supplierName ?? '').trim();
        setDraft({
          ...nextDraft,
          supplierCodeFromOptions: sc || supplierCodeToApi(nextDraft.vendor),
          supplierNameFromOptions: sn || vendorLabel[nextDraft.vendor],
          providerIdFromOptions: providerId > 0 ? providerId : undefined,
          signature: String(raw.signature ?? nextDraft.signature ?? ''),
          templateCode: String(raw.templateCode ?? nextDraft.templateCode ?? ''),
          templateContent: String(raw.templateContent ?? nextDraft.templateContent ?? ''),
          positiveProxy: String(
            raw.positiveProxy ?? raw.forwardProxy ?? nextDraft.positiveProxy ?? ''
          ),
          accessKeyId: creds.accessKeyId || nextDraft.accessKeyId,
          secretKey: creds.secretKey || nextDraft.secretKey,
          sdkAppId: creds.sdkAppId || nextDraft.sdkAppId,
          region: creds.region || nextDraft.region,
          fromEmail: creds.fromEmail || nextDraft.fromEmail,
        });
        const fromDetail = parseScenesFromApi(raw.scenes);
        if (fromDetail.length) {
          setScenarios(prev => {
            const m = new Map<string, SmsEmailScenario>();
            prev.forEach(s => m.set(s.id, s));
            fromDetail.forEach(s => m.set(s.id, s));
            return Array.from(m.values());
          });
        }
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : '加载详情失败', 'error');
    }
  };

  const step1ValidateOptions = () => ({
    supplierCode: draftSupplierCode(draft),
    hasSupplierOptions: formOptions.suppliers.length > 0,
    hints: draftSupplierResolveHints(draft),
    remarkMaxLen: REMARK_MAX_LEN,
  });

  const validateStep1 = () => {
    const err = validateMessageAccountStep1(draft, step1ValidateOptions());
    if (err) {
      showToast(err, 'error');
      return false;
    }
    const nameDup = rows.some(
      a => a.accountName.trim() === draft.accountName.trim() && a.id !== editingId
    );
    if (nameDup) {
      showToast('账号名称已存在，请更换', 'error');
      return false;
    }
    return true;
  };

  const goNext = () => {
    if (!validateStep1()) return;
    setWizardStep(2);
  };

  const goToScenarioTab = () => {
    if (!validateStep1()) return;
    setWizardStep(2);
  };

  const submitWizard = async () => {
    const submitErr = validateMessageAccountSubmit(draft, step1ValidateOptions());
    if (submitErr) {
      showToast(submitErr, 'error');
      return;
    }
    if (
      rows.some(a => a.accountName.trim() === draft.accountName.trim() && a.id !== editingId)
    ) {
      showToast('账号名称已存在', 'error');
      return;
    }

    setSaving(true);
    try {
      const body = buildAccountSaveBody(draft, {
        editingId,
        providerId: saveExtras.providerId,
        defaultProviderId: optionsDefaultProviderId,
        defaultSupplierName: optionsDefaultSupplierName,
        supplierName: saveExtras.supplierName,
        templateContent: saveExtras.templateContent,
        remark: saveExtras.remark,
      });
      await messageAccountApi.save(body);
      showToast(editingId ? '账号已更新' : '账号已创建', 'success');
      if (!editingId) {
        setPage(1);
      }
      setModalOpen(false);
      bumpList();
    } catch (e) {
      showToast(e instanceof Error ? e.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (row: SmsEmailAccount, next: SmsEmailRecordStatus) => {
    const label = next === 'active' ? '启用' : '禁用';
    if (
      !(await showConfirm({
        title: `${label}账号`,
        message: `确定${label}「${row.accountName}」？`,
        type: next === 'active' ? 'info' : 'warning',
      }))
    ) {
      return;
    }
    try {
      await messageAccountApi.setStatus(row.id, next);
      showToast(`已${label}`, 'success');
      bumpList();
    } catch (e) {
      showToast(e instanceof Error ? e.message : `${label}失败`, 'error');
    }
  };

  const handleDelete = async (row: SmsEmailAccount) => {
    if (
      !(await showConfirm({
        title: '删除账号',
        message: `确定删除账号「${row.accountName}」？删除后不可恢复。`,
        type: 'danger',
      }))
    ) {
      return;
    }
    try {
      await messageAccountApi.remove(row.id);
      showToast('已删除', 'success');
      bumpList();
    } catch (e) {
      showToast(e instanceof Error ? e.message : '删除失败', 'error');
    }
  };

  const filterSection = (
    <div className={smsFilterBarClass}>
      <div className={smsFilterPanelClass}>
        <div className="flex min-w-0 flex-wrap items-end gap-x-4 gap-y-3">
          <div className={`${filterFieldColCls} w-[220px] min-w-[180px]`}>
            <label htmlFor="sms-acct-supplier-filter" className={smsFilterFieldLabelClass}>
              供应商
            </label>
            <SmsFilterSelect
              id="sms-acct-supplier-filter"
              value={supplierDraft}
              onChange={e => setSupplierDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') applySearch();
              }}
            >
              <option value="">全部</option>
              {formOptions.suppliers.map((o, i) => {
                const code =
                  extractSupplierCodeFromOption(o) ??
                  supplierCodeToApi(parseVendor(`${o.label}${String(o.value ?? '')}`));
                if (!String(code ?? '').trim()) return null;
                const c = String(code).trim().toLowerCase();
                return (
                  <option key={`sup_f_${i}_${c}`} value={c}>
                    {supplierOptionLabel(o)}
                  </option>
                );
              })}
            </SmsFilterSelect>
          </div>
          <div className={`${filterFieldColCls} w-[160px]`}>
            <label htmlFor="sms-acct-msg-type" className={smsFilterFieldLabelClass}>
              类型
            </label>
            <SmsFilterSelect
              id="sms-acct-msg-type"
              value={messageTypeDraft}
              onChange={e => setMessageTypeDraft(e.target.value)}
            >
              <option value="">全部</option>
              {formOptions.messageTypes.length > 0
                ? formOptions.messageTypes.map((o, i) => {
                    const n = coerceOptionNumber(o.value);
                    if (n === undefined) return null;
                    return (
                      <option key={`mt_${i}_${n}`} value={String(n)}>
                        {o.label || String(n)}
                      </option>
                    );
                  })
                : FALLBACK_MESSAGE_TYPE_OPTIONS.map(({ label, n }) => (
                    <option key={n} value={String(n)}>
                      {label}
                    </option>
                  ))}
            </SmsFilterSelect>
          </div>
          <div className={`${filterFieldColCls} w-[160px]`}>
            <label htmlFor="sms-acct-status" className={smsFilterFieldLabelClass}>
              状态
            </label>
            <SmsFilterSelect
              id="sms-acct-status"
              value={statusDraft}
              onChange={e => setStatusDraft(e.target.value)}
            >
              <option value="">全部</option>
              {formOptions.statuses.length > 0
                ? formOptions.statuses.map((o, i) => {
                    const n = coerceOptionNumber(o.value);
                    if (n === undefined) return null;
                    return (
                      <option key={`st_${i}_${n}`} value={String(n)}>
                        {o.label || String(n)}
                      </option>
                    );
                  })
                : FALLBACK_STATUS_OPTIONS.map(({ label, n }) => (
                    <option key={n} value={String(n)}>
                      {label}
                    </option>
                  ))}
            </SmsFilterSelect>
          </div>
          <div className="flex shrink-0 flex-wrap items-end gap-2 lg:ml-auto">
            <div className="flex shrink-0 flex-col gap-1">
              <span className={`${smsFilterFieldLabelClass} invisible select-none`} aria-hidden>
                占位
              </span>
              <button
                type="button"
                onClick={applySearch}
                className="inline-flex h-8 shrink-0 items-center justify-center rounded-[6px] bg-primary px-4 text-sm font-normal text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
              >
                查询
              </button>
            </div>
            <div className="flex shrink-0 flex-col gap-1">
              <span className={`${smsFilterFieldLabelClass} invisible select-none`} aria-hidden>
                操作
              </span>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-4 text-sm font-normal text-foreground shadow-sm transition-colors hover:bg-muted"
              >
                <Plus size={14} /> 创建账户
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const emptyText = loading ? '加载中…' : loadError ?? '暂无账号';

  const tableSection = (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className={smsTableTheadClass}>
            <tr>
              <th className={smsTableThClass}>类型</th>
              <th className={smsTableThClass}>账号</th>
              <th className={smsTableThClass}>供应商</th>
              <th className={smsTableThClass}>模板内容</th>
              <th className={smsTableThClass}>状态</th>
              <th className={smsTableThClass}>备注</th>
              <th className={smsTableThClass}>最近修改时间</th>
              <th className={smsTableThClass}>修改人</th>
              <th className={smsTableThClassRight}>操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(row => (
              <tr key={row.id} className="transition-colors hover:bg-muted">
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{accountKindLabel[row.kind]}</td>
                <td className="px-4 py-3 font-medium text-foreground">{row.accountName}</td>
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{vendorLabel[row.vendor]}</td>
                <td
                  className="max-w-[220px] truncate px-4 py-3 text-muted-foreground"
                  title={row.templateContent ?? '—'}
                >
                  {row.templateContent?.trim() ? row.templateContent : '—'}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={row.status} />
                </td>
                <td className="max-w-[140px] truncate px-4 py-3 text-muted-foreground" title={row.remark ?? ''}>
                  {row.remark?.trim() ? row.remark : '—'}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                  {row.updatedAt || '—'}
                </td>
                <td className="max-w-[120px] truncate px-4 py-3 text-muted-foreground" title={row.operatorDisplay}>
                  {row.operatorDisplay}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {row.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => handleStatus(row, 'disabled')}
                      className="text-muted-foreground hover:underline"
                    >
                      禁用
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleStatus(row, 'active')}
                      className="text-primary hover:underline"
                    >
                      启用
                    </button>
                  )}
                  <span className="mx-2 text-border">|</span>
                  <button type="button" onClick={() => openEdit(row)} className="text-primary hover:underline">
                    编辑
                  </button>
                  <span className="mx-2 text-border">|</span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(row)}
                    className="text-destructive hover:underline"
                  >
                    删除
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9}>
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
              <Users className="text-primary" size={22} strokeWidth={2} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">账号</h1>
            </div>
          </div>

          <div className={smsTableCardClass}>
            {filterSection}
            {tableSection}
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div
            className={`flex h-[85dvh] max-h-[85dvh] w-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-lg ${
              wizardStep === 1 ? 'max-w-3xl' : wizardStep === 2 ? 'max-w-2xl' : 'max-w-lg'
            }`}
          >
            <div className="shrink-0 border-b border-border px-4 py-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-foreground">
                  {editingId ? '编辑账号' : '新增账号'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-md p-1 hover:bg-accent"
                >
                  <X size={18} className="text-muted-foreground" />
                </button>
              </div>
              <div className="mt-3 flex gap-0">
                <button
                  type="button"
                  onClick={() => setWizardStep(1)}
                  className={`border-b-2 px-4 py-2 text-sm transition-colors ${
                    wizardStep === 1
                      ? 'border-primary font-medium text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  基础信息
                </button>
                <button
                  type="button"
                  onClick={goToScenarioTab}
                  className={`border-b-2 px-4 py-2 text-sm transition-colors ${
                    wizardStep === 2
                      ? 'border-primary font-medium text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  应用场景
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="space-y-3 p-4">
              {wizardStep === 1 && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
                  <div className={`min-w-0 ${wizardFormSectionClass}`}>
                    <p className={wizardFormSectionTitleClass}>基础信息</p>
                    <div className={wizardFormFieldsClass}>
                  <div>
                    <span className={wizardFormLabelClass}>
                      类型 <ReqStar />
                    </span>
                    <div className="flex flex-wrap gap-3">
                      {(Object.keys(accountKindLabel) as SmsEmailAccountKind[]).map(k => (
                        <label key={k} className={wizardFormRadioLabelClass}>
                          <input
                            type="radio"
                            name="sms-acct-kind"
                            checked={draft.kind === k}
                            onChange={() => setDraft(prev => applyDraftKindChange(prev, k))}
                            className="h-3.5 w-3.5 accent-primary"
                          />
                          <span>{accountKindLabel[k]}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="sms-acct-name" className={wizardFormLabelClass}>
                      账号名称 <ReqStar />
                    </label>
                    <input
                      id="sms-acct-name"
                      value={draft.accountName}
                      onChange={e => setDraft({ ...draft, accountName: e.target.value })}
                      className={wizardFormInputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="sms-acct-supplier" className={wizardFormLabelClass}>
                      供应商 <ReqStar />
                    </label>
                    {formOptions.suppliers.length > 0 ? (
                      <select
                        id="sms-acct-supplier"
                        value={
                          editingId &&
                          supplierSelectIndex < 0 &&
                          (draft.supplierCodeFromOptions ?? '').trim()
                            ? '__saved__'
                            : supplierSelectIndex >= 0
                              ? String(supplierSelectIndex)
                              : ''
                        }
                        onChange={e => {
                          const idx = Number(e.target.value);
                          if (!Number.isFinite(idx) || idx < 0 || e.target.value === '') {
                            setDraft({
                              ...draft,
                              supplierCodeFromOptions: undefined,
                              supplierNameFromOptions: undefined,
                              providerIdFromOptions: undefined,
                            });
                            return;
                          }
                          const opt = suppliersForDraftKind[idx];
                          if (!opt) return;
                          const code =
                            extractSupplierCodeFromOption(opt) ??
                            supplierCodeToApi(parseVendor(`${opt.label}${opt.value ?? ''}`));
                          const name = extractSupplierNameFromOption(opt) || opt.label;
                          setDraft(prev =>
                            withSupplierKindSync({
                              ...prev,
                              supplierCodeFromOptions: code,
                              supplierNameFromOptions: name,
                              providerIdFromOptions: extractProviderIdFromOption(opt),
                              vendor: parseVendor(code),
                            })
                          );
                        }}
                        className={wizardFormInputClass}
                      >
                        <option value="">请选择供应商</option>
                        {editingId &&
                        supplierSelectIndex < 0 &&
                        (draft.supplierCodeFromOptions ?? '').trim() ? (
                          <option value="__saved__">
                            {savedSupplierDisplay(
                              draft.supplierNameFromOptions,
                              draft.supplierCodeFromOptions
                            )}
                          </option>
                        ) : null}
                        {suppliersForDraftKind.length === 0 ? (
                          <option value="" disabled>
                            当前类型暂无可用供应商
                          </option>
                        ) : (
                          suppliersForDraftKind.map((o, i) => (
                            <option key={i} value={i}>
                              {supplierOptionLabel(o)}
                            </option>
                          ))
                        )}
                      </select>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-[11px] text-muted-foreground">暂无列表，临时选择：</p>
                        <div className="flex flex-wrap gap-3">
                          {(Object.keys(vendorLabel) as SmsEmailVendorCode[])
                            .filter(v =>
                              doesSupplierSupportKind(
                                supplierCodeToApi(v),
                                vendorLabel[v],
                                draft.kind
                              )
                            )
                            .map(v => (
                            <label key={v} className={wizardFormRadioLabelClass}>
                              <input
                                type="radio"
                                name="sms-acct-vendor"
                                checked={draft.vendor === v}
                                onChange={() =>
                                  setDraft(prev =>
                                    withSupplierKindSync({
                                      ...prev,
                                      vendor: v,
                                      supplierCodeFromOptions: supplierCodeToApi(v),
                                      supplierNameFromOptions: vendorLabel[v],
                                    })
                                  )
                                }
                                className="h-3.5 w-3.5 accent-primary"
                              />
                              <span>{vendorLabel[v]}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="sms-acct-proxy" className={wizardFormLabelClass}>
                      正向代理
                    </label>
                    <input
                      id="sms-acct-proxy"
                      value={draft.positiveProxy}
                      onChange={e => setDraft({ ...draft, positiveProxy: e.target.value })}
                      placeholder="代理域名"
                      className={wizardFormInputClass}
                    />
                  </div>

                  <div>
                    <span className={wizardFormLabelClass}>
                      状态 <ReqStar />
                    </span>
                    <div className="flex flex-wrap gap-3">
                      {(['active', 'disabled'] as const).map(s => (
                        <label key={s} className={wizardFormRadioLabelClass}>
                          <input
                            type="radio"
                            name="sms-acct-form-status"
                            checked={draft.formStatus === s}
                            onChange={() => setDraft({ ...draft, formStatus: s })}
                            className="h-3.5 w-3.5 accent-primary"
                          />
                          <span>{s === 'active' ? '启用' : '禁用'}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="sms-acct-remark" className={wizardFormLabelClass}>
                      备注
                    </label>
                    <textarea
                      id="sms-acct-remark"
                      value={draft.remark}
                      onChange={e =>
                        setDraft({ ...draft, remark: e.target.value.slice(0, REMARK_MAX_LEN) })
                      }
                      maxLength={REMARK_MAX_LEN}
                      rows={3}
                      className={wizardFormTextareaClass}
                    />
                    <p className="mt-0.5 text-right text-[11px] text-muted-foreground">
                      {draft.remark.length}/{REMARK_MAX_LEN}
                    </p>
                  </div>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <SupplierCredentialPanel
                      draft={draft}
                      setDraft={setDraft}
                      suppliersFromOptions={formOptions.suppliers.length > 0}
                    />
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div>
                  <p className="mb-3 text-sm font-semibold text-foreground">应用场景</p>
                  {scenariosLoading ? (
                    <p className="rounded border border-border bg-muted/30 px-3 py-6 text-center text-sm text-muted-foreground">
                      加载场景列表…
                    </p>
                  ) : scenarios.length > 0 ? (
                    <div className="overflow-hidden rounded border border-border bg-card">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="bg-muted/50">
                            <th className="w-12 border border-border px-3 py-2 align-middle text-center font-normal text-foreground">
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-primary"
                                ref={el => {
                                  if (el) {
                                    el.indeterminate =
                                      draft.scenarioIds.length > 0 && !allScenariosSelected;
                                  }
                                }}
                                checked={allScenariosSelected}
                                onChange={e => {
                                  const checked = e.target.checked;
                                  setDraft(prev => ({
                                    ...prev,
                                    scenarioIds: checked ? [...scenarioRowIds] : [],
                                  }));
                                }}
                                aria-label="全选场景"
                              />
                            </th>
                            <th className="border border-border px-3 py-2 font-normal text-foreground">场景名称</th>
                            <th className="w-[100px] border border-border px-3 py-2 font-normal text-foreground">
                              状态
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {scenarios.map(s => (
                            <tr key={s.id} className="bg-card hover:bg-muted/25">
                              <td className="border border-border px-3 py-2 align-middle text-center">
                                <input
                                  type="checkbox"
                                  className="h-4 w-4 accent-primary"
                                  checked={draft.scenarioIds.includes(s.id)}
                                  onChange={e => {
                                    const checked = e.target.checked;
                                    setDraft(prev => ({
                                      ...prev,
                                      scenarioIds: checked
                                        ? [...new Set([...prev.scenarioIds, s.id])]
                                        : prev.scenarioIds.filter(x => x !== s.id),
                                    }));
                                  }}
                                  aria-label={`选择场景 ${s.name}`}
                                />
                              </td>
                              <td className="border border-border px-3 py-2 text-foreground">
                                {s.name || s.code || s.id}
                              </td>
                              <td className="border border-border px-3 py-2 text-foreground">
                                <span
                                  className={
                                    s.status === 'active' ? 'text-emerald-600' : 'text-muted-foreground'
                                  }
                                >
                                  {scenarioTableStatusLabel[s.status]}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-[12px] leading-relaxed text-amber-800 dark:text-amber-500/90">
                        未能加载发送场景列表（pos-message-scene/page）。请用英文逗号分隔填写场景主键 ID（正整数），对应 save 的
                        sceneIds。
                      </p>
                      <textarea
                        rows={4}
                        value={draft.scenarioIds.join(', ')}
                        onChange={e => {
                          const ids = e.target.value
                            .split(/[,，\s]+/)
                            .map(x => x.trim())
                            .filter(Boolean);
                          setDraft({ ...draft, scenarioIds: ids });
                        }}
                        placeholder="例如：1001, 1002"
                        className="w-full resize-y rounded-md border-2 border-primary/35 bg-card px-3 py-2.5 font-mono text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
            </div>

            <div className="shrink-0 border-t border-border px-4 py-3">
              {!editingId && wizardStep === 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={goNext}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                  >
                    下一步 <ChevronRight size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-muted"
                  >
                    取消
                  </button>
                </div>
              )}
              {!editingId && wizardStep === 2 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void submitWizard()}
                      className="rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
                    >
                      确定
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="rounded-md border border-border bg-background px-4 py-1.5 text-sm text-foreground shadow-sm hover:bg-muted"
                    >
                      取消
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWizardStep(1)}
                    className="text-sm font-normal text-primary hover:text-primary/80 hover:underline"
                  >
                    返回上一步
                  </button>
                </div>
              )}
              {editingId && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void submitWizard()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  >
                    <Save size={14} /> 保存
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-muted"
                  >
                    取消
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
