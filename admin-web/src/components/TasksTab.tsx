import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Power, CheckCircle2, Clock, Bell } from 'lucide-react';
import { Branch } from '../types';
import { apiFetch } from '../api';

interface Props {
  branches: Branch[];
}

interface TaskCompletion {
  id: string;
  branchId: string;
  completedAt: string;
  branch: { id: string; name: string };
}

interface DailyTask {
  id: string;
  branchId: string | null;
  title: string;
  description: string | null;
  reminderIntervalMinutes: number;
  isActive: boolean;
  branch: { id: string; name: string } | null;
  completions: TaskCompletion[];
}

export const TasksTab: React.FC<Props> = ({ branches }) => {
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [branchId, setBranchId] = useState('');
  const [interval, setInterval] = useState('15');
  const [msg, setMsg] = useState('');

  const loadTasks = async () => {
    const res = await apiFetch<{ tasks: DailyTask[] }>('/api/admin/tasks');
    setTasks(res.tasks);
  };

  useEffect(() => {
    loadTasks().catch(console.error);
  }, []);

  const showMsg = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(''), 3000);
  };

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/api/admin/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim() || undefined,
        branchId: branchId || null,
        reminderIntervalMinutes: Number(interval) || 15,
      }),
    });
    setTitle('');
    setDescription('');
    setInterval('15');
    await loadTasks();
    showMsg('✅ Задача добавлена');
  };

  const toggleTask = async (task: DailyTask) => {
    await apiFetch(`/api/admin/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !task.isActive }),
    });
    await loadTasks();
    showMsg('✅ Обновлено');
  };

  const deleteTask = async (id: string) => {
    await apiFetch(`/api/admin/tasks/${id}`, { method: 'DELETE' });
    await loadTasks();
    showMsg('✅ Удалено');
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="fixed bottom-5 end-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-lg text-sm font-semibold">
          {msg}
        </div>
      )}

      {/* Add Daily Task Form */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-orange-600" />
          <h3 className="font-bold text-lg text-slate-900">Ежедневные задачи для филиалов</h3>
        </div>

        <form onSubmit={addTask} className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input
            placeholder="Название задачи"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="md:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            required
          />
          <input
            placeholder="Описание (необязательно)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">Все филиалы</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              max="240"
              placeholder="Мин"
              title="Интервал напоминания (мин)"
              value={interval}
              onChange={(e) => setInterval(e.target.value)}
              className="w-20 px-2 py-2 rounded-lg border border-slate-300 text-sm text-center"
            />
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> Добавить
            </button>
          </div>
        </form>
      </div>

      {/* Tasks List & Today's Status */}
      <div className="space-y-3">
        {tasks.map((task) => {
          const targetBranches = task.branchId
            ? branches.filter((b) => b.id === task.branchId)
            : branches.filter((b) => b.isActive);
          const completedIds = new Set(task.completions.map((c) => c.branchId));

          return (
            <div key={task.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-slate-900 text-base">{task.title}</h4>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-medium">
                      {task.branch ? task.branch.name : 'Все филиалы'}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      Напоминание: каждые {task.reminderIntervalMinutes} мин
                    </span>
                  </div>
                  {task.description && <p className="text-sm text-slate-500 mt-1">{task.description}</p>}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleTask(task)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${
                      task.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" /> {task.isActive ? 'Активна' : 'Отключена'}
                  </button>
                  <button
                    onClick={() => deleteTask(task.id)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                    title="Удалить"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                {targetBranches.map((b) => {
                  const done = completedIds.has(b.id);
                  const comp = task.completions.find((c) => c.branchId === b.id);
                  return (
                    <span
                      key={b.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                        done
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                      {b.name}:{' '}
                      {done
                        ? `Выполнено (${new Date(comp!.completedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })})`
                        : 'Ожидает'}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
