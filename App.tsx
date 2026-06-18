import React, { useMemo, useState } from 'react';
import { Bell, ChevronDown, Layers, LockKeyhole, LogIn, Mail } from 'lucide-react';
import { SmsEmailHub } from './pages/sms-email/SmsEmailHub';
import { SmsEmailSendRecords } from './pages/sms-email/SmsEmailSendRecords';
import { SmsEmailMonitor } from './pages/sms-email/SmsEmailMonitor';
import { SmsEmailTestSend } from './pages/sms-email/SmsEmailTestSend';

type MenuKey = 'sms-email' | 'records' | 'monitor' | 'test-send';

const menuItems: { key: MenuKey; label: string; icon: React.ReactNode }[] = [
  { key: 'sms-email', label: '短信/邮件账号配置', icon: <Bell size={15} /> },
  { key: 'test-send', label: '短信/邮件发送', icon: <Bell size={15} /> },
  { key: 'records', label: '短信/邮件发送记录', icon: <Bell size={15} /> },
  { key: 'monitor', label: '短信/邮件监测', icon: <Bell size={15} /> },
];

const DEFAULT_USERNAME = 'admin';
const DEFAULT_PASSWORD = '123456';

export const App: React.FC = () => {
  const [loggedIn, setLoggedIn] = useState(() => localStorage.getItem('message_platform_logged_in') === '1');
  const [username, setUsername] = useState(DEFAULT_USERNAME);
  const [password, setPassword] = useState(DEFAULT_PASSWORD);
  const [loginError, setLoginError] = useState('');
  const [active, setActive] = useState<MenuKey>('sms-email');

  const content = useMemo(() => {
    switch (active) {
      case 'records':
        return <SmsEmailSendRecords />;
      case 'monitor':
        return <SmsEmailMonitor />;
      case 'test-send':
        return <SmsEmailTestSend />;
      default:
        return <SmsEmailHub />;
    }
  }, [active]);

  const handleLogin = (event: React.FormEvent) => {
    event.preventDefault();
    if (username.trim() !== DEFAULT_USERNAME || password !== DEFAULT_PASSWORD) {
      setLoginError(`默认账号密码：admin / 123456`);
      return;
    }
    localStorage.setItem('message_platform_logged_in', '1');
    setLoginError('');
    setLoggedIn(true);
  };

  if (!loggedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
        <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
              <LockKeyhole size={20} />
            </div>
            <div>
              <h1 className="text-lg font-semibold">消息中心登录</h1>
              <p className="text-xs text-muted-foreground">使用默认账号密码进入系统</p>
            </div>
          </div>

          <form className="space-y-4" onSubmit={handleLogin}>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">账号</span>
              <input
                value={username}
                onChange={event => setUsername(event.target.value)}
                className="form-input"
                autoComplete="username"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">密码</span>
              <input
                value={password}
                onChange={event => setPassword(event.target.value)}
                className="form-input"
                type="password"
                autoComplete="current-password"
              />
            </label>
            {loginError && <div className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-600">{loginError}</div>}
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              <LogIn size={16} />
              登录
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed left-0 top-0 z-20 h-screen w-64 border-r border-border bg-card">
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
            <Layers size={19} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-base font-semibold">三方管理</div>
            <div className="truncate text-xs uppercase tracking-[0.24em] text-muted-foreground">MESSAGE HUB</div>
          </div>
        </div>

        <nav className="px-3 py-5">
          <div className="mb-3 flex items-center justify-between rounded-md px-2 py-2 text-sm font-medium text-foreground">
            <span className="inline-flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
                <Layers size={16} />
              </span>
              三方管理
            </span>
            <ChevronDown size={15} className="text-primary" />
          </div>

          <div className="ml-5 space-y-1 border-l border-border pl-5">
            {menuItems.map(item => {
              const selected = active === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActive(item.key)}
                  className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm transition ${
                    selected
                      ? 'bg-primary/10 font-medium text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                  }`}
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-md border ${
                    selected ? 'border-primary/20 bg-primary text-primary-foreground' : 'border-red-100 bg-red-50 text-red-500'
                  }`}>
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </aside>

      <main className="min-h-screen pl-64">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-border bg-card/95 px-6 backdrop-blur">
          <div>
            <div className="text-xs text-primary">控制台</div>
            <div className="text-sm font-medium">消息中心</div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground">
            <Mail size={14} />
            admin
          </div>
        </header>
        {content}
      </main>
    </div>
  );
};
