import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import type { SmsEmailAccount, SmsEmailAccountKind, SmsEmailRecordStatus, SmsEmailScenario } from '../../types';
import {
  kindToMessageType,
  mapRawToAccount,
  messageAccountApi,
  parseMessageAccountFormOptions,
  recordStatusToApi,
  type AccountSceneBindingBody,
  type ProviderFieldDefinition,
  type ProviderOption,
} from '../../services/messageAccountApi';
import { fetchAllScenesForPicker } from '../../services/messageSceneApi';
import { useToast } from '../../contexts/ToastContext';
import { useDialog } from '../../contexts/DialogContext';
import { EmptyState } from '../../components/ui';
import {
  StatusBadge,
  TablePagination,
  accountKindLabel,
  smsFilterBarClass,
  smsFilterControlClass,
  smsFilterFieldLabelClass,
  smsTableCardClass,
  smsTableThClass,
  smsTableThClassRight,
  smsTableTheadClass,
} from './smsEmailUi';

const PAGE_SIZE = 20;
const inputClass =
  'h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
const textareaClass = `${inputClass} min-h-20 py-2`;

type BindingDraft = AccountSceneBindingBody & { sceneName?: string };
type Draft = {
  id?: number;
  kind: SmsEmailAccountKind;
  providerId?: number;
  accountName: string;
  status: SmsEmailRecordStatus;
  remark: string;
  providerConfig: Record<string, unknown>;
  providerSecrets: Record<string, string>;
  configuredSecretKeys: string[];
  resettingSecretKeys: string[];
  clearSecretKeys: string[];
  sceneBindings: BindingDraft[];
};

const emptyDraft = (): Draft => ({
  kind: 'DOMESTIC_SMS',
  accountName: '',
  status: 'active',
  remark: '',
  providerConfig: {},
  providerSecrets: {},
  configuredSecretKeys: [],
  resettingSecretKeys: [],
  clearSecretKeys: [],
  sceneBindings: [],
});

function applyDefaults(provider: ProviderOption | undefined): Record<string, unknown> {
  const config: Record<string, unknown> = {};
  provider?.accountFields.forEach(field => {
    if (!isSecretField(field) && field.defaultValue != null) config[field.key] = field.defaultValue;
  });
  return config;
}

function isSecretField(field: ProviderFieldDefinition): boolean {
  return field.sensitive || field.type === 'PASSWORD';
}

function fieldValue(binding: BindingDraft, field: ProviderFieldDefinition): unknown {
  if (field.key === 'templateCode') return binding.templateCode;
  if (field.key === 'templateContent') return binding.templateContent;
  return binding.sendConfig[field.key];
}

function setBindingField(binding: BindingDraft, field: ProviderFieldDefinition, value: unknown): BindingDraft {
  if (field.key === 'templateCode') return { ...binding, templateCode: String(value ?? '') };
  if (field.key === 'templateContent') return { ...binding, templateContent: String(value ?? '') };
  return { ...binding, sendConfig: { ...binding.sendConfig, [field.key]: value } };
}

function conditionMatches(condition: Record<string, unknown> | undefined, values: Record<string, unknown>): boolean {
  if (!condition || Object.keys(condition).length === 0) return true;
  const field = String(condition.field ?? condition.key ?? '');
  if (field) {
    const actual = values[field];
    if (Array.isArray(condition.in)) return condition.in.some(item => String(item) === String(actual ?? ''));
    if (condition.notEquals !== undefined) return String(actual ?? '') !== String(condition.notEquals);
    const expected = condition.equals ?? condition.value;
    return expected === undefined ? Boolean(actual) : String(actual ?? '') === String(expected);
  }
  return Object.entries(condition).every(([key, expected]) => String(values[key] ?? '') === String(expected));
}

function accountValues(draft: Draft): Record<string, unknown> {
  return { ...draft.providerConfig, ...draft.providerSecrets };
}

function sceneValues(draft: Draft, binding: BindingDraft): Record<string, unknown> {
  return {
    ...accountValues(draft),
    ...binding.sendConfig,
    templateCode: binding.templateCode,
    templateContent: binding.templateContent,
  };
}

