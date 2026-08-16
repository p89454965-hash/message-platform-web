import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Play, Send } from 'lucide-react';
import { httpClient } from '../../services/httpClient';
import { messageSceneApi } from '../../services/messageSceneApi';
import { useToast } from '../../contexts/ToastContext';
import type { SmsEmailScenario } from '../../types';

type MessageType = '1' | '2' | '3';

const messageTypeOptions: { value: MessageType; label: string }[] = [
  { value: '1', label: '国内短信' },
  { value: '2', label: '国际短信' },
  { value: '3', label: '邮件' },
];

const defaultParams = '{\n  "code": "123456"\n}';

type AccountOption = {
  id: string;
  label: string;
  supplierName: string;
  messageType: number;
};

export const SmsEmailTestSend: React.FC = () => {
  const { showToast } = useToast();
  const [appId, setAppId] = useState('mock_user_100000001');
  const [sceneCode, setSceneCode] = useState('MOBILE_LOGIN_REGISTER');
  const [messageType, setMessageType] = useState<MessageType>('1');
  const [receiver, setReceiver] = useState('');
  const [areaCode, setAreaCode] = useState('');
  const [accountId, setAccountId] = useState('');
  const [content, setContent] = useState('');
  const [templateParamText, setTemplateParamText] = useState(defaultParams);
  const [loading, setLoading] = useState(false);
  const [sceneOptions, setSceneOptions] = useState<SmsEmailScenario[]>([]);
  const [accountOptions, setAccountOptions] = useState<AccountOption[]>([]);
  const [loadingScenes, setLoadingScenes] = useState(false);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [result, setResult] = useState<unknown>(null);

  useEffect(() => {
    let ignore = false;
    setLoadingScenes(true);
    messageSceneApi.active()
      .then(items => {
        if (ignore) return;
        setSceneOptions(items);
        if ((!sceneCode.trim() || !items.some(item => item.code === sceneCode)) && items[0]?.code) {
          setSceneCode(items[0].code);
        }
      })
      .catch((error: any) => {
        if (!ignore) showToast(error?.message || '加载场景失败', 'error');
      })
      .finally(() => {
        if (!ignore) setLoadingScenes(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    setAccountId('');
    setAccountOptions([]);
    if (!sceneCode.trim()) {
      return () => {
        ignore = true;
      };
    }
    setLoadingAccounts(true);
    httpClient('/test/message-server/resolveSceneAccounts', {
      method: 'POST',
      body: JSON.stringify({
        sceneCode: sceneCode.trim(),
        messageType: Number(messageType),
      }),
    })
      .then(async response => {
        const text = await response.text();
        const data = text ? JSON.parse(text) : [];
        if (!response.ok) {
          throw new Error(data?.errorMessage || data?.message || text || `请求失败 (${response.status})`);
        }
        return Array.isArray(data) ? data : [];
      })
      .then(items => {
        if (ignore) return;
        setAccountOptions(items.map(mapAccountOption).filter(Boolean) as AccountOption[]);
      })
      .catch((error: any) => {
        if (!ignore) showToast(error?.message || '加载账号失败', 'error');
      })
      .finally(() => {
        if (!ignore) setLoadingAccounts(false);
      });
    return () => {
      ignore = true;
    };
  }, [sceneCode, messageType]);

  const parsedTemplateParam = useMemo(() => {
    try {
      return templateParamText.trim() ? JSON.parse(templateParamText) : {};
    } catch {
      return null;
    }
  }, [templateParamText]);

  const submit = async () => {
    if (!appId.trim()) {
      showToast('appId不能为空', 'error');
      return;
    }
    if (!sceneCode.trim()) {
      showToast('请选择场景', 'error');
      return;
    }
    if (!receiver.trim()) {
      showToast('接收人不能为空', 'error');
      return;
    }
    if (messageType === '2' && !areaCode.trim()) {
      showToast('国际短信需要填写区号', 'error');
      return;
    }
    if (parsedTemplateParam === null) {
      showToast('模板参数不是合法 JSON', 'error');
      return;
    }

    setLoading(true);
    setResult(null);
    try {
      const body: Record<string, unknown> = {
        appId: appId.trim(),
        requestId: typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `web-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        sceneCode: sceneCode.trim(),
        receiver: receiver.trim(),
        messageType: Number(messageType),
        templateParam: parsedTemplateParam,
        source: 'message-platform-web',
      };
      if (areaCode.trim()) body.areaCode = areaCode.trim();
      if (accountId.trim()) body.accountId = Number(accountId.trim());
      if (content.trim()) body.content = content.trim();

      const response = await httpClient('/test/message-server/send/sms', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const text = await response.text();
      const data = text ? JSON.parse(text) : {};
      setResult(data);
      if (!response.ok) {
        throw new Error(data?.errorMessage || data?.message || text || `请求失败 (${response.status})`);
      }
      showToast('测试发送已提交', 'success');
    } catch (error: any) {
      showToast(error?.message || '测试发送失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-4 pt-8 sm:px-6 sm:pt-10">
      <header>
        <h1 className="flex items-center gap-2 text-lg font-bold text-foreground">
          <Play size={20} className="text-primary" aria-hidden />
          测试发送
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          按场景和消息类型选择可用账号，调用消息发送链路。
        </p>
      </header>

      <section className="rounded-md border border-border bg-card shadow-sm">
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <Field label="App ID">
            <input value={appId} onChange={e => setAppId(e.target.value)} className="form-input" />
          </Field>
          <Field label="场景">
            <select
              value={sceneCode}
              onChange={e => setSceneCode(e.target.value)}
              className="form-input"
              required
            >
              <option value="">{loadingScenes ? '加载中...' : '请选择场景'}</option>
              {sceneOptions.map(item => (
                <option key={item.id || item.code} value={item.code}>
                  {item.name ? `${item.name}（${item.code}）` : item.code}
                </option>
              ))}
            </select>
          </Field>
          <Field label="消息类型">
            <select value={messageType} onChange={e => setMessageType(e.target.value as MessageType)} className="form-input">
              {messageTypeOptions.map(item => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </Field>
          <Field label="接收人">
            <input value={receiver} onChange={e => setReceiver(e.target.value)} className="form-input" placeholder="手机号或邮箱" />
          </Field>
          <Field label="国际区号">
            <input value={areaCode} onChange={e => setAreaCode(e.target.value)} className="form-input" placeholder="国际短信填写，如 +60" />
          </Field>
          <Field label="指定账号">
            <select
              value={accountId}
              onChange={e => setAccountId(e.target.value)}
              className="form-input"
              disabled={!sceneCode.trim() || loadingAccounts}
            >
              <option value="">
                {loadingAccounts ? '加载中...' : '不指定账号'}
              </option>
              {accountOptions.map(item => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="自由内容">
            <textarea value={content} onChange={e => setContent(e.target.value)} className="form-input min-h-28 resize-y" placeholder="可选，不填时使用账号模板内容" />
          </Field>
          <Field label="模板参数 JSON">
            <textarea value={templateParamText} onChange={e => setTemplateParamText(e.target.value)} className="form-input min-h-28 resize-y font-mono" />
          </Field>
        </div>
        <div className="flex items-center justify-end border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={submit}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            发送
          </button>
        </div>
      </section>

      {result !== null && (
        <section className="rounded-md border border-border bg-card p-5 shadow-sm">
          <div className="mb-3 text-sm font-semibold text-foreground">返回结果</div>
          <pre className="max-h-80 overflow-auto rounded-md bg-muted p-4 text-xs text-foreground">
            {JSON.stringify(result, null, 2)}
          </pre>
        </section>
      )}
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="space-y-1.5">
    <span className="text-xs font-medium text-muted-foreground">{label}</span>
    {children}
  </label>
);

function mapAccountOption(raw: Record<string, unknown>): AccountOption | null {
  const id = String(raw.id ?? '').trim();
  if (!id) return null;
  const accountName = String(raw.accountName ?? raw.name ?? '').trim();
  const supplierName = String(raw.supplierName ?? raw.supplierCode ?? '').trim();
  const messageType = Number(raw.messageType ?? 0);
  return {
    id,
    label: [accountName || `账号 ${id}`, supplierName].filter(Boolean).join(' / '),
    supplierName,
    messageType,
  };
}
