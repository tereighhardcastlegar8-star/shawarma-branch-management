import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { Download, Unlock, Trash2, Edit3, X } from 'lucide-react';
import { Lang, translations } from '../i18n';
import { Branch, DailyCashflow } from '../types';
import { apiFetch, downloadCsv } from '../api';

interface Props {
  lang: Lang;
  branches: Branch[];
}

interface PosOrder {
  id: string;
  businessDate: string;
  shiftNumber: number;
  paymentMethod: string;
  cashPaid?: number;
  cardPaid?: number;
  totalAmount: number;
  createdAt: string;
  branch: { id: string; name: string };
  items: Array<{
    id: string;
    quantity: number;
    lineTotal: number;
    menuItem: { nameAr: string; nameRu: string; nameEn: string };
  }>;
}

interface AnalyticsResponse {
  totals: {
    totalRevenue: number;
    cardAmount: number;
    cashAmount: number;
    yandexGross: number;
    yandexNet: number;
    salesTotal: number;
    expensesAmount: number;
    netAmount: number;
  };
  series: Array<{
    date: string;
    card: number;
    cash: number;
    yandexNet: number;
    salesTotal: number;
    expenses: number;
    total: number;
    net: number;
  }>;
  topMenuItems?: Array<{
    nameRu: string;
    nameAr: string;
    nameEn: string;
    qty: number;
    revenue: number;
  }>;
}