function validateDynamicValue(field: ProviderFieldDefinition, value: unknown, required: boolean): string | null {
  const text = String(value ?? '').trim();
  if (required && !text) return `请填写${field.label}`;
  if (!text) return null;
  if (field.maxLength != null && text.length > field.maxLength) return `${field.label}长度不能超过${field.maxLength}`;
  if (field.pattern) {
    try {
      if (!new RegExp(field.pattern).test(text)) return `${field.label}格式不正确`;
    } catch { return `${field.label}校验规则无效`; }
  }
  if (field.type === 'NUMBER' && !Number.isFinite(Number(text))) return `${field.label}必须是数字`;
  if (field.type === 'URL' && !/^(https?:\/\/)?[A-Za-z0-9.-]+(?::\d+)?(?:\/.*)?$/.test(text)) {
    return `${field.label}格式不正确`;
  }
  return null;
}

const DynamicField: React.FC<{
  field: ProviderFieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  configured?: boolean;
  secretLocked?: boolean;
  onReset?: () => void;
  onClear?: () => void;
  required?: boolean;
}> = ({ field, value, onChange, configured, secretLocked, onReset, onClear, required = field.required }) => {
  const secret = isSecretField(field);
  const label = (
    <span className="mb-1 block text-xs font-medium text-foreground">
      {field.label}{required && <span className="ml-0.5 text-red-500">*</span>}
      {secret && configured && <span className="ml-2 text-emerald-600">已配置</span>}
    </span>
  );
  if (secret && secretLocked) {
    return (
      <div>{label}<div className="flex h-9 items-center gap-2 rounded-md border border-border bg-muted/40 px-3">
        <span className="min-w-0 flex-1 text-sm text-muted-foreground">密钥已配置，原值不会回显</span>
        <button type="button" className="shrink-0 text-xs text-primary" onClick={onReset}>重新设置</button>
        <button type="button" className="shrink-0 text-xs text-red-600" onClick={onClear}>清除</button>
      </div></div>
    );
  }
  if (field.type === 'BOOLEAN') {
    return (
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={Boolean(value)} onChange={e => onChange(e.target.checked)} />
        {field.label}
      </label>
    );
  }
  if (field.type === 'SELECT') {
    return (
      <label>{label}<select className={inputClass} value={String(value ?? '')}
        onChange={e => onChange(e.target.value)}>
        <option value="">请选择</option>
        {(field.options ?? []).map((option, index) => (
          <option key={index} value={String(option.value ?? option.key ?? '')}>
            {String(option.label ?? option.name ?? option.value ?? '')}
          </option>
        ))}
      </select></label>
    );
  }
  const control = field.type === 'TEXTAREA' ? (
    <textarea className={textareaClass} value={String(value ?? '')}
      maxLength={field.maxLength} placeholder={field.placeholder}
      onChange={e => onChange(e.target.value)} />
  ) : (
    <input className={inputClass}
      type={secret ? 'password'
        : field.type === 'NUMBER' ? 'number' : field.type === 'URL' ? 'url' : 'text'}
      value={String(value ?? '')} maxLength={field.maxLength} pattern={field.pattern} placeholder={field.placeholder}
      onChange={e => onChange(field.type === 'NUMBER' && e.target.value !== '' ? Number(e.target.value) : e.target.value)} />
  );
  return (
    <label>{label}<div className="flex gap-2">{control}
      {secret && configured && onClear && (
        <button type="button" className="shrink-0 rounded-md border border-red-200 px-2 text-xs text-red-600"
          onClick={onClear}>清除</button>
      )}
    </div></label>
  );
};

