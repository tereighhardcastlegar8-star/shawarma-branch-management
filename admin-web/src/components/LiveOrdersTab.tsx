import React, { useState } from 'react';
import { Printer, Download, Clock, CheckCircle2, PackageCheck, Trash2, Copy, Check } from 'lucide-react';
import { Lang, translations } from '../i18n';
import { Branch, SupplyOrder } from '../types';
import { apiFetch, downloadCsv } from '../api';

interface Props {
  lang: Lang;
  orders: SupplyOrder[];
  branches: Branch[];
  onOrderUpdated: (order: SupplyOrder) => void;
  onOrderDeleted?: (id: string) => void;
}

export const LiveOrdersTab: React.FC<Props> = ({ lang, orders, branches, onOrderUpdated, onOrderDeleted }) => {
  const t = translations[lang];
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = orders.filter((o) => {
    if (branchFilter && o.branchId !== branchFilter) return false;
    if (statusFilter && o.status !== statusFilter) return false;
    return true;
  });

  const updateStatus = async (orderId: string, status: 'NEW' | 'PREPARING' | 'DELIVERED') => {
    const res = await apiFetch<{ order: SupplyOrder }>(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    onOrderUpdated(res.order);
  };

  const deleteOrder = async (orderId: string) => {
    await apiFetch(`/api/admin/orders/${orderId}`, { method: 'DELETE' });
    if (onOrderDeleted) onOrderDeleted(orderId);
  };

  const copyOrderText = async (order: SupplyOrder) => {
    const lines = order.items.map(
      (i) => `${getProductName(i.product)} ${i.quantity}${getUnit(i.product)}${i.note ? ` (${i.note})` : ''}`
    );
    if (order.note) {
      lines.push(`\n${t.note}: ${order.note}`);
    }
    const text = lines.join('\n');

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopiedId(order.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  const getProductName = (p: SupplyOrder['items'][0]['product']) =>
    lang === 'ar' ? p.nameAr : lang === 'ru' ? p.nameRu : p.nameEn;

  const getUnit = (p: SupplyOrder['items'][0]['product']) =>
    lang === 'ar' ? p.unitAr : lang === 'ru' ? p.unitRu : p.unitEn;

  const statusBadge = (status: SupplyOrder['status']) => {
    if (status === 'NEW') return 'bg-amber-100 text-amber-800 border-amber-300';
    if (status === 'PREPARING') return 'bg-blue-100 text-blue-800 border-blue-300';
    return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  };

  const statusLabel = (status: SupplyOrder['status']) => {
    if (status === 'NEW') return t.statusNew;
    if (status === 'PREPARING') return t.statusPreparing;
    return t.statusDelivered;
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <div className="flex flex-wrap gap-3">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">{t.allStatuses}</option>
            <option value="NEW">{t.statusNew}</option>
            <option value="PREPARING">{t.statusPreparing}</option>
            <option value="DELIVERED">{t.statusDelivered}</option>
          </select>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium"
          >
            <Printer className="w-4 h-4" />
            {t.print}
          </button>
          <button
            onClick={() => downloadCsv('/api/admin/export/orders', 'supply-orders.csv')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            {t.exportOrdersCsv}
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl p-12 text-center text-slate-500 border border-slate-200">
          {t.noOrders}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((order) => (
            <div key={order.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">{order.branch.name}</h3>
                  <p className="text-xs text-slate-500">
                    {new Date(order.createdAt).toLocaleString()} • {order.items.length} {t.itemsCount}
                  </p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${statusBadge(order.status)}`}>
                  {statusLabel(order.status)}
                </span>
              </div>

              {order.note && (
                <div className="text-sm bg-amber-50 text-amber-900 px-3 py-2 rounded-lg border border-amber-200">
                  <span className="font-semibold">{t.note}:</span> {order.note}
                </div>
              )}

              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {order.items.map((item) => (
                  <div key={item.id} className="py-1.5 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{item.product.icon}</span>
                      <span className="font-medium text-slate-800">{getProductName(item.product)}</span>
                      {item.note && <span className="text-xs text-slate-500">({item.note})</span>}
                    </div>
                    <span className="font-bold text-orange-600">
                      {item.quantity} {getUnit(item.product)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="no-print flex gap-2 pt-2 border-t border-slate-100">
                <button
                  onClick={() => updateStatus(order.id, 'NEW')}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border ${
                    order.status === 'NEW' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" /> {t.statusNew}
                </button>
                <button
                  onClick={() => updateStatus(order.id, 'PREPARING')}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border ${
                    order.status === 'PREPARING' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <PackageCheck className="w-3.5 h-3.5" /> {t.statusPreparing}
                </button>
                <button
                  onClick={() => updateStatus(order.id, 'DELIVERED')}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border ${
                    order.status === 'DELIVERED' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t.statusDelivered}
                </button>
                <button
                  onClick={() => copyOrderText(order)}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 border ${
                    copiedId === order.id
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="Копировать список"
                >
                  {copiedId === order.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === order.id ? 'Скопировано!' : 'Копировать'}
                </button>
                <button
                  onClick={() => deleteOrder(order.id)}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-slate-200"
                  title={t.delete}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