export const AnalyticsTab: React.FC<Props> = ({ lang, branches }) => {
  const t = translations[lang];
  const [branchId, setBranchId] = useState('');
  const [period, setPeriod] = useState<'daily' | 'monthly' | '60days' | 'yearly'>('60days');
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [cashflows, setCashflows] = useState<DailyCashflow[]>([]);
  const [posOrders, setPosOrders] = useState<PosOrder[]>([]);
  const [editing, setEditing] = useState<DailyCashflow | null>(null);

  const loadData = async () => {
    const q = new URLSearchParams();
    if (branchId) q.set('branchId', branchId);
    q.set('period', period);

    const [aRes, cRes, pRes] = await Promise.all([
      apiFetch<AnalyticsResponse>(`/api/admin/analytics?${q.toString()}`),
      apiFetch<{ cashflows: DailyCashflow[] }>(`/api/admin/cashflows${branchId ? `?branchId=${branchId}` : ''}`),
      apiFetch<{ posOrders: PosOrder[] }>(`/api/admin/pos-orders${branchId ? `?branchId=${branchId}` : ''}`),
    ]);
    setAnalytics(aRes);
    setCashflows(cRes.cashflows);
    setPosOrders(pRes.posOrders);
  };

  useEffect(() => {
    loadData().catch(console.error);
  }, [branchId, period]);

  const handleAllowReopen = async (id: string) => {
    await apiFetch(`/api/admin/cashflows/${id}/allow-reopen`, { method: 'POST' });
    loadData();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await apiFetch(`/api/admin/cashflows/${editing.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        cardAmount: Number(editing.cardAmount) || 0,
        cashAmount: Number(editing.cashAmount) || 0,
        cashBeforeShift: Number(editing.cashBeforeShift) || 0,
        cashAfterShift: Number(editing.cashAfterShift) || 0,
        yandexGross: Number(editing.yandexGross) || 0,
        refundAmount: Number(editing.refundAmount) || 0,
        expensesAmount: Number(editing.expensesAmount) || 0,
        expenseReason: editing.expenseReason || null,
      }),
    });
    setEditing(null);
    loadData();
  };

  const handleDeleteCashflow = async (id: string) => {
    await apiFetch(`/api/admin/cashflows/${id}`, { method: 'DELETE' });
    loadData();
  };

  const handleDeletePosOrder = async (id: string) => {
    await apiFetch(`/api/admin/pos-orders/${id}`, { method: 'DELETE' });
    loadData();
  };

  const pieData = analytics
    ? [
        { name: t.cardSales, value: analytics.totals.cardAmount },
        { name: t.cashSales, value: analytics.totals.cashAmount },
        { name: t.yandexNet, value: analytics.totals.yandexNet },
        { name: t.expenses, value: analytics.totals.expensesAmount },
      ]
    : [];

  const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <div className="flex flex-wrap gap-3">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">{t.allBranches}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as 'daily' | 'monthly' | '60days' | 'yearly')}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="daily">{t.periodDaily}</option>
            <option value="monthly">{t.periodMonthly}</option>
            <option value="60days">{t.period60Days}</option>
            <option value="yearly">{t.periodYearly}</option>
          </select>
        </div>

        <button
          onClick={() => downloadCsv('/api/admin/export/cashflows', 'daily-cashflows.csv')}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
        >
          <Download className="w-4 h-4" />
          {t.exportCashflowCsv}
        </button>
      </div>

      {/* KPI Cards */}
      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">{t.totalRevenue}</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{analytics.totals.totalRevenue.toLocaleString()}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">{t.cardSales}</div>
            <div className="text-xl font-bold text-blue-600 mt-1">{analytics.totals.cardAmount.toLocaleString()}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">{t.cashDelta}</div>
            <div className="text-xl font-bold text-emerald-600 mt-1">{analytics.totals.cashAmount.toLocaleString()}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm">
            <div className="text-xs text-amber-700">{t.yandexNet}</div>
            <div className="text-xl font-bold text-amber-600 mt-1">{analytics.totals.yandexNet.toLocaleString()}</div>
            <div className="text-[11px] text-slate-400">
              {t.yandexGross}: {analytics.totals.yandexGross.toLocaleString()}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm">
            <div className="text-xs text-purple-700">{t.menuSalesTotal}</div>
            <div className="text-xl font-bold text-purple-600 mt-1">{analytics.totals.salesTotal.toLocaleString()}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">{t.expenses}</div>
            <div className="text-xl font-bold text-red-600 mt-1">{analytics.totals.expensesAmount.toLocaleString()}</div>
          </div>
          <div className="p-4 rounded-xl border border-orange-200 bg-orange-50 shadow-sm col-span-2 md:col-span-1">
            <div className="text-xs text-orange-700 font-medium">{t.netProfit}</div>
            <div className="text-xl font-bold text-orange-600 mt-1">{analytics.totals.netAmount.toLocaleString()}</div>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-bold text-slate-800 mb-4">{t.revenueChart}</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.series || []}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name={t.totalRevenue} fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="net" name={t.netProfit} fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-bold text-slate-800 mb-4">{t.breakdownChart}</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                  {pieData.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Menu Sales Chart (غراف المبيعات) */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-bold text-slate-800 mb-4">{t.salesChart}</h3>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={(analytics?.topMenuItems || []).map((m) => ({
                name: lang === 'ar' ? m.nameAr : lang === 'ru' ? m.nameRu : m.nameEn,
                revenue: Number(m.revenue.toFixed(2)),
                qty: m.qty,
              }))}
            >
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="revenue" name={t.menuSalesTotal} fill="#9333ea" radius={[4, 4, 0, 0]} />
              <Bar dataKey="qty" name={t.itemsCount} fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Cashflow Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 font-bold text-slate-800">{t.cashflowRecords}</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-start">{t.date}</th>
                <th className="p-3 text-start">{t.shift}</th>
                <th className="p-3 text-start">{t.branch}</th>
                <th className="p-3 text-start">{t.cashBefore} / {t.cashAfter}</th>
                <th className="p-3 text-start">{t.cardSales}</th>
                <th className="p-3 text-start">{t.yandexNet}</th>
                <th className="p-3 text-start">{t.menuSalesTotal}</th>
                <th className="p-3 text-start">{t.refund}</th>
                <th className="p-3 text-start">{t.expenses}</th>
                <th className="p-3 text-start">{t.totalRevenue}</th>
                <th className="p-3 text-start">{t.netProfit}</th>
                <th className="p-3 text-start"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cashflows.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="p-3 font-medium whitespace-nowrap">{c.businessDate}</td>
                  <td className="p-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                      {c.shiftNumber === 2 ? t.shift2 : t.shift1}
                    </span>
                  </td>
                  <td className="p-3">{c.branch.name}</td>
                  <td className="p-3 text-xs whitespace-nowrap">
                    <div>
                      {c.cashBeforeShift.toFixed(0)} → {c.cashAfterShift.toFixed(0)}
                    </div>
                    <div className="text-emerald-600 font-semibold">
                      {c.cashAmount.toFixed(2)} (Δ {c.cashDelta.toFixed(2)})
                    </div>
                  </td>
                  <td className="p-3 text-blue-600 font-medium">{c.cardAmount.toFixed(2)}</td>
                  <td className="p-3 text-xs whitespace-nowrap">
                    <div className="text-amber-600 font-semibold">{c.yandexNet.toFixed(2)}</div>
                    <div className="text-slate-400">({c.yandexGross.toFixed(0)} -35%)</div>
                  </td>
                  <td className="p-3 text-purple-600 font-medium">{c.salesTotal.toFixed(2)}</td>
                  <td className="p-3 text-rose-600 font-medium">{(c.refundAmount || 0).toFixed(2)}</td>
                  <td className="p-3 text-xs">
                    <div className="text-red-600 font-medium">{c.expensesAmount.toFixed(2)}</div>
                    {c.expenseReason && <div className="text-slate-400">{c.expenseReason}</div>}
                  </td>
                  <td className="p-3 font-bold">{c.totalRevenue.toFixed(2)}</td>
                  <td className="p-3 font-bold text-orange-600">{c.netAmount.toFixed(2)}</td>
                  <td className="p-3 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setEditing({ ...c })}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                        title="Edit"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteCashflow(c.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        title={t.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      {c.reopenApproved ? (
                        <span className="text-xs px-2 py-1 rounded bg-emerald-100 text-emerald-700 font-medium">
                          {t.reopenAllowed}
                        </span>
                      ) : (
                        <button
                          onClick={() => handleAllowReopen(c.id)}
                          className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          <Unlock className="w-3 h-3" /> {t.allowReopen}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Saved POS Customer Orders (Admin can view & delete) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 font-bold text-slate-800">{t.menuSalesTotal}</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-start">{t.date}</th>
                <th className="p-3 text-start">{t.shift}</th>
                <th className="p-3 text-start">{t.branch}</th>
                <th className="p-3 text-start">{t.itemsCount}</th>
                <th className="p-3 text-start">{t.totalRevenue}</th>
                <th className="p-3 text-start"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {posOrders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="p-3 whitespace-nowrap">{o.businessDate}</td>
                  <td className="p-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                      {o.shiftNumber === 2 ? t.shift2 : t.shift1}
                    </span>
                  </td>
                  <td className="p-3">{o.branch.name}</td>
                  <td className="p-3 text-xs text-slate-600">
                    {o.items
                      .map((i) => `${lang === 'ar' ? i.menuItem.nameAr : lang === 'ru' ? i.menuItem.nameRu : i.menuItem.nameEn} ×${i.quantity}`)
                      .join(', ')}
                  </td>
                  <td className="p-3">
                    <div className="font-bold text-emerald-600">{o.totalAmount.toFixed(2)}</div>
                    <div className="text-[11px] text-slate-500">
                      {o.paymentMethod === 'MIXED'
                        ? `${t.cashSales}: ${(o.cashPaid || 0).toFixed(0)} | ${t.cardSales}: ${(o.cardPaid || 0).toFixed(0)}`
                        : o.paymentMethod}
                    </div>
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => handleDeletePosOrder(o.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      title={t.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Cashflow Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEdit} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {editing.branch.name} — {editing.businessDate} ({editing.shiftNumber === 2 ? t.shift2 : t.shift1})
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="space-y-1">
                <span className="text-xs text-slate-500">{t.cardSales}</span>
                <input
                  type="number"
                  step="0.01"
                  value={editing.cardAmount}
                  onChange={(e) => setEditing({ ...editing, cardAmount: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">{t.cashSales}</span>
                <input
                  type="number"
                  step="0.01"
                  value={editing.cashAmount}
                  onChange={(e) => setEditing({ ...editing, cashAmount: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">{t.cashBefore}</span>
                <input
                  type="number"
                  step="0.01"
                  value={editing.cashBeforeShift}
                  onChange={(e) => setEditing({ ...editing, cashBeforeShift: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">{t.cashAfter}</span>
                <input
                  type="number"
                  step="0.01"
                  value={editing.cashAfterShift}
                  onChange={(e) => setEditing({ ...editing, cashAfterShift: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">{t.yandexGross}</span>
                <input
                  type="number"
                  step="0.01"
                  value={editing.yandexGross}
                  onChange={(e) => setEditing({ ...editing, yandexGross: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">{t.refund}</span>
                <input
                  type="number"
                  step="0.01"
                  value={editing.refundAmount || 0}
                  onChange={(e) => setEditing({ ...editing, refundAmount: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">{t.expenses}</span>
                <input
                  type="number"
                  step="0.01"
                  value={editing.expensesAmount}
                  onChange={(e) => setEditing({ ...editing, expensesAmount: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">{t.reason}</span>
                <input
                  value={editing.expenseReason || ''}
                  onChange={(e) => setEditing({ ...editing, expenseReason: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm">
                ✕
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold">
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
