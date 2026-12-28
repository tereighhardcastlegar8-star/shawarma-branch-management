import React, { useEffect, useState } from 'react';
import { Send, Trash2, Database, Download, CheckCircle, KeyRound, UserPlus, Shield, Save } from 'lucide-react';
import { Lang, translations } from '../i18n';
import { apiFetch, downloadCsv } from '../api';

interface Props {
  lang: Lang;
}

interface StorageStatus {
  retentionDays: number;
  lastCleanupAt: string | null;
  counts: {
    orders: number;
    cashflows: number;
    logs: number;
    branches: number;
    products: number;
  };
}

interface AdminAccount {
  id: string;
  username: string;
  isHidden: boolean;
  createdAt: string;
}

export const SettingsStorageTab: React.FC<Props> = ({ lang }) => {
  const t = translations[lang];
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [storage, setStorage] = useState<StorageStatus | null>(null);

  // Change own password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Multi-admin management
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [callerIsHidden, setCallerIsHidden] = useState(false);
  const [newAdminUser, setNewAdminUser] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [newAdminHidden, setNewAdminHidden] = useState(false);
  const [adminPasswords, setAdminPasswords] = useState<Record<string, string>>({});

  const showOk = (text: string) => {
    setErrMsg('');
    setMsg(text);
    setTimeout(() => setMsg(''), 3500);
  };

  const showErr = (text: string) => {
    setMsg('');
    setErrMsg(text);
    setTimeout(() => setErrMsg(''), 4000);
  };

  const loadAll = async () => {
    const [sRes, stRes, aRes] = await Promise.all([
      apiFetch<{ telegram_bot_token: string; telegram_chat_id: string }>('/api/admin/settings'),
      apiFetch<StorageStatus>('/api/admin/storage-status'),
      apiFetch<{ admins: AdminAccount[]; callerIsHidden: boolean }>('/api/admin/admins'),
    ]);
    setToken(sRes.telegram_bot_token);
    setChatId(sRes.telegram_chat_id);
    setStorage(stRes);
    setAdmins(aRes.admins);
    setCallerIsHidden(aRes.callerIsHidden);
  };

  useEffect(() => {
    loadAll().catch(console.error);
  }, []);

  const saveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ telegram_bot_token: token, telegram_chat_id: chatId }),
      });
      showOk('Сохранено!');
    } catch (err) {
      showErr(err instanceof Error ? err.message : 'Ошибка');
    }
  };

  const testTelegram = async () => {
    try {
      await apiFetch('/api/admin/settings/test-telegram', { method: 'POST' });
      showOk('Тестовое сообщение отправлено!');
    } catch (err) {
      showErr(err instanceof Error ? err.message : 'Ошибка');
    }
  };

  const runCleanup = async () => {
    await apiFetch('/api/admin/storage-cleanup', { method: 'POST' });
    loadAll();
  };

  const changeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      showOk('Пароль обновлён!');
    } catch (err) {
      showErr(err instanceof Error ? err.message : 'Ошибка смены пароля');
    }
  };

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({
          username: newAdminUser,
          password: newAdminPass,
          isHidden: callerIsHidden ? newAdminHidden : false,
        }),
      });
      setNewAdminUser('');
      setNewAdminPass('');
      setNewAdminHidden(false);
      await loadAll();
      showOk('Админ создан!');
    } catch (err) {
      showErr(err instanceof Error ? err.message : 'Ошибка создания админа');
    }
  };

  const resetAdminPassword = async (id: string) => {
    const pw = adminPasswords[id];
    if (!pw || pw.length < 4) {
      showErr('Пароль должен быть не менее 4 символов');
      return;
    }
    try {
      await apiFetch(`/api/admin/admins/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ password: pw }),
      });
      setAdminPasswords((prev) => ({ ...prev, [id]: '' }));
      showOk('Пароль админа обновлён!');
    } catch (err) {
      showErr(err instanceof Error ? err.message : 'Ошибка');
    }
  };

  const deleteAdmin = async (id: string) => {
    try {
      await apiFetch(`/api/admin/admins/${id}`, { method: 'DELETE' });
      await loadAll();
      showOk('Админ удалён');
    } catch (err) {
      showErr(err instanceof Error ? err.message : 'Ошибка');
    }
  };

  return (
    <div className="space-y-6">
      {(msg || errMsg) && (
        <div
          className={`fixed bottom-5 end-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold ${
            msg ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
          }`}
        >
          <CheckCircle className="w-4 h-4" />
          <span>{msg || errMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Telegram Settings */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <h3 className="font-bold text-lg text-slate-900">{t.telegramSettings}</h3>
          <form onSubmit={saveTelegram} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">{t.telegramToken}</label>
              <input
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="123456:ABC-DEF..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">{t.telegramChatId}</label>
              <input
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="-1001234567890"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button type="submit" className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium">
                {t.save}
              </button>
              <button
                type="button"
                onClick={testTelegram}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium"
              >
                <Send className="w-4 h-4" /> {t.testTelegram}
              </button>
            </div>
          </form>
        </div>

        {/* Storage & Auto-Cleanup */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-orange-600" />
            <h3 className="font-bold text-lg text-slate-900">{t.storageCleanupTitle}</h3>
          </div>

          {storage && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-xs text-slate-500">{t.retentionDaysLabel}</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {storage.retentionDays} {t.days}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-xs text-slate-500">{t.lastCleanup}</div>
                  <div className="font-bold text-slate-900 mt-0.5 text-xs">
                    {storage.lastCleanupAt ? new Date(storage.lastCleanupAt).toLocaleString() : t.never}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-500 mb-2">{t.currentRecords}</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                    <div className="text-amber-800">{t.ordersCount}</div>
                    <div className="text-lg font-bold text-amber-900">{storage.counts.orders}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200">
                    <div className="text-blue-800">{t.cashflowsCount}</div>
                    <div className="text-lg font-bold text-blue-900">{storage.counts.cashflows}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-200">
                    <div className="text-slate-700">{t.logsCount}</div>
                    <div className="text-lg font-bold text-slate-900">{storage.counts.logs}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="text-emerald-800">{t.branchesCount}</div>
                    <div className="text-lg font-bold text-emerald-900">{storage.counts.branches}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="text-emerald-800">{t.productsCount}</div>
                    <div className="text-lg font-bold text-emerald-900">{storage.counts.products}</div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button
                  onClick={() => downloadCsv('/api/admin/export/orders', 'backup-orders.csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                >
                  <Download className="w-4 h-4" /> {t.exportOrdersCsv}
                </button>
                <button
                  onClick={() => downloadCsv('/api/admin/export/cashflows', 'backup-cashflows.csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                >
                  <Download className="w-4 h-4" /> {t.exportCashflowCsv}
                </button>
                <button
                  onClick={runCleanup}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
                >
                  <Trash2 className="w-4 h-4" /> {t.runCleanupNow}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Change My Password & Multi-Admin Accounts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-orange-600" />
            <h3 className="font-bold text-lg text-slate-900">{t.changeMyPassword}</h3>
          </div>
          <form onSubmit={changeOwnPassword} className="space-y-3">
            <input
              type="password"
              placeholder={t.currentPassword}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              required
            />
            <input
              type="password"
              placeholder={t.newPassword}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={4}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              required
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium">
              {t.save}
            </button>
          </form>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-orange-600" />
            <h3 className="font-bold text-lg text-slate-900">{t.adminAccounts}</h3>
          </div>

          <form onSubmit={createAdmin} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              placeholder={t.username}
              value={newAdminUser}
              onChange={(e) => setNewAdminUser(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
              required
            />
            <input
              type="password"
              placeholder={t.password}
              value={newAdminPass}
              onChange={(e) => setNewAdminPass(e.target.value)}
              minLength={4}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
              required
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium"
            >
              <UserPlus className="w-4 h-4" /> {t.addAdmin}
            </button>
            {callerIsHidden && (
              <label className="sm:col-span-3 flex items-center gap-2 text-xs text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={newAdminHidden}
                  onChange={(e) => setNewAdminHidden(e.target.checked)}
                />
                <span>{t.hiddenAdmin}</span>
              </label>
            )}
          </form>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {admins.map((a) => (
              <div key={a.id} className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900">{a.username}</span>
                  {a.isHidden && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800">
                      Скрытый
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="password"
                    placeholder={t.newPassword}
                    value={adminPasswords[a.id] || ''}
                    onChange={(e) => setAdminPasswords((prev) => ({ ...prev, [a.id]: e.target.value }))}
                    className="w-28 px-2 py-1 rounded border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => resetAdminPassword(a.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium"
                  >
                    <Save className="w-3.5 h-3.5" /> {t.save}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAdmin(a.id)}
                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                    title={t.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
