import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Power, UtensilsCrossed } from 'lucide-react';
import { Lang, translations } from '../i18n';
import { Branch, BranchMenuItem, Category } from '../types';
import { apiFetch } from '../api';

interface Props {
  lang: Lang;
  branches: Branch[];
  onRefreshBranches: () => void;
}

export const BranchesProductsTab: React.FC<Props> = ({ lang, branches, onRefreshBranches }) => {
  const t = translations[lang];
  const [categories, setCategories] = useState<Category[]>([]);

  // New branch state
  const [bName, setBName] = useState('');
  const [bUser, setBUser] = useState('');
  const [bPass, setBPass] = useState('');

  // Per-Branch Menu state
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [menuItems, setMenuItems] = useState<BranchMenuItem[]>([]);
  const [mRu, setMRu] = useState('');
  const [mAr, setMAr] = useState('');
  const [mEn, setMEn] = useState('');
  const [mPrice, setMPrice] = useState('');

  // New supply product state
  const [pCat, setPCat] = useState('');
  const [pAr, setPAr] = useState('');
  const [pRu, setPRu] = useState('');
  const [pEn, setPEn] = useState('');
  const [pQty, setPQty] = useState('1');
  const [pUnitRu, setPUnitRu] = useState('шт');
  const [pUnitAr, setPUnitAr] = useState('حبة');
  const [pIcon, setPIcon] = useState('📦');

  const loadCatalog = async () => {
    const res = await apiFetch<{ categories: Category[] }>('/api/admin/catalog');
    setCategories(res.categories);
    if (!pCat && res.categories.length > 0) setPCat(res.categories[0].id);
  };

  const loadBranchMenu = async (branchId: string) => {
    if (!branchId) return;
    const res = await apiFetch<{ menuItems: BranchMenuItem[] }>(`/api/admin/branches/${branchId}/menu`);
    setMenuItems(res.menuItems);
  };

  useEffect(() => {
    loadCatalog().catch(console.error);
  }, []);

  useEffect(() => {
    if (!selectedBranchId && branches.length > 0) {
      setSelectedBranchId(branches[0].id);
    }
  }, [branches]);

  useEffect(() => {
    if (selectedBranchId) {
      loadBranchMenu(selectedBranchId).catch(console.error);
    }
  }, [selectedBranchId]);

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName || !bUser || !bPass) return;
    await apiFetch('/api/admin/branches', {
      method: 'POST',
      body: JSON.stringify({ name: bName, username: bUser, password: bPass }),
    });
    setBName('');
    setBUser('');
    setBPass('');
    onRefreshBranches();
  };

  const toggleBranch = async (b: Branch) => {
    await apiFetch(`/api/admin/branches/${b.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !b.isActive }),
    });
    onRefreshBranches();
  };

  const deleteBranch = async (id: string) => {
    await apiFetch(`/api/admin/branches/${id}`, { method: 'DELETE' });
    onRefreshBranches();
  };

  const addMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchId || !mRu || !mAr) return;
    await apiFetch(`/api/admin/branches/${selectedBranchId}/menu`, {
      method: 'POST',
      body: JSON.stringify({
        nameRu: mRu,
        nameAr: mAr,
        nameEn: mEn || mRu,
        price: Number(mPrice) || 0,
      }),
    });
    setMRu('');
    setMAr('');
    setMEn('');
    setMPrice('');
    loadBranchMenu(selectedBranchId);
  };

  const updateMenuPrice = async (id: string, price: number) => {
    if (price < 0) return;
    await apiFetch(`/api/admin/menu/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ price }),
    });
    loadBranchMenu(selectedBranchId);
  };

  const toggleMenuItem = async (item: BranchMenuItem) => {
    await apiFetch(`/api/admin/menu/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    loadBranchMenu(selectedBranchId);
  };

  const deleteMenuItem = async (id: string) => {
    await apiFetch(`/api/admin/menu/${id}`, { method: 'DELETE' });
    loadBranchMenu(selectedBranchId);
  };

  const addProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pCat || !pRu || !pAr) return;
    await apiFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        categoryId: pCat,
        nameAr: pAr,
        nameRu: pRu,
        nameEn: pEn || pRu,
        defaultQty: Number(pQty) || 1,
        unitAr: pUnitAr,
        unitRu: pUnitRu,
        unitEn: 'pcs',
        icon: pIcon || '📦',
      }),
    });
    setPAr('');
    setPRu('');
    setPEn('');
    loadCatalog();
  };

  const updateProductQty = async (id: string, defaultQty: number) => {
    if (defaultQty <= 0) return;
    await apiFetch(`/api/admin/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ defaultQty }),
    });
    loadCatalog();
  };

  const deleteProduct = async (id: string) => {
    await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    loadCatalog();
  };

  const getCatName = (c: Category) => (lang === 'ar' ? c.nameAr : lang === 'ru' ? c.nameRu : c.nameEn);
  const getProdName = (p: Category['products'][0]) => (lang === 'ar' ? p.nameAr : lang === 'ru' ? p.nameRu : p.nameEn);
  const getMenuName = (m: BranchMenuItem) => (lang === 'ar' ? m.nameAr : lang === 'ru' ? m.nameRu : m.nameEn);

  return (
    <div className="space-y-8">
      {/* Branches Section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <h3 className="font-bold text-lg text-slate-900">{t.addBranch}</h3>
        <form onSubmit={addBranch} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            placeholder={t.branchName}
            value={bName}
            onChange={(e) => setBName(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            required
          />
          <input
            placeholder={t.branchUsername}
            value={bUser}
            onChange={(e) => setBUser(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            required
          />
          <input
            type="password"
            placeholder={t.password}
            value={bPass}
            onChange={(e) => setBPass(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            required
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> {t.save}
          </button>
        </form>

        <div className="divide-y divide-slate-100">
          {branches.map((b) => (
            <div key={b.id} className="py-3 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">{b.name}</div>
                <div className="text-xs text-slate-500">@{b.username}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleBranch(b)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${
                    b.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" /> {b.isActive ? t.active : t.disabled}
                </button>
                <button
                  onClick={() => deleteBranch(b.id)}
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                  title={t.delete}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Per-Branch Menu Section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="w-5 h-5 text-orange-600" />
            <h3 className="font-bold text-lg text-slate-900">{t.branchMenu}</h3>
          </div>
          <select
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={addMenuItem} className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input
            placeholder={t.productNameRu}
            value={mRu}
            onChange={(e) => setMRu(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            required
          />
          <input
            placeholder={t.productNameAr}
            value={mAr}
            onChange={(e) => setMAr(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            required
          />
          <input
            placeholder={t.productNameEn}
            value={mEn}
            onChange={(e) => setMEn(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="number"
            step="0.5"
            placeholder={t.price}
            value={mPrice}
            onChange={(e) => setMPrice(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            required
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> {t.addMenuItem}
          </button>
        </form>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {menuItems.map((m) => (
            <div key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-4 text-sm">
              <div>
                <div className="font-semibold text-slate-900">{getMenuName(m)}</div>
                <div className="text-xs text-slate-400">
                  {m.nameRu} / {m.nameAr}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  defaultValue={m.price}
                  onBlur={(e) => updateMenuPrice(m.id, Number(e.target.value))}
                  className="w-24 px-2 py-1 rounded border border-slate-300 text-center"
                />
                <button
                  onClick={() => toggleMenuItem(m)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                    m.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {m.isActive ? t.active : t.disabled}
                </button>
                <button onClick={() => deleteMenuItem(m.id)} className="text-red-600 hover:bg-red-50 p-1 rounded">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Supply Products Section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <h3 className="font-bold text-lg text-slate-900">{t.addProduct}</h3>
        <form onSubmit={addProduct} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={pCat}
            onChange={(e) => setPCat(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {getCatName(c)}
              </option>
            ))}
          </select>
          <input placeholder={t.productNameRu} value={pRu} onChange={(e) => setPRu(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" required />
          <input placeholder={t.productNameAr} value={pAr} onChange={(e) => setPAr(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" required />
          <input placeholder={t.productNameEn} value={pEn} onChange={(e) => setPEn(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          <input type="number" step="0.5" placeholder={t.defaultQty} value={pQty} onChange={(e) => setPQty(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          <input placeholder={t.unitRu} value={pUnitRu} onChange={(e) => setPUnitRu(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          <input placeholder={t.unitAr} value={pUnitAr} onChange={(e) => setPUnitAr(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          <div className="flex gap-2">
            <input placeholder={t.icon} value={pIcon} onChange={(e) => setPIcon(e.target.value)} className="w-16 px-3 py-2 rounded-lg border border-slate-300 text-sm text-center" />
            <button type="submit" className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium">
              <Plus className="w-4 h-4" /> {t.save}
            </button>
          </div>
        </form>

        <div className="space-y-6 pt-4">
          {categories.map((cat) => (
            <div key={cat.id} className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 font-bold text-slate-800 flex items-center gap-2">
                <span>{cat.icon}</span>
                <span>{getCatName(cat)}</span>
              </div>
              <div className="divide-y divide-slate-100">
                {cat.products
                  .filter((p) => p.isActive)
                  .map((p) => (
                    <div key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">{p.icon}</span>
                        <span className="font-medium text-slate-900">{getProdName(p)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          step="0.5"
                          defaultValue={p.defaultQty}
                          onBlur={(e) => updateProductQty(p.id, Number(e.target.value))}
                          className="w-20 px-2 py-1 rounded border border-slate-300 text-center"
                        />
                        <span className="text-slate-500 w-10">{lang === 'ar' ? p.unitAr : p.unitRu}</span>
                        <button onClick={() => deleteProduct(p.id)} className="text-red-600 hover:bg-red-50 p-1 rounded">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
