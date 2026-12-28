import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { ShoppingBag, BarChart3, Store, Settings, LogOut, Globe, Wifi } from 'lucide-react';
import { Lang, translations } from './i18n';
import { apiFetch, getToken, setToken } from './api';
import { Branch, SupplyOrder } from './types';
import { LiveOrdersTab } from './components/LiveOrdersTab';
import { AnalyticsTab } from './components/AnalyticsTab';
import { BranchesProductsTab } from './components/BranchesProductsTab';
import { SettingsStorageTab } from './components/SettingsStorageTab';

type Tab = 'orders' | 'analytics' | 'branches' | 'settings';

export function App() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('admin_lang') as Lang) || 'ru');
  const [authed, setAuthed] = useState<boolean>(() => Boolean(getToken()));
  const [tab, setTab] = useState<Tab>('orders');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [orders, setOrders] = useState<SupplyOrder[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [socketConnected, setSocketConnected] = useState(false);

  const t = translations[lang];

  useEffect(() => {
    localStorage.setItem('admin_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const loadInitialData = async () => {
    const [oRes, bRes] = await Promise.all([
      apiFetch<{ orders: SupplyOrder[] }>('/api/admin/orders'),
      apiFetch<{ branches: Branch[] }>('/api/admin/branches'),
    ]);
    setOrders(oRes.orders);
    setBranches(bRes.branches);
  };

  useEffect(() => {
    if (!authed) return;
    loadInitialData().catch(console.error);

    const socketUrl = import.meta.env.VITE_API_URL || window.location.origin;
    const socket = io(socketUrl, {
      auth: { token: getToken() },
    });
    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('order:created', (newOrder: SupplyOrder) => {
      setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
    });
    socket.on('order:updated', (updated: SupplyOrder) => {
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    });
    socket.on('order:deleted', ({ id }: { id: string }) => {
      setOrders((prev) => prev.filter((o) => o.id !== id));
    });

    return () => {
      socket.disconnect();
    };
  }, [authed]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiFetch<{ token: string }>('/api/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setToken(res.token);
      setAuthed(true);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setAuthed(false);
  };

  const LangSwitcher = () => (
    <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
      <Globe className="w-4 h-4 text-slate-500 mx-1" />
      {(['ar', 'ru', 'en'] as Lang[]).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={`px-2 py-1 rounded text-xs font-bold uppercase ${
            lang === l ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-slate-100 p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 p-8 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-3xl">🥙</span>
              <div>
                <h1 className="font-bold text-xl text-slate-900">{t.appTitle}</h1>
                <p className="text-xs text-slate-500">{t.adminPanel}</p>
              </div>
            </div>
            <LangSwitcher />
          </div>

          <h2 className="font-semibold text-lg text-slate-800">{t.loginTitle}</h2>
          {loginError && <div className="text-sm text-red-600 bg-red-50 p-3 rounded-lg">{loginError}</div>}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">{t.username}</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">{t.password}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm"
            >
              {t.loginBtn}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🥙</span>
            <div>
              <h1 className="font-bold text-slate-900">{t.appTitle}</h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{t.adminPanel}</span>
                {socketConnected && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                    <Wifi className="w-3 h-3" /> {t.liveConnected}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <LangSwitcher />
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700"
            >
              <LogOut className="w-4 h-4" /> {t.logout}
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {[
            { id: 'orders', label: t.liveOrders, icon: ShoppingBag },
            { id: 'analytics', label: t.analytics, icon: BarChart3 },
            { id: 'branches', label: t.branchesProducts, icon: Store },
            { id: 'settings', label: t.settingsStorage, icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${
                  active
                    ? 'border-orange-600 text-orange-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto p-4 md:p-6 flex-1">
        {tab === 'orders' && (
          <LiveOrdersTab
            lang={lang}
            orders={orders}
            branches={branches}
            onOrderUpdated={(updated) => setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))}
            onOrderDeleted={(id) => setOrders((prev) => prev.filter((o) => o.id !== id))}
          />
        )}
        {tab === 'analytics' && <AnalyticsTab lang={lang} branches={branches} />}
        {tab === 'branches' && (
          <BranchesProductsTab
            lang={lang}
            branches={branches}
            onRefreshBranches={() =>
              apiFetch<{ branches: Branch[] }>('/api/admin/branches').then((r) => setBranches(r.branches))
            }
          />
        )}
        {tab === 'settings' && <SettingsStorageTab lang={lang} />}
      </main>
    </div>
  );
}

export default App;
