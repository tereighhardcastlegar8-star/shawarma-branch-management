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
import { Download, Unlock } from 'lucide-react';
import { Lang, translations } from '../i18n';
import { Branch, DailyCashflow } from '../types';
import { apiFetch, downloadCsv } from '../api';

interface Props {
  lang: Lang;
  branches: Branch[];
}

interface AnalyticsResponse {
  totals: {
    totalRevenue: number;
    cardAmount: number;
    cashAmount: number;
    expensesAmount: number;
    netAmount: number;
  };
  series: Array<{ date: string; card: number; cash: number; expenses: number; total: number; net: number }>;
}

export const AnalyticsTab: React.FC<Props> = ({ lang, branches }) => {
  const t = translations[lang];
  const [branchId, setBranchId] = useState('');
  const [period, setPeriod] = useState<'daily' | 'monthly' | '60days'>('60days');
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [cashflows, setCashflows] = useState<DailyCashflow[]>([]);

  const loadData = async () => {
    const q = new URLSearchParams();
    if (branchId) q.set('branchId', branchId);
    q.set('period', period);

    const [aRes, cRes] = await Promise.all([
      apiFetch<AnalyticsResponse>(`/api/admin/analytics?${q.toString()}`),
      apiFetch<{ cashflows: DailyCashflow[] }>(`/api/admin/cashflows${branchId ? `?branchId=${branchId}` : ''}`),
    ]);
    setAnalytics(aRes);
    setCashflows(cRes.cashflows);
  };

  useEffect(() => {
    loadData().catch(console.error);
  }, [branchId, period]);

  const handleAllowReopen = async (id: string) => {
    await apiFetch(`/api/admin/cashflows/${id}/allow-reopen`, { method: 'POST' });
    loadData();
  };

  const pieData = analytics
    ? [
        { name: t.cardSales, value: analytics.totals.cardAmount },
        { name: t.cashSales, value: analytics.totals.cashAmount },
        { name: t.expenses, value: analytics.totals.expensesAmount },
      ]
    : [];

  const PIE_COLORS = ['#3b82f6', '#10b981', '#ef4444'];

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
            onChange={(e) => setPeriod(e.target.value as 'daily' | 'monthly' | '60days')}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="daily">{t.periodDaily}</option>
            <option value="monthly">{t.periodMonthly}</option>
            <option value="60days">{t.period60Days}</option>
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
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">{t.totalRevenue}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{analytics.totals.totalRevenue.toLocaleString()}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">{t.cardSales}</div>
            <div className="text-2xl font-bold text-blue-600 mt-1">{analytics.totals.cardAmount.toLocaleString()}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">{t.cashSales}</div>
            <div className="text-2xl font-bold text-emerald-600 mt-1">{analytics.totals.cashAmount.toLocaleString()}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">{t.expenses}</div>
            <div className="text-2xl font-bold text-red-600 mt-1">{analytics.totals.expensesAmount.toLocaleString()}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-orange-200 bg-orange-50 shadow-sm col-span-2 md:col-span-1">
            <div className="text-xs text-orange-700 font-medium">{t.netProfit}</div>
            <div className="text-2xl font-bold text-orange-600 mt-1">{analytics.totals.netAmount.toLocaleString()}</div>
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

      {/* Cashflow Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 font-bold text-slate-800">{t.cashflowRecords}</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-start">{t.date}</th>
                <th className="p-3 text-start">{t.branch}</th>
                <th className="p-3 text-start">{t.cardSales}</th>
                <th className="p-3 text-start">{t.cashSales}</th>
                <th className="p-3 text-start">{t.expenses}</th>
                <th className="p-3 text-start">{t.reason}</th>
                <th className="p-3 text-start">{t.totalRevenue}</th>
                <th className="p-3 text-start">{t.netProfit}</th>
                <th className="p-3 text-start"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cashflows.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="p-3 font-medium">{c.businessDate}</td>
                  <td className="p-3">{c.branch.name}</td>
                  <td className="p-3 text-blue-600 font-medium">{c.cardAmount.toFixed(2)}</td>
                  <td className="p-3 text-emerald-600 font-medium">{c.cashAmount.toFixed(2)}</td>
                  <td className="p-3 text-red-600 font-medium">{c.expensesAmount.toFixed(2)}</td>
                  <td className="p-3 text-slate-500">{c.expenseReason || '—'}</td>
                  <td className="p-3 font-bold">{c.totalRevenue.toFixed(2)}</td>
                  <td className="p-3 font-bold text-orange-600">{c.netAmount.toFixed(2)}</td>
                  <td className="p-3">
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
