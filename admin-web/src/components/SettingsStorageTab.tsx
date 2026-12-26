import React, { useEffect, useState } from 'react';
import { Send, Trash2, Database, Download, CheckCircle } from 'lucide-react';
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

export const SettingsStorageTab: React.FC<Props> = ({ lang }) => {
  const t = translations[lang];
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [msg, setMsg] = useState('');
  const [storage, setStorage] = useState<StorageStatus | null>(null);

  const loadAll = async () => {
    const [sRes, stRes] = await Promise.all([
      apiFetch<{ telegram_bot_token: string; telegram_chat_id: string }>('/api/admin/settings'),
      apiFetch<StorageStatus>('/api/admin/storage-status'),
    ]);
    setToken(sRes.telegram_bot_token);
    setChatId(sRes.telegram_chat_id);
    setStorage(stRes);
  };

  useEffect(() => {
    loadAll().catch(console.error);
  }, []);

  const saveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ telegram_bot_token: token, telegram_chat_id: chatId }),
    });
    setMsg('Saved!');
    setTimeout(() => setMsg(''), 3000);
  };

  const testTelegram = async () => {
    try {
      await apiFetch('/api/admin/settings/test-telegram', { method: 'POST' });
      setMsg('Test message sent!');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed');
    }
    setTimeout(() => setMsg(''), 4000);
  };

  const runCleanup = async () => {
    await apiFetch('/api/admin/storage-cleanup', { method: 'POST' });
    loadAll();
  };

  return (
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
          {msg && (
            <div className="inline-flex items-center gap-1.5 text-sm text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg">
              <CheckCircle className="w-4 h-4" /> {msg}
            </div>
          )}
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
  );
};
