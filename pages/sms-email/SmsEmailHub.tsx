import React, { useEffect, useState } from 'react';
import { Mail } from 'lucide-react';
import { SmsEmailAccountManagement } from './SmsEmailAccountManagement';
import { SmsEmailScenarioManagement } from './SmsEmailScenarioManagement';

/** Wiki：账号 | 发送场景（发送记录由侧栏「三方管理 → 发送记录」进入独立页） */
export type SmsEmailHubTab = 'accounts' | 'scenarios';

const TAB_META: { id: SmsEmailHubTab; label: string }[] = [
  { id: 'accounts', label: '账号' },
  { id: 'scenarios', label: '发送场景' },
];

/**
 * 与 mos `MessageCenter` 一致：页头独立一行；下方单独白卡承载 Tab + 内容。
 * 仅含账号 / 发送场景；发送记录在全局侧栏单独入口。
 */
export const SmsEmailHub: React.FC<{ initialTab?: SmsEmailHubTab }> = ({ initialTab = 'accounts' }) => {
  const [tab, setTab] = useState<SmsEmailHubTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 pb-4 pt-8 sm:space-y-6 sm:px-6 sm:pt-10">
      <header className="shrink-0">
        <h1 className="flex items-center gap-2 text-lg font-bold text-foreground">
          <Mail size={20} className="text-primary" aria-hidden />
          短信邮件
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          管理站点短信与邮件下发、三方账号及发送场景配置。
        </p>
      </header>

      <div className="flex flex-col overflow-hidden rounded-md border border-border bg-card shadow-sm">
        {/* Tab 高亮跟随主题 primary（与页头图标、侧栏一致），不用硬编码 Ant 蓝 */}
        <div className="flex items-end border-b border-border bg-card px-2">
          <div className="flex min-w-0 flex-1 flex-nowrap gap-1 overflow-x-auto">
            {TAB_META.map(({ id, label }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`relative shrink-0 border-b-2 px-4 py-3 text-sm transition-colors -mb-px sm:px-5 ${
                    active
                      ? 'border-primary font-medium text-primary'
                      : 'border-transparent font-normal text-muted-foreground hover:text-primary'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-hidden">
          {tab === 'accounts' && <SmsEmailAccountManagement embedded />}
          {tab === 'scenarios' && <SmsEmailScenarioManagement embedded />}
        </div>
      </div>
    </div>
  );
};
