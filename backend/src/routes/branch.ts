import { Router } from 'express';
import { z } from 'zod';
import { Server as SocketIOServer } from 'socket.io';
import { prisma } from '../prisma';
import { authenticate, AuthRequest, requireBranch } from '../middleware/auth';
import { sendTelegramMessage } from '../services/telegram';

export function createBranchRouter(io: SocketIOServer): Router {
  const router = Router();
  router.use(authenticate, requireBranch);

  // Get categories and active products
  router.get('/catalog', async (_req, res) => {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        products: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    res.json({ categories });
  });

  // Get branch order history
  router.get('/orders', async (req: AuthRequest, res) => {
    const orders = await prisma.supplyOrder.findMany({
      where: { branchId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        items: {
          include: { product: true },
        },
      },
    });
    res.json({ orders });
  });

  // Create new supply order
  const createOrderSchema = z.object({
    note: z.string().max(500).optional(),
    items: z
      .array(
        z.object({
          productId: z.string().uuid(),
          quantity: z.number().positive(),
          note: z.string().max(200).optional(),
        })
      )
      .min(1),
  });

  router.post('/orders', async (req: AuthRequest, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order payload', details: parsed.error.flatten() });
      return;
    }

    const branchId = req.user!.id;
    const { note, items } = parsed.data;

    const order = await prisma.supplyOrder.create({
      data: {
        branchId,
        note: note?.trim() || null,
        items: {
          create: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            note: item.note?.trim() || null,
          })),
        },
      },
      include: {
        branch: { select: { id: true, name: true, username: true } },
        items: { include: { product: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'ORDER_CREATED',
        details: `Branch ${order.branch.name} submitted supply order ${order.id} (${order.items.length} items)`,
      },
    });

    // Notify Admin Dashboard in real-time
    io.emit('order:created', order);

    // Send Telegram notification
    const lines = order.items
      .slice(0, 25)
      .map((i) => `• ${i.product.icon} ${i.product.nameRu} (${i.product.nameAr}): <b>${i.quantity} ${i.product.unitRu}</b>${i.note ? ` — <i>${i.note}</i>` : ''}`);
    const extraCount = order.items.length > 25 ? `\n... +${order.items.length - 25} more` : '';
    const tgText =
      `📦 <b>طلب بازة جديد / Новый заказ</b>\n` +
      `🏪 <b>الفرع / Филиал:</b> ${order.branch.name}\n` +
      `🕒 <b>الوقت:</b> ${new Date(order.createdAt).toLocaleString('ru-RU')}\n` +
      (order.note ? `📝 <b>ملاحظة:</b> ${order.note}\n` : '') +
      `\n${lines.join('\n')}${extraCount}`;

    sendTelegramMessage(tgText).catch(() => {});

    res.status(201).json({ order });
  });

  // Check today's cashflow status
  router.get('/cashflow/today', async (req: AuthRequest, res) => {
    const today = (req.query.date as string) || new Date().toISOString().slice(0, 10);
    const existing = await prisma.dailyCashflow.findUnique({
      where: {
        branchId_businessDate: {
          branchId: req.user!.id,
          businessDate: today,
        },
      },
    });
    res.json({
      businessDate: today,
      submitted: Boolean(existing),
      cashflow: existing,
      canSubmit: !existing || existing.reopenApproved,
    });
  });

  // Get branch cashflow history
  router.get('/cashflow/history', async (req: AuthRequest, res) => {
    const cashflows = await prisma.dailyCashflow.findMany({
      where: { branchId: req.user!.id },
      orderBy: { businessDate: 'desc' },
      take: 60,
    });
    res.json({ cashflows });
  });

  // Submit daily cashflow
  const cashflowSchema = z.object({
    businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    cardAmount: z.number().min(0),
    cashAmount: z.number().min(0),
    expensesAmount: z.number().min(0),
    expenseReason: z.string().max(500).optional(),
  });

  router.post('/cashflow', async (req: AuthRequest, res) => {
    const parsed = cashflowSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cashflow data', details: parsed.error.flatten() });
      return;
    }

    const branchId = req.user!.id;
    const businessDate = parsed.data.businessDate || new Date().toISOString().slice(0, 10);
    const { cardAmount, cashAmount, expensesAmount, expenseReason } = parsed.data;

    if (expensesAmount > 0 && (!expenseReason || !expenseReason.trim())) {
      res.status(400).json({ error: 'Expense reason is required when expenses > 0' });
      return;
    }

    const existing = await prisma.dailyCashflow.findUnique({
      where: { branchId_businessDate: { branchId, businessDate } },
    });

    if (existing && !existing.reopenApproved) {
      res.status(409).json({
        error: 'Daily cashflow already closed for this date. Manager approval is required to re-submit.',
        code: 'ALREADY_CLOSED',
      });
      return;
    }

    const totalRevenue = Number((cardAmount + cashAmount).toFixed(2));
    const netAmount = Number((totalRevenue - expensesAmount).toFixed(2));

    const cashflow = existing
      ? await prisma.dailyCashflow.update({
          where: { id: existing.id },
          data: {
            cardAmount,
            cashAmount,
            expensesAmount,
            expenseReason: expenseReason?.trim() || null,
            totalRevenue,
            netAmount,
            reopenApproved: false,
          },
          include: { branch: { select: { id: true, name: true, username: true } } },
        })
      : await prisma.dailyCashflow.create({
          data: {
            branchId,
            businessDate,
            cardAmount,
            cashAmount,
            expensesAmount,
            expenseReason: expenseReason?.trim() || null,
            totalRevenue,
            netAmount,
          },
          include: { branch: { select: { id: true, name: true, username: true } } },
        });

    await prisma.auditLog.create({
      data: {
        action: 'CASHFLOW_SUBMITTED',
        details: `Branch ${cashflow.branch.name} closed ${businessDate}: Total=${totalRevenue}, Net=${netAmount}`,
      },
    });

    io.emit('cashflow:created', cashflow);

    const tgText =
      `💰 <b>إغلاق كاشير يومي / Закрытие кассы</b>\n` +
      `🏪 <b>الفرع / Филиал:</b> ${cashflow.branch.name}\n` +
      `📅 <b>التاريخ:</b> ${businessDate}\n` +
      `💳 <b>البطاقة (Карта):</b> ${cardAmount.toFixed(2)}\n` +
      `💵 <b>الكاش (Кэш):</b> ${cashAmount.toFixed(2)}\n` +
      `🧾 <b>المصاريف (Расходы):</b> ${expensesAmount.toFixed(2)}${expenseReason ? ` (${expenseReason})` : ''}\n` +
      `📊 <b>الإجمالي (Итого):</b> ${totalRevenue.toFixed(2)}\n` +
      `✅ <b>الصافي (Чистыми):</b> <b>${netAmount.toFixed(2)}</b>`;

    sendTelegramMessage(tgText).catch(() => {});

    res.status(201).json({ cashflow });
  });

  return router;
}