export const SmsEmailAccountManagement: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const toast = useToast();
  const { showConfirm } = useDialog();
  const [rows, setRows] = useState<SmsEmailAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [filterName, setFilterName] = useState('');
  const [filterType, setFilterType] = useState<number | undefined>();
  const [filterProvider, setFilterProvider] = useState('');
  const [filterStatus, setFilterStatus] = useState<number | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [scenes, setScenes] = useState<SmsEmailScenario[]>([]);

  const selectedProvider = useMemo(
    () => providers.find(provider => provider.providerId === draft.providerId),
    [providers, draft.providerId]
  );

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const result = await messageAccountApi.page({
        page: page - 1,
        size: PAGE_SIZE,
        accountName: filterName,
        messageType: filterType,
        supplierCode: filterProvider,
        status: filterStatus,
      });
      setRows(result.items);
      setTotal(result.total);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '账号列表加载失败');
    } finally {
      setLoading(false);
    }
  }, [page, filterName, filterType, filterProvider, filterStatus, toast]);

  const loadProviders = useCallback(async (kind: SmsEmailAccountKind) => {
    const raw = await messageAccountApi.options(kindToMessageType(kind));
    return parseMessageAccountFormOptions(raw).suppliers.map(option => option.value);
  }, []);

  useEffect(() => { void loadRows(); }, [loadRows]);
  useEffect(() => { void fetchAllScenesForPicker().then(setScenes).catch(() => setScenes([])); }, []);

  const openCreate = async () => {
    try {
      const options = await loadProviders('DOMESTIC_SMS');
      setProviders(options);
      const provider = options[0];
      setDraft({ ...emptyDraft(), providerId: provider?.providerId, providerConfig: applyDefaults(provider) });
      setModalOpen(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '供应商加载失败');
    }
  };

  const openEdit = async (row: SmsEmailAccount) => {
    try {
      const raw = await messageAccountApi.detail(row.id);
      const account = mapRawToAccount(raw);
      const options = await loadProviders(account.kind);
      setProviders(options);
      setDraft({
        id: Number(account.id),
        kind: account.kind,
        providerId: account.providerId,
        accountName: account.accountName,
        status: account.status,
        remark: account.remark ?? '',
        providerConfig: account.providerConfig ?? {},
        providerSecrets: {},
        configuredSecretKeys: account.configuredSecretKeys ?? [],
        resettingSecretKeys: [],
        clearSecretKeys: [],
        sceneBindings: (account.sceneBindings ?? []).map(binding => ({
          sceneId: binding.sceneId,
          sceneName: binding.sceneName,
          templateCode: binding.templateCode ?? '',
          templateContent: binding.templateContent ?? '',
          sendConfig: binding.sendConfig ?? {},
        })),
      });
      setModalOpen(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '账号详情加载失败');
    }
  };

  const changeKind = async (kind: SmsEmailAccountKind) => {
    const hasDynamicValues = Object.keys(draft.providerConfig).length > 0
      || Object.keys(draft.providerSecrets).length > 0 || draft.sceneBindings.length > 0;
    if (hasDynamicValues) {
      const confirmed = await showConfirm({
        title: '切换消息类型',
        message: '切换后会清空当前供应商参数、密钥和场景模板，是否继续？',
        type: 'warning',
      });
      if (!confirmed) return;
    }
    const options = await loadProviders(kind);
    setProviders(options);
    const provider = options[0];
    setDraft(current => ({
      ...current, kind, providerId: provider?.providerId,
      providerConfig: applyDefaults(provider), providerSecrets: {},
      configuredSecretKeys: [], resettingSecretKeys: [], clearSecretKeys: [], sceneBindings: [],
    }));
  };

  const changeProvider = async (providerId: number) => {
    const hasDynamicValues = Object.keys(draft.providerConfig).length > 0
      || Object.keys(draft.providerSecrets).length > 0 || draft.sceneBindings.length > 0;
    if (hasDynamicValues) {
      const confirmed = await showConfirm({
        title: '切换供应商',
        message: '切换后会清空当前供应商参数和场景模板，是否继续？',
        type: 'warning',
      });
      if (!confirmed) return;
    }
    const provider = providers.find(item => item.providerId === providerId);
    setDraft(current => ({
      ...current, providerId, providerConfig: applyDefaults(provider), providerSecrets: {},
      configuredSecretKeys: [], resettingSecretKeys: [], clearSecretKeys: [], sceneBindings: [],
    }));
  };

  const toggleScene = (scene: SmsEmailScenario, checked: boolean) => {
    setDraft(current => ({
      ...current,
      sceneBindings: checked
        ? [...current.sceneBindings, {
            sceneId: Number(scene.id), sceneName: scene.name,
            templateCode: '', templateContent: '', sendConfig: {},
          }]
        : current.sceneBindings.filter(binding => binding.sceneId !== Number(scene.id)),
    }));
  };

  const validate = (): string | null => {
    if (!draft.accountName.trim()) return '请填写账号名称';
    if (!selectedProvider) return '请选择供应商';
    if (!draft.sceneBindings.length) return '请至少选择一个应用场景';
    const currentAccountValues = accountValues(draft);
    for (const field of selectedProvider.accountFields) {
      if (!conditionMatches(field.visibleWhen, currentAccountValues)) continue;
      const secret = isSecretField(field);
      const value = secret ? draft.providerSecrets[field.key] : draft.providerConfig[field.key];
      const configured = draft.configuredSecretKeys.includes(field.key)
        && !draft.clearSecretKeys.includes(field.key)
        && !draft.resettingSecretKeys.includes(field.key);
      const required = field.required || conditionMatches(field.requiredWhen, currentAccountValues) && Boolean(field.requiredWhen);
      const error = validateDynamicValue(field, value, required && !(secret && configured));
      if (error) return error;
    }
    for (const binding of draft.sceneBindings) {
      const currentSceneValues = sceneValues(draft, binding);
      for (const field of selectedProvider.sceneFields) {
        if (!conditionMatches(field.visibleWhen, currentSceneValues)) continue;
        const required = field.required || conditionMatches(field.requiredWhen, currentSceneValues) && Boolean(field.requiredWhen);
        const error = validateDynamicValue(field, fieldValue(binding, field), required);
        if (error) return `“${binding.sceneName}”：${error}`;
      }
    }
    return null;
  };

  const save = async () => {
    const error = validate();
    if (error) { toast.error(error); return; }
    setSaving(true);
    try {
      await messageAccountApi.save({
        ...(draft.id ? { id: draft.id } : {}),
        providerId: draft.providerId!,
        accountName: draft.accountName.trim(),
        messageType: kindToMessageType(draft.kind),
        providerConfig: draft.providerConfig,
        providerSecrets: draft.providerSecrets,
        clearSecretKeys: draft.clearSecretKeys,
        sceneBindings: draft.sceneBindings.map(({ sceneName: _sceneName, ...binding }) => binding),
        status: recordStatusToApi(draft.status),
        remark: draft.remark.trim(),
        createdBy: '',
        updatedBy: '',
      });
      toast.success(draft.id ? '账号已更新' : '账号已创建');
      setModalOpen(false);
      await loadRows();
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: SmsEmailAccount) => {
    if (!await showConfirm({ title: '删除账号', message: `确定删除“${row.accountName}”吗？`, type: 'danger' })) return;
    try { await messageAccountApi.remove(row.id); toast.success('账号已删除'); await loadRows(); }
    catch (error) { toast.error(error instanceof Error ? error.message : '删除失败'); }
  };

  const toggleStatus = async (row: SmsEmailAccount) => {
    const next = row.status === 'active' ? 'disabled' : 'active';
    try { await messageAccountApi.setStatus(row.id, next); await loadRows(); }
    catch (error) { toast.error(error instanceof Error ? error.message : '状态修改失败'); }
  };

  return (
    <div className={embedded ? '' : 'p-6'}>
      <div className="mb-4 flex items-center justify-between">
        {!embedded && <div><h1 className="text-xl font-semibold">短信邮件账号</h1>
          <p className="text-sm text-muted-foreground">供应商参数由后端能力描述器动态生成</p></div>}
        <button type="button" onClick={() => void openCreate()}
          className="ml-auto inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          <Plus size={16} />新增账号
        </button>
      </div>

      <div className={smsTableCardClass}>
        <div className={smsFilterBarClass}>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1"><span className={smsFilterFieldLabelClass}>账号名称</span>
              <input className={smsFilterControlClass} value={filterName} onChange={e => setFilterName(e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className={smsFilterFieldLabelClass}>消息类型</span>
              <select className={smsFilterControlClass} value={filterType ?? ''} onChange={e => setFilterType(e.target.value ? Number(e.target.value) : undefined)}>
                <option value="">全部</option><option value="1">国内短信</option><option value="2">国际短信</option><option value="3">邮件</option>
              </select></label>
            <label className="flex flex-col gap-1"><span className={smsFilterFieldLabelClass}>供应商编码</span>
              <input className={smsFilterControlClass} value={filterProvider} onChange={e => setFilterProvider(e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className={smsFilterFieldLabelClass}>状态</span>
              <select className={smsFilterControlClass} value={filterStatus ?? ''} onChange={e => setFilterStatus(e.target.value ? Number(e.target.value) : undefined)}>
                <option value="">全部</option><option value="1">启用</option><option value="0">停用</option>
              </select></label>
            <button type="button" className="h-8 rounded-md bg-primary px-4 text-sm text-primary-foreground"
              onClick={() => { setPage(1); void loadRows(); }}>查询</button>
          </div>
        </div>
        {loading ? <div className="p-10 text-center text-sm text-muted-foreground">加载中…</div>
          : rows.length === 0 ? <EmptyState text="暂无账号" />
          : <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className={smsTableTheadClass}><tr>
              <th className={smsTableThClass}>类型</th><th className={smsTableThClass}>账号</th>
              <th className={smsTableThClass}>供应商</th><th className={smsTableThClass}>场景</th>
              <th className={smsTableThClass}>健康状态</th><th className={smsTableThClass}>状态</th>
              <th className={smsTableThClass}>最近修改</th><th className={smsTableThClassRight}>操作</th>
            </tr></thead>
            <tbody>{rows.map(row => <tr key={row.id} className="border-b border-border last:border-0">
              <td className="px-4 py-3">{accountKindLabel[row.kind]}</td>
              <td className="px-4 py-3 font-medium">{row.accountName}</td>
              <td className="px-4 py-3">{row.providerName ?? row.providerCode}</td>
              <td className="px-4 py-3">{row.sceneBindings?.map(item => item.sceneName).filter(Boolean).join('、') || '—'}</td>
              <td className="px-4 py-3 text-xs">{row.healthStatus ?? 'HEALTHY'}</td>
              <td className="px-4 py-3"><button type="button" onClick={() => void toggleStatus(row)}><StatusBadge status={row.status} /></button></td>
              <td className="px-4 py-3 text-muted-foreground">{row.updatedAt}</td>
              <td className="px-4 py-3 text-right"><button className="mr-3 text-primary" onClick={() => void openEdit(row)}>编辑</button>
                <button className="text-red-600" onClick={() => void remove(row)}>删除</button></td>
            </tr>)}</tbody>
          </table></div>}
        <TablePagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </div>

      {modalOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
        <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl border border-border bg-card shadow-xl">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-5 py-4">
            <div><h2 className="font-semibold">{draft.id ? '编辑账号' : '新增账号'}</h2>
              <p className="text-xs text-muted-foreground">不同供应商自动显示不同参数</p></div>
            <button onClick={() => setModalOpen(false)}><X size={20} /></button>
          </div>
          <div className="space-y-5 p-5">
            <section className="grid gap-4 rounded-lg border border-border p-4 md:grid-cols-2">
              <label><span className="mb-1 block text-xs font-medium">消息类型*</span>
                <select className={inputClass} value={draft.kind}
                  onChange={e => void changeKind(e.target.value as SmsEmailAccountKind)}>
                  {Object.entries(accountKindLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select></label>
              <label><span className="mb-1 block text-xs font-medium">供应商*</span>
                <select className={inputClass} value={draft.providerId ?? ''}
                  onChange={e => void changeProvider(Number(e.target.value))}>
                  {providers.map(provider => <option key={provider.providerId} value={provider.providerId}>{provider.providerName}</option>)}
                </select></label>
              <label><span className="mb-1 block text-xs font-medium">账号名称*</span>
                <input className={inputClass} value={draft.accountName}
                  onChange={e => setDraft(current => ({ ...current, accountName: e.target.value }))} /></label>
              <label><span className="mb-1 block text-xs font-medium">状态</span>
                <select className={inputClass} value={draft.status}
                  onChange={e => setDraft(current => ({ ...current, status: e.target.value as SmsEmailRecordStatus }))}>
                  <option value="active">启用</option><option value="disabled">停用</option>
                </select></label>
              <label className="md:col-span-2"><span className="mb-1 block text-xs font-medium">备注</span>
                <textarea className={textareaClass} maxLength={30} value={draft.remark}
                  onChange={e => setDraft(current => ({ ...current, remark: e.target.value }))} /></label>
            </section>

            <section className="rounded-lg border border-border p-4">
              <h3 className="mb-3 text-sm font-semibold">{selectedProvider?.providerName ?? '供应商'}账号参数</h3>
              <div className="grid gap-4 md:grid-cols-2">
                {selectedProvider?.accountFields.filter(field => conditionMatches(field.visibleWhen, accountValues(draft))).map(field => <DynamicField key={field.key} field={field}
                  value={isSecretField(field) ? draft.providerSecrets[field.key] : draft.providerConfig[field.key]}
                  required={field.required || conditionMatches(field.requiredWhen, accountValues(draft)) && Boolean(field.requiredWhen)}
                  configured={draft.configuredSecretKeys.includes(field.key)
                    && !draft.clearSecretKeys.includes(field.key)
                    && !draft.resettingSecretKeys.includes(field.key)}
                  secretLocked={isSecretField(field)
                    && draft.configuredSecretKeys.includes(field.key)
                    && !draft.clearSecretKeys.includes(field.key)
                    && !draft.resettingSecretKeys.includes(field.key)}
                  onReset={() => setDraft(current => ({
                    ...current,
                    resettingSecretKeys: Array.from(new Set([...current.resettingSecretKeys, field.key])),
                    clearSecretKeys: current.clearSecretKeys.filter(key => key !== field.key),
                  }))}
                  onChange={value => setDraft(current => isSecretField(field)
                    ? { ...current, providerSecrets: { ...current.providerSecrets, [field.key]: String(value ?? '') },
                        clearSecretKeys: current.clearSecretKeys.filter(key => key !== field.key) }
                    : { ...current, providerConfig: { ...current.providerConfig, [field.key]: value } })}
                  onClear={() => setDraft(current => ({
                    ...current, providerSecrets: Object.fromEntries(
                      Object.entries(current.providerSecrets).filter(([key]) => key !== field.key)),
                    resettingSecretKeys: current.resettingSecretKeys.filter(key => key !== field.key),
                    clearSecretKeys: Array.from(new Set([...current.clearSecretKeys, field.key])),
                  }))} />)}
              </div>
            </section>

            <section className="rounded-lg border border-border p-4">
              <h3 className="mb-3 text-sm font-semibold">应用场景与模板</h3>
              <div className="mb-4 flex flex-wrap gap-3">
                {scenes.map(scene => {
                  const checked = draft.sceneBindings.some(binding => binding.sceneId === Number(scene.id));
                  return <label key={scene.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
                    <input type="checkbox" checked={checked} onChange={e => toggleScene(scene, e.target.checked)} />{scene.name}
                  </label>;
                })}
              </div>
              <div className="space-y-4">{draft.sceneBindings.map(binding => <div key={binding.sceneId} className="rounded-lg bg-muted/40 p-4">
                <div className="mb-3 flex items-center justify-between"><h4 className="text-sm font-medium">{binding.sceneName}</h4>
                  <button type="button" className="text-red-600" onClick={() => setDraft(current => ({
                    ...current, sceneBindings: current.sceneBindings.filter(item => item.sceneId !== binding.sceneId),
                  }))}><Trash2 size={15} /></button></div>
                <div className="grid gap-4 md:grid-cols-2">
                  {selectedProvider?.sceneFields.filter(field => conditionMatches(field.visibleWhen, sceneValues(draft, binding))).map(field => <DynamicField key={field.key} field={field}
                    value={fieldValue(binding, field)}
                    required={field.required || conditionMatches(field.requiredWhen, sceneValues(draft, binding)) && Boolean(field.requiredWhen)}
                    onChange={value => setDraft(current => ({
                      ...current,
                      sceneBindings: current.sceneBindings.map(item =>
                        item.sceneId === binding.sceneId ? setBindingField(item, field, value) : item),
                    }))} />)}
                </div>
              </div>)}</div>
            </section>
          </div>
          <div className="sticky bottom-0 flex justify-end gap-3 border-t border-border bg-card px-5 py-4">
            <button className="rounded-md border border-border px-4 py-2 text-sm" onClick={() => setModalOpen(false)}>取消</button>
            <button className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
              disabled={saving} onClick={() => void save()}><Save size={16} />{saving ? '保存中…' : '保存'}</button>
          </div>
        </div>
      </div>}
    </div>
  );
};
