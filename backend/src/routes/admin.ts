import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { OrderStatus } from '@prisma/client';
import { Server as SocketIOServer } from 'socket.io';
import { prisma } from '../prisma';
import { authenticate, AuthRequest, requireAdmin } from '../middleware/auth';
import { getRetentionDays, runAutoCleanup } from '../jobs/cleanup';
import { sendTelegramMessage } from '../services/telegram';

function csvEscape(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function createAdminRouter(io: SocketIOServer): Router {
  const router = Router();
  router.use(authenticate, requireAdmin);

  // Wrap async route handlers so Express 4 forwards rejected promises to the error middleware
  const methods = ['get', 'post', 'patch', 'put', 'delete'] as const;
  for (const m of methods) {
    const orig = (router as any)[m].bind(router);
    (router as any)[m] = (path: string, ...handlers: any[]) =>
      orig(
        path,
        ...handlers.map((fn) =>
          typeof fn === 'function'
            ? (req: any, res: any, next: any) => Promise.resolve(fn(req, res, next)).catch(next)
            : fn
        )
      );
  }

  // ==================== ORDERS ====================
  router.get('/orders', async (req, res) => {
    const branchId = req.query.branchId as string | undefined;
    const status = req.query.status as OrderStatus | undefined;

    const orders = await prisma.supplyOrder.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        branch: { select: { id: true, name: true, username: true } },
        items: { include: { product: true } },
      },
    });
    res.json({ orders });
  });

  router.patch('/orders/:id/status', async (req, res) => {
    const parsed = z.object({ status: z.enum(['NEW', 'PREPARING', 'DELIVERED']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    const order = await prisma.supplyOrder.update({
      where: { id: req.params.id },
      data: { status: parsed.data.status },
      include: {
        branch: { select: { id: true, name: true, username: true } },
        items: { include: { product: true } },
      },
    });

    io.emit('order:updated', order);
    res.json({ order });
  });

  router.delete('/orders/:id', async (req, res) => {
    const id = String(req.params.id);
    await prisma.supplyOrder.delete({ where: { id } });
    io.emit('order:deleted', { id });
    res.json({ ok: true });
  });

  // ==================== CASHFLOWS & ANALYTICS ====================
  router.get('/cashflows', async (req, res) => {
    const branchId = req.query.branchId as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;

    const cashflows = await prisma.dailyCashflow.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        ...(from || to
          ? {
              businessDate: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ businessDate: 'desc' }, { shiftNumber: 'desc' }],
      include: {
        branch: { select: { id: true, name: true, username: true } },
        saleItems: { include: { menuItem: true } },
      },
    });
    res.json({ cashflows });
  });

  router.post('/cashflows/:id/allow-reopen', async (req, res) => {
    const cashflow = await prisma.dailyCashflow.update({
      where: { id: req.params.id },
      data: { reopenApproved: true },
      include: {
        branch: { select: { id: true, name: true, username: true } },
        saleItems: { include: { menuItem: true } },
      },
    });
    res.json({ cashflow });
  });

  router.patch('/cashflows/:id', async (req, res) => {
    const parsed = z
      .object({
        cardAmount: z.number().min(0).optional(),
        cashAmount: z.number().min(0).optional(),
        cashBeforeShift: z.number().min(0).optional(),
        cashAfterShift: z.number().min(0).optional(),
        yandexGross: z.number().min(0).optional(),
        refundAmount: z.number().min(0).optional(),
        expensesAmount: z.number().min(0).optional(),
        expenseReason: z.string().max(500).nullable().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cashflow update data' });
      return;
    }

    const id = String(req.params.id);
    const existing = await prisma.dailyCashflow.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Cashflow not found' });
      return;
    }

    const cardAmount = parsed.data.cardAmount ?? existing.cardAmount;
    const cashAmount = parsed.data.cashAmount ?? existing.cashAmount;
    const cashBeforeShift = parsed.data.cashBeforeShift ?? existing.cashBeforeShift;
    const cashAfterShift = parsed.data.cashAfterShift ?? existing.cashAfterShift;
    const yandexGross = parsed.data.yandexGross ?? existing.yandexGross;
    const refundAmount = parsed.data.refundAmount ?? existing.refundAmount;
    const expensesAmount = parsed.data.expensesAmount ?? existing.expensesAmount;
    const expenseReason =
      parsed.data.expenseReason !== undefined ? parsed.data.expenseReason : existing.expenseReason;

    const yandexNet = Number((yandexGross * 0.65).toFixed(2));
    const expectedCash = Number((cashBeforeShift + cashAmount - expensesAmount - refundAmount).toFixed(2));
    const cashDelta = Number((cashAfterShift - expectedCash).toFixed(2));
    const totalRevenue = Number((cardAmount + cashAmount + yandexNet - refundAmount).toFixed(2));
    const netAmount = Number((totalRevenue - expensesAmount).toFixed(2));

    const cashflow = await prisma.dailyCashflow.update({
      where: { id },
      data: {
        cardAmount,
        cashAmount,
        cashBeforeShift,
        cashAfterShift,
        cashDelta,
        yandexGross,
        yandexNet,
        refundAmount,
        expensesAmount,
        expenseReason,
        totalRevenue,
        netAmount,
      },
      include: {
        branch: { select: { id: true, name: true, username: true } },
        saleItems: { include: { menuItem: true } },
      },
    });
    res.json({ cashflow });
  });

  router.delete('/cashflows/:id', async (req, res) => {
    await prisma.dailyCashflow.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  });

  // Admin view & delete POS customer orders
  router.get('/pos-orders', async (req, res) => {
    const branchId = req.query.branchId as string | undefined;
    const posOrders = await prisma.customerOrder.findMany({
      where: { ...(branchId ? { branchId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        branch: { select: { id: true, name: true } },
        items: { include: { menuItem: true } },
      },
    });
    res.json({ posOrders });
  });

  router.delete('/pos-orders/:id', async (req, res) => {
    await prisma.customerOrder.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  });

  router.get('/analytics', async (req, res) => {
    const branchId = req.query.branchId as string | undefined;
    const period = (req.query.period as string) || '60days'; // daily | monthly | yearly | 60days

    const now = new Date();
    const startDate = new Date(now);
    if (period === 'daily') {
      startDate.setDate(now.getDate() - 1);
    } else if (period === 'monthly') {
      startDate.setDate(now.getDate() - 30);
    } else if (period === 'yearly') {
      startDate.setDate(now.getDate() - 365);
    } else {
      startDate.setDate(now.getDate() - getRetentionDays());
    }
    const fromStr = startDate.toISOString().slice(0, 10);

    const cashflows = await prisma.dailyCashflow.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        businessDate: { gte: fromStr },
      },
      orderBy: [{ businessDate: 'asc' }, { shiftNumber: 'asc' }],
      include: { branch: { select: { id: true, name: true } } },
    });

    const totals = cashflows.reduce(
      (acc, c) => {
        acc.totalRevenue += c.totalRevenue;
        acc.cardAmount += c.cardAmount;
        acc.cashAmount += c.cashAmount;
        acc.yandexGross += c.yandexGross;
        acc.yandexNet += c.yandexNet;
        acc.salesTotal += c.salesTotal;
        acc.expensesAmount += c.expensesAmount;
        acc.netAmount += c.netAmount;
        return acc;
      },
      {
        totalRevenue: 0,
        cardAmount: 0,
        cashAmount: 0,
        yandexGross: 0,
        yandexNet: 0,
        salesTotal: 0,
        expensesAmount: 0,
        netAmount: 0,
      }
    );

    // Aggregate both Shift 1 and Shift 2 by businessDate for Bar Chart
    const byDateMap = new Map<
      string,
      {
        date: string;
        card: number;
        cash: number;
        yandexNet: number;
        salesTotal: number;
        expenses: number;
        total: number;
        net: number;
      }
    >();

    for (const c of cashflows) {
      const existing = byDateMap.get(c.businessDate) || {
        date: c.businessDate,
        card: 0,
        cash: 0,
        yandexNet: 0,
        salesTotal: 0,
        expenses: 0,
        total: 0,
        net: 0,
      };
      existing.card += c.cardAmount;
      existing.cash += c.cashAmount;
      existing.yandexNet += c.yandexNet;
      existing.salesTotal += c.salesTotal;
      existing.expenses += c.expensesAmount;
      existing.total += c.totalRevenue;
      existing.net += c.netAmount;
      byDateMap.set(c.businessDate, existing);
    }

    // Aggregate top-selling menu items from CustomerOrderItem
    const posItems = await prisma.customerOrderItem.findMany({
      where: {
        customerOrder: {
          ...(branchId ? { branchId } : {}),
          businessDate: { gte: fromStr },
        },
      },
      include: { menuItem: true },
    });

    const menuAgg = new Map<string, { nameRu: string; nameAr: string; nameEn: string; qty: number; revenue: number }>();
    for (const item of posItems) {
      const key = item.menuItemId;
      const cur = menuAgg.get(key) || {
        nameRu: item.menuItem.nameRu,
        nameAr: item.menuItem.nameAr,
        nameEn: item.menuItem.nameEn,
        qty: 0,
        revenue: 0,
      };
      cur.qty += item.quantity;
      cur.revenue += item.lineTotal;
      menuAgg.set(key, cur);
    }

    const topMenuItems = Array.from(menuAgg.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 12);

    res.json({
      totals: {
        totalRevenue: Number(totals.totalRevenue.toFixed(2)),
        cardAmount: Number(totals.cardAmount.toFixed(2)),
        cashAmount: Number(totals.cashAmount.toFixed(2)),
        yandexGross: Number(totals.yandexGross.toFixed(2)),
        yandexNet: Number(totals.yandexNet.toFixed(2)),
        salesTotal: Number(totals.salesTotal.toFixed(2)),
        expensesAmount: Number(totals.expensesAmount.toFixed(2)),
        netAmount: Number(totals.netAmount.toFixed(2)),
      },
      series: Array.from(byDateMap.values()),
      topMenuItems,
      count: cashflows.length,
    });
  });

  // ==================== ADMIN ACCOUNTS & PASSWORD ====================
  router.post('/change-password', async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(4),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Password must be at least 4 characters' });
      return;
    }

    const admin = await prisma.adminUser.findUnique({ where: { id: req.user!.id } });
    if (!admin || !(await bcrypt.compare(parsed.data.currentPassword, admin.passwordHash))) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await prisma.adminUser.update({
      where: { id: admin.id },
      data: { passwordHash },
    });
    res.json({ ok: true });
  });

  router.get('/admins', async (req: AuthRequest, res) => {
    const caller = await prisma.adminUser.findUnique({ where: { id: req.user!.id } });
    const callerIsHidden = Boolean(caller?.isHidden);

    const admins = await prisma.adminUser.findMany({
      where: callerIsHidden ? {} : { isHidden: false },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        username: true,
        isHidden: true,
        createdAt: true,
      },
    });
    res.json({ admins, callerIsHidden });
  });

  router.post('/admins', async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        username: z.string().min(2),
        password: z.string().min(4),
        isHidden: z.boolean().optional().default(false),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid admin data (password min 4 chars)' });
      return;
    }

    const caller = await prisma.adminUser.findUnique({ where: { id: req.user!.id } });
    const allowHidden = Boolean(caller?.isHidden) && parsed.data.isHidden;

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const admin = await prisma.adminUser.create({
      data: {
        username: parsed.data.username.trim(),
        passwordHash,
        isHidden: allowHidden,
      },
      select: { id: true, username: true, isHidden: true, createdAt: true },
    });
    res.status(201).json({ admin });
  });

  router.patch('/admins/:id', async (req: AuthRequest, res) => {
    const parsed = z.object({ password: z.string().min(4) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Password must be at least 4 characters' });
      return;
    }

    const targetId = String(req.params.id);
    const caller = await prisma.adminUser.findUnique({ where: { id: req.user!.id } });
    const target = await prisma.adminUser.findUnique({ where: { id: targetId } });
    if (!target || (target.isHidden && !caller?.isHidden)) {
      res.status(404).json({ error: 'Admin not found' });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    await prisma.adminUser.update({
      where: { id: target.id },
      data: { passwordHash },
    });
    res.json({ ok: true });
  });

  router.delete('/admins/:id', async (req: AuthRequest, res) => {
    const targetId = String(req.params.id);
    if (targetId === req.user!.id) {
      res.status(400).json({ error: 'Cannot delete your own active account' });
      return;
    }

    const caller = await prisma.adminUser.findUnique({ where: { id: req.user!.id } });
    const target = await prisma.adminUser.findUnique({ where: { id: targetId } });
    if (!target || (target.isHidden && !caller?.isHidden)) {
      res.status(404).json({ error: 'Admin not found' });
      return;
    }

    await prisma.adminUser.delete({ where: { id: target.id } });
    res.json({ ok: true });
  });

  // ==================== BRANCHES CRUD ====================
  router.get('/branches', async (_req, res) => {
    const branches = await prisma.branch.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        username: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    res.json({ branches });
  });

  router.post('/branches', async (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(1),
        username: z.string().min(2),
        password: z.string().min(4),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid branch data' });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const branch = await prisma.branch.create({
      data: {
        name: parsed.data.name.trim(),
        username: parsed.data.username.trim(),
        passwordHash,
      },
      select: { id: true, name: true, username: true, isActive: true, createdAt: true },
    });
    res.status(201).json({ branch });
  });

  router.patch('/branches/:id', async (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(1).optional(),
        username: z.string().min(2).optional(),
        password: z.string().min(4).optional(),
        isActive: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid branch update data' });
      return;
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) data.name = parsed.data.name.trim();
    if (parsed.data.username !== undefined) data.username = parsed.data.username.trim();
    if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;
    if (parsed.data.password) data.passwordHash = await bcrypt.hash(parsed.data.password, 10);

    const branch = await prisma.branch.update({
      where: { id: req.params.id },
      data,
      select: { id: true, name: true, username: true, isActive: true, createdAt: true },
    });
    res.json({ branch });
  });

  router.delete('/branches/:id', async (req, res) => {
    await prisma.branch.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  });

  // ==================== PER-BRANCH MENU CRUD ====================
  router.get('/branches/:branchId/menu', async (req, res) => {
    const menuItems = await prisma.branchMenuItem.findMany({
      where: { branchId: req.params.branchId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({ menuItems });
  });

  router.post('/branches/:branchId/menu', async (req, res) => {
    const parsed = z
      .object({
        nameRu: z.string().min(1),
        nameAr: z.string().min(1),
        nameEn: z.string().min(1),
        price: z.number().min(0),
        category: z.enum(['LAVASH', 'PITA', 'PLATE', 'DRINKS', 'ADDONS', 'OTHER']).optional().default('LAVASH'),
        isActive: z.boolean().optional().default(true),
        sortOrder: z.number().int().optional().default(0),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid menu item data' });
      return;
    }

    const menuItem = await prisma.branchMenuItem.create({
      data: {
        branchId: req.params.branchId,
        nameRu: parsed.data.nameRu.trim(),
        nameAr: parsed.data.nameAr.trim(),
        nameEn: parsed.data.nameEn.trim(),
        price: parsed.data.price,
        category: parsed.data.category,
        isActive: parsed.data.isActive,
        sortOrder: parsed.data.sortOrder,
      },
    });
    res.status(201).json({ menuItem });
  });

  router.patch('/menu/:id', async (req, res) => {
    const parsed = z
      .object({
        nameRu: z.string().min(1).optional(),
        nameAr: z.string().min(1).optional(),
        nameEn: z.string().min(1).optional(),
        price: z.number().min(0).optional(),
        category: z.enum(['LAVASH', 'PITA', 'PLATE', 'DRINKS', 'ADDONS', 'OTHER']).optional(),
        isActive: z.boolean().optional(),
        sortOrder: z.number().int().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid menu item update' });
      return;
    }

    const menuItem = await prisma.branchMenuItem.update({
      where: { id: req.params.id },
      data: parsed.data,
    });
    res.json({ menuItem });
  });

  router.delete('/menu/:id', async (req, res) => {
    const usedCount = await prisma.shiftSaleItem.count({ where: { menuItemId: req.params.id } });
    if (usedCount > 0) {
      await prisma.branchMenuItem.update({ where: { id: req.params.id }, data: { isActive: false } });
    } else {
      await prisma.branchMenuItem.delete({ where: { id: req.params.id } });
    }
    res.json({ ok: true });
  });

  // ==================== CATALOG & PRODUCTS CRUD ====================
  router.get('/catalog', async (_req, res) => {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        products: { orderBy: { sortOrder: 'asc' } },
      },
    });
    res.json({ categories });
  });

  router.post('/products', async (req, res) => {
    const parsed = z
      .object({
        categoryId: z.string().uuid(),
        nameAr: z.string().min(1),
        nameRu: z.string().min(1),
        nameEn: z.string().min(1),
        defaultQty: z.number().min(0),
        unitAr: z.string().min(1),
        unitRu: z.string().min(1),
        unitEn: z.string().min(1),
        icon: z.string().min(1).default('📦'),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product data' });
      return;
    }

    const product = await prisma.product.create({ data: parsed.data });
    res.status(201).json({ product });
  });

  router.patch('/products/:id', async (req, res) => {
    const parsed = z
      .object({
        categoryId: z.string().uuid().optional(),
        nameAr: z.string().min(1).optional(),
        nameRu: z.string().min(1).optional(),
        nameEn: z.string().min(1).optional(),
        defaultQty: z.number().min(0).optional(),
        unitAr: z.string().min(1).optional(),
        unitRu: z.string().min(1).optional(),
        unitEn: z.string().min(1).optional(),
        icon: z.string().min(1).optional(),
        isActive: z.boolean().optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product update' });
      return;
    }

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: parsed.data,
    });
    res.json({ product });
  });

  router.delete('/products/:id', async (req, res) => {
    // Soft-disable if referenced in orders, otherwise delete
    const count = await prisma.supplyOrderItem.count({ where: { productId: req.params.id } });
    if (count > 0) {
      await prisma.product.update({ where: { id: req.params.id }, data: { isActive: false } });
    } else {
      await prisma.product.delete({ where: { id: req.params.id } });
    }
    res.json({ ok: true });
  });

  // ==================== SETTINGS & TELEGRAM ====================
  router.get('/settings', async (_req, res) => {
    const settings = await prisma.systemSetting.findMany();
    const map: Record<string, string> = {};
    for (const s of settings) {
      map[s.key] = s.value;
    }
    res.json({
      telegram_bot_token: map.telegram_bot_token || process.env.TELEGRAM_BOT_TOKEN || '',
      telegram_chat_id: map.telegram_chat_id || process.env.TELEGRAM_CHAT_ID || '',
    });
  });

  router.put('/settings', async (req, res) => {
    const parsed = z
      .object({
        telegram_bot_token: z.string().optional(),
        telegram_chat_id: z.string().optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings' });
      return;
    }

    if (parsed.data.telegram_bot_token !== undefined) {
      await prisma.systemSetting.upsert({
        where: { key: 'telegram_bot_token' },
        update: { value: parsed.data.telegram_bot_token.trim() },
        create: { key: 'telegram_bot_token', value: parsed.data.telegram_bot_token.trim() },
      });
    }

    if (parsed.data.telegram_chat_id !== undefined) {
      await prisma.systemSetting.upsert({
        where: { key: 'telegram_chat_id' },
        update: { value: parsed.data.telegram_chat_id.trim() },
        create: { key: 'telegram_chat_id', value: parsed.data.telegram_chat_id.trim() },
      });
    }

    res.json({ ok: true });
  });

  router.post('/settings/test-telegram', async (_req, res) => {
    const result = await sendTelegramMessage('✅ <b>Shawarma Manager:</b> Telegram notifications are working!');
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Failed to send test message' });
      return;
    }
    res.json({ ok: true });
  });

  // ==================== STORAGE & AUTO-CLEANUP ====================
  router.get('/storage-status', async (_req, res) => {
    const [ordersCount, cashflowsCount, logsCount, branchesCount, productsCount, lastCleanup, lastSummary] =
      await Promise.all([
        prisma.supplyOrder.count(),
        prisma.dailyCashflow.count(),
        prisma.auditLog.count(),
        prisma.branch.count(),
        prisma.product.count(),
        prisma.systemSetting.findUnique({ where: { key: 'last_cleanup_at' } }),
        prisma.systemSetting.findUnique({ where: { key: 'last_cleanup_summary' } }),
      ]);

    res.json({
      retentionDays: getRetentionDays(),
      lastCleanupAt: lastCleanup?.value || null,
      lastCleanupSummary: lastSummary ? JSON.parse(lastSummary.value) : null,
      counts: {
        orders: ordersCount,
        cashflows: cashflowsCount,
        logs: logsCount,
        branches: branchesCount,
        products: productsCount,
      },
    });
  });

  router.post('/storage-cleanup', async (_req, res) => {
    const summary = await runAutoCleanup();
    res.json({ summary });
  });

  // ==================== CSV / EXCEL EXPORT ====================
  router.get('/export/orders', async (_req, res) => {
    const orders = await prisma.supplyOrder.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        branch: { select: { name: true, username: true } },
        items: { include: { product: true } },
      },
    });

    const header = ['Order ID', 'Date', 'Branch', 'Status', 'Order Note', 'Product (RU)', 'Product (AR)', 'Quantity', 'Unit', 'Item Note'];
    const rows: string[] = [header.join(',')];

    for (const o of orders) {
      for (const item of o.items) {
        rows.push(
          [
            csvEscape(o.id),
            csvEscape(o.createdAt.toISOString()),
            csvEscape(o.branch.name),
            csvEscape(o.status),
            csvEscape(o.note),
            csvEscape(item.product.nameRu),
            csvEscape(item.product.nameAr),
            csvEscape(item.quantity),
            csvEscape(item.product.unitRu),
            csvEscape(item.note),
          ].join(',')
        );
      }
    }

    // UTF-8 BOM so Excel opens Arabic & Cyrillic properly
    const csvContent = '\uFEFF' + rows.join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="supply-orders-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csvContent);
  });

  router.get('/export/cashflows', async (_req, res) => {
    const cashflows = await prisma.dailyCashflow.findMany({
      orderBy: [{ businessDate: 'desc' }, { shiftNumber: 'desc' }],
      include: { branch: { select: { name: true } } },
    });

    const header = [
      'Date',
      'Shift',
      'Branch',
      'Cash Before',
      'Cash After',
      'Cash Delta',
      'Card',
      'Yandex Gross',
      'Yandex Net (65%)',
      'Menu Sales Total',
      'Refund',
      'Expenses',
      'Expense Reason',
      'Total Revenue',
      'Net Amount',
    ];
    const rows: string[] = [header.join(',')];

    for (const c of cashflows) {
      rows.push(
        [
          csvEscape(c.businessDate),
          csvEscape(c.shiftNumber),
          csvEscape(c.branch.name),
          csvEscape(c.cashBeforeShift),
          csvEscape(c.cashAfterShift),
          csvEscape(c.cashDelta),
          csvEscape(c.cardAmount),
          csvEscape(c.yandexGross),
          csvEscape(c.yandexNet),
          csvEscape(c.salesTotal),
          csvEscape(c.refundAmount),
          csvEscape(c.expensesAmount),
          csvEscape(c.expenseReason),
          csvEscape(c.totalRevenue),
          csvEscape(c.netAmount),
        ].join(',')
      );
    }

    const csvContent = '\uFEFF' + rows.join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="daily-cashflows-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csvContent);
  });

  // ==================== DAILY TASKS CRUD ====================
  router.get('/tasks', async (req, res) => {
    const today = (req.query.date as string) || new Date().toISOString().slice(0, 10);
    const tasks = await prisma.dailyTask.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        branch: { select: { id: true, name: true } },
        completions: {
          where: { businessDate: today },
          include: { branch: { select: { id: true, name: true } } },
        },
      },
    });
    res.json({ businessDate: today, tasks });
  });

  router.post('/tasks', async (req, res) => {
    const parsed = z
      .object({
        title: z.string().min(1).max(200),
        description: z.string().max(500).optional(),
        branchId: z.string().uuid().nullable().optional(),
        reminderIntervalMinutes: z.number().int().min(1).max(240).default(15),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task data' });
      return;
    }

    const task = await prisma.dailyTask.create({
      data: {
        title: parsed.data.title.trim(),
        description: parsed.data.description?.trim() || null,
        branchId: parsed.data.branchId || null,
        reminderIntervalMinutes: parsed.data.reminderIntervalMinutes,
      },
      include: {
        branch: { select: { id: true, name: true } },
        completions: true,
      },
    });
    res.status(201).json({ task });
  });

  router.patch('/tasks/:id', async (req, res) => {
    const parsed = z
      .object({
        title: z.string().min(1).max(200).optional(),
        description: z.string().max(500).nullable().optional(),
        branchId: z.string().uuid().nullable().optional(),
        reminderIntervalMinutes: z.number().int().min(1).max(240).optional(),
        isActive: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task update' });
      return;
    }

    const task = await prisma.dailyTask.update({
      where: { id: String(req.params.id) },
      data: parsed.data,
      include: {
        branch: { select: { id: true, name: true } },
        completions: true,
      },
    });
    res.json({ task });
  });

  router.delete('/tasks/:id', async (req, res) => {
    await prisma.dailyTask.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  });

  return router;
}
