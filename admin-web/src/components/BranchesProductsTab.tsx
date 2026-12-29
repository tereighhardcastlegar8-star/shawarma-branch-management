import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Power, UtensilsCrossed, CheckCircle2, AlertCircle, Save } from 'lucide-react';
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
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // New branch state
  const [bName, setBName] = useState('');
  const [bUser, setBUser] = useState('');
  const [bPass, setBPass] = useState('');

  // Branch password reset inline
  const [branchPasswords, setBranchPasswords] = useState<Record<string, string>>({});

  // Per-Branch Menu state
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [menuItems, setMenuItems] = useState<BranchMenuItem[]>([]);
  const [menuPrices, setMenuPrices] = useState<Record<string, string>>({});
  const [mRu, setMRu] = useState('');
  const [mAr, setMAr] = useState('');
  const [mEn, setMEn] = useState('');
  const [mPrice, setMPrice] = useState('');
  const [mCategory, setMCategory] = useState<'LAVASH' | 'PITA' | 'PLATE' | 'DRINKS' | 'ADDONS' | 'OTHER'>('LAVASH');

  // New supply product state
  const [pCat, setPCat] = useState('');
  const [pAr, setPAr] = useState('');
  const [pRu, setPRu] = useState('');
  const [pEn, setPEn] = useState('');
  const [pQty, setPQty] = useState('1');
  const [pUnitRu, setPUnitRu] = useState('шт');
  const [pUnitAr, setPUnitAr] = useState('حبة');
  const [pIcon, setPIcon] = useState('📦');
  const [productQtys, setProductQtys] = useState<Record<string, string>>({});

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadCatalog = async () => {
    const res = await apiFetch<{ categories: Category[] }>('/api/admin/catalog');
    setCategories(res.categories);
    const qtys: Record<string, string> = {};
    for (const c of res.categories) {
      for (const p of c.products) {
        qtys[p.id] = String(p.defaultQty);
      }
    }
    setProductQtys(qtys);
    if (!pCat && res.categories.length > 0) setPCat(res.categories[0].id);
  };

  const loadBranchMenu = async (branchId: string) => {
    if (!branchId) return;
    const res = await apiFetch<{ menuItems: BranchMenuItem[] }>(`/api/admin/branches/${branchId}/menu`);
    setMenuItems(res.menuItems);
    const prices: Record<string, string> = {};
    for (const m of res.menuItems) {
      prices[m.id] = String(m.price);
    }
    setMenuPrices(prices);
  };

  useEffect(() => {
    loadCatalog().catch((e) => notify('err', e.message));
  }, []);

  useEffect(() => {
    if (!selectedBranchId && branches.length > 0) {
      setSelectedBranchId(branches[0].id);
    }
  }, [branches]);

  useEffect(() => {
    if (selectedBranchId) {
      loadBranchMenu(selectedBranchId).catch((e) => notify('err', e.message));
    }
  }, [selectedBranchId]);

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/branches', {
        method: 'POST',
        body: JSON.stringify({ name: bName, username: bUser, password: bPass }),
      });
      setBName('');
      setBUser('');
      setBPass('');
      onRefreshBranches();
      notify('ok', '✅ Филиал сохранён');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка сохранения филиала');
    }
  };

  const updateBranchPassword = async (id: string) => {
    const pw = branchPasswords[id];
    if (!pw || pw.length < 4) {
      notify('err', 'Пароль должен быть не менее 4 символов');
      return;
    }
    try {
      await apiFetch(`/api/admin/branches/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ password: pw }),
      });
      setBranchPasswords((prev) => ({ ...prev, [id]: '' }));
      notify('ok', '✅ Пароль обновлён');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка обновления пароля');
    }
  };

  const toggleBranch = async (b: Branch) => {
    try {
      await apiFetch(`/api/admin/branches/${b.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !b.isActive }),
      });
      onRefreshBranches();
      notify('ok', '✅ Обновлено');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка');
    }
  };

  const deleteBranch = async (id: string) => {
    try {
      await apiFetch(`/api/admin/branches/${id}`, { method: 'DELETE' });
      onRefreshBranches();
      notify('ok', '✅ Удалено');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка удаления');
    }
  };

  const addMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchId) {
      notify('err', 'Выберите филиал');
      return;
    }
    try {
      await apiFetch(`/api/admin/branches/${selectedBranchId}/menu`, {
        method: 'POST',
        body: JSON.stringify({
          nameRu: mRu,
          nameAr: mRu,
          nameEn: mRu,
          price: Number(mPrice) || 0,
          category: mCategory,
        }),
      });
      setMRu('');
      setMAr('');
      setMEn('');
      setMPrice('');
      await loadBranchMenu(selectedBranchId);
      notify('ok', '✅ Блюдо добавлено');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка добавления блюда');
    }
  };

  const updateMenuCategory = async (id: string, category: string) => {
    try {
      await apiFetch(`/api/admin/menu/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ category }),
      });
      await loadBranchMenu(selectedBranchId);
      notify('ok', '✅ Группа обновлена');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка обновления группы');
    }
  };

  const updateMenuPrice = async (id: string) => {
    const price = Number(menuPrices[id]);
    if (Number.isNaN(price) || price < 0) {
      notify('err', 'Некорректная цена');
      return;
    }
    try {
      await apiFetch(`/api/admin/menu/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ price }),
      });
      await loadBranchMenu(selectedBranchId);
      notify('ok', '✅ Цена сохранена');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка сохранения цены');
    }
  };

  const toggleMenuItem = async (item: BranchMenuItem) => {
    try {
      await apiFetch(`/api/admin/menu/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      await loadBranchMenu(selectedBranchId);
      notify('ok', '✅ Обновлено');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка');
    }
  };

  const deleteMenuItem = async (id: string) => {
    try {
      await apiFetch(`/api/admin/menu/${id}`, { method: 'DELETE' });
      await loadBranchMenu(selectedBranchId);
      notify('ok', '✅ Удалено');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка удаления');
    }
  };

  const addProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: pCat,
          nameAr: pRu,
          nameRu: pRu,
          nameEn: pRu,
          defaultQty: Number(pQty) || 0,
          unitAr: pUnitRu,
          unitRu: pUnitRu,
          unitEn: pUnitRu,
          icon: pIcon || '📦',
        }),
      });
      setPAr('');
      setPRu('');
      setPEn('');
      await loadCatalog();
      notify('ok', '✅ Товар добавлен');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка добавления товара');
    }
  };

  const updateProductQty = async (id: string) => {
    const defaultQty = Number(productQtys[id]);
    if (Number.isNaN(defaultQty) || defaultQty < 0) {
      notify('err', 'Количество не может быть отрицательным');
      return;
    }
    try {
      await apiFetch(`/api/admin/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ defaultQty }),
      });
      await loadCatalog();
      notify('ok', '✅ Количество сохранено');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка обновления количества');
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      await loadCatalog();
      notify('ok', '✅ Удалено');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Ошибка удаления');
    }
  };

  const getCatName = (c: Category) => (lang === 'ar' ? c.nameAr : lang === 'ru' ? c.nameRu : c.nameEn);
  const getProdName = (p: Category['products'][0]) => (lang === 'ar' ? p.nameAr : lang === 'ru' ? p.nameRu : p.nameEn);
  const getMenuName = (m: BranchMenuItem) => (lang === 'ar' ? m.nameAr : lang === 'ru' ? m.nameRu : m.nameEn);

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          className={`fixed bottom-5 end-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold ${
            feedback.type === 'ok' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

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
            minLength={4}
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
            <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-900">{b.name}</div>
                <div className="text-xs text-slate-500">@{b.username}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  placeholder={t.password}
                  value={branchPasswords[b.id] || ''}
                  onChange={(e) => setBranchPasswords((prev) => ({ ...prev, [b.id]: e.target.value }))}
                  className="w-32 px-2 py-1 rounded border border-slate-300 text-xs"
                />
                <button
                  type="button"
                  onClick={() => updateBranchPassword(b.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium"
                >
                  <Save className="w-3.5 h-3.5" /> {t.save}
                </button>
                <button
                  type="button"
                  onClick={() => toggleBranch(b)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${
                    b.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" /> {b.isActive ? t.active : t.disabled}
                </button>
                <button
                  type="button"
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

        <form onSubmit={addMenuItem} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            placeholder="Название блюда"
            value={mRu}
            onChange={(e) => setMRu(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            required
          />
          <select
            value={mCategory}
            onChange={(e) => setMCategory(e.target.value as 'LAVASH' | 'PITA' | 'PLATE' | 'DRINKS' | 'ADDONS' | 'OTHER')}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="LAVASH">Лаваш</option>
            <option value="PITA">Пита</option>
            <option value="PLATE">Тарелка</option>
            <option value="DRINKS">Напитки</option>
            <option value="ADDONS">Добавки</option>
            <option value="OTHER">Другое</option>
          </select>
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
            <div key={m.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="font-semibold text-slate-900">{getMenuName(m)}</div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={m.category || 'LAVASH'}
                  onChange={(e) => updateMenuCategory(m.id, e.target.value)}
                  className="px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                >
                  <option value="LAVASH">Лаваш</option>
                  <option value="PITA">Пита</option>
                  <option value="PLATE">Тарелка</option>
                  <option value="DRINKS">Напитки</option>
                  <option value="ADDONS">Добавки</option>
                  <option value="OTHER">Другое</option>
                </select>
                <input
                  type="number"
                  step="0.5"
                  value={menuPrices[m.id] ?? m.price}
                  onChange={(e) => setMenuPrices((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  className="w-24 px-2 py-1 rounded border border-slate-300 text-center"
                />
                <button
                  type="button"
                  onClick={() => updateMenuPrice(m.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-800 text-xs font-medium"
                >
                  <Save className="w-3.5 h-3.5" /> {t.save}
                </button>
                <button
                  type="button"
                  onClick={() => toggleMenuItem(m)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                    m.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {m.isActive ? t.active : t.disabled}
                </button>
                <button type="button" onClick={() => deleteMenuItem(m.id)} className="text-red-600 hover:bg-red-50 p-1 rounded">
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
        <form onSubmit={addProduct} className="grid grid-cols-1 md:grid-cols-5 gap-3">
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
          <input placeholder="Название товара" value={pRu} onChange={(e) => setPRu(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" required />
          <input type="number" step="0.5" placeholder={t.defaultQty} value={pQty} onChange={(e) => setPQty(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          <input placeholder="Ед. изм. (кг / шт)" value={pUnitRu} onChange={(e) => setPUnitRu(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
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
                    <div key={p.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2 min-w-[140px]">
                        <span className="text-lg">{p.icon}</span>
                        <span className="font-medium text-slate-900">{getProdName(p)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.5"
                          value={productQtys[p.id] ?? p.defaultQty}
                          onChange={(e) => setProductQtys((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          className="w-20 px-2 py-1 rounded border border-slate-300 text-center"
                        />
                        <span className="text-slate-500 w-10">{lang === 'ar' ? p.unitAr : p.unitRu}</span>
                        <button
                          type="button"
                          onClick={() => updateProductQty(p.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-orange-100 hover:bg-orange-200 text-orange-800 text-xs font-medium"
                        >
                          <Save className="w-3.5 h-3.5" /> {t.save}
                        </button>
                        <button type="button" onClick={() => deleteProduct(p.id)} className="text-red-600 hover:bg-red-50 p-1 rounded">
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
