import { Router } from 'express';
import { z } from 'zod';
import { Server as SocketIOServer } from 'socket.io';
import { prisma } from '../prisma';
import { authenticate, AuthRequest, requireBranch } from '../middleware/auth';
import { sendTelegramMessage } from '../services/telegram';

export function createBranchRouter(io: SocketIOServer): Router {
  const router = Router();
  router.use(authenticate, requireBranch);

  // Get categories and active supply products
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

  // Get branch-specific active menu items for sales entry
  router.get('/menu', async (req: AuthRequest, res) => {
    const menuItems = await prisma.branchMenuItem.findMany({
      where: { branchId: req.user!.id, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({ menuItems });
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

    io.emit('order:created', order);

    const lines = order.items
      .slice(0, 25)
      .map(
        (i) =>
          `• ${i.product.icon} ${i.product.nameRu} (${i.product.nameAr}): <b>${i.quantity} ${i.product.unitRu}</b>${i.note ? ` — <i>${i.note}</i>` : ''}`
      );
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

  async function getPosSummary(branchId: string, businessDate: string, shiftNumber: number) {
    const orders = await prisma.customerOrder.findMany({
      where: { branchId, businessDate, shiftNumber },
      orderBy: { createdAt: 'desc' },
      include: { items: { include: { menuItem: true } } },
    });

    let cashTotal = 0;
    let cardTotal = 0;
    let yandexGross = 0;
    let yandexNet = 0;
    let menuSalesTotal = 0;
    const itemQuantities: Record<string, number> = {};

    for (const o of orders) {
      menuSalesTotal += o.totalAmount;
      if (o.paymentMethod === 'CASH') {
        cashTotal += o.cashPaid > 0 ? o.cashPaid : o.totalAmount;
      } else if (o.paymentMethod === 'CARD') {
        cardTotal += o.cardPaid > 0 ? o.cardPaid : o.totalAmount;
      } else if (o.paymentMethod === 'MIXED') {
        cashTotal += o.cashPaid;
        cardTotal += o.cardPaid;
      } else if (o.paymentMethod === 'YANDEX') {
        yandexGross += o.totalAmount;
        yandexNet += o.yandexNet;
      }
      for (const item of o.items) {
        itemQuantities[item.menuItemId] = (itemQuantities[item.menuItemId] || 0) + item.quantity;
      }
    }

    return {
      orders,
      summary: {
        orderCount: orders.length,
        cashTotal: Number(cashTotal.toFixed(2)),
        cardTotal: Number(cardTotal.toFixed(2)),
        yandexGross: Number(yandexGross.toFixed(2)),
        yandexNet: Number(yandexNet.toFixed(2)),
        menuSalesTotal: Number(menuSalesTotal.toFixed(2)),
        itemQuantities,
      },
    };
  }

  // Get today's POS customer orders & aggregated summary for a shift
  router.get('/pos-orders', async (req: AuthRequest, res) => {
    const today = (req.query.date as string) || new Date().toISOString().slice(0, 10);
    const shiftNumber = Number(req.query.shiftNumber || 1) === 2 ? 2 : 1;
    const result = await getPosSummary(req.user!.id, today, shiftNumber);
    res.json({ businessDate: today, shiftNumber, ...result });
  });

  // Save a customer POS order from the branch menu into the cash register
  const posOrderSchema = z.object({
    businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    shiftNumber: z.number().int().min(1).max(2).default(1),
    paymentMethod: z.enum(['CASH', 'CARD', 'YANDEX', 'MIXED']).default('CASH'),
    cashPaid: z.number().min(0).optional(),
    cardPaid: z.number().min(0).optional(),
    note: z.string().max(300).optional(),
    items: z
      .array(
        z.object({
          menuItemId: z.string().uuid(),
          quantity: z.number().int().min(1),
        })
      )
      .min(1),
  });

  router.post('/pos-orders', async (req: AuthRequest, res) => {
    const parsed = posOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid POS order payload', details: parsed.error.flatten() });
      return;
    }

    const branchId = req.user!.id;
    const businessDate = parsed.data.businessDate || new Date().toISOString().slice(0, 10);
    const { shiftNumber, paymentMethod, note, items } = parsed.data;

    const menuIds = items.map((i) => i.menuItemId);
    const dbMenuItems = await prisma.branchMenuItem.findMany({
      where: { id: { in: menuIds }, branchId },
    });
    const menuMap = new Map(dbMenuItems.map((m) => [m.id, m]));

    let totalAmount = 0;
    const resolvedItems: Array<{ menuItemId: string; quantity: number; unitPrice: number; lineTotal: number }> = [];

    for (const i of items) {
      const m = menuMap.get(i.menuItemId);
      if (!m) continue;
      const lineTotal = Number((m.price * i.quantity).toFixed(2));
      totalAmount += lineTotal;
      resolvedItems.push({
        menuItemId: m.id,
        quantity: i.quantity,
        unitPrice: m.price,
        lineTotal,
      });
    }

    if (resolvedItems.length === 0) {
      res.status(400).json({ error: 'No valid menu items found' });
      return;
    }

    totalAmount = Number(totalAmount.toFixed(2));

    let cashPaid = 0;
    let cardPaid = 0;
    if (paymentMethod === 'CASH') {
      cashPaid = totalAmount;
    } else if (paymentMethod === 'CARD') {
      cardPaid = totalAmount;
    } else if (paymentMethod === 'MIXED') {
      cashPaid = Number((parsed.data.cashPaid ?? 0).toFixed(2));
      cardPaid = Number((parsed.data.cardPaid ?? 0).toFixed(2));
      if (Math.abs(cashPaid + cardPaid - totalAmount) > 0.05) {
        res.status(400).json({ error: 'Cash + Card must equal order total' });
        return;
      }
    }

    const yandexNet = paymentMethod === 'YANDEX' ? Number((totalAmount * 0.65).toFixed(2)) : 0;

    const order = await prisma.customerOrder.create({
      data: {
        branchId,
        businessDate,
        shiftNumber,
        paymentMethod,
        cashPaid,
        cardPaid,
        totalAmount,
        yandexNet,
        note: note?.trim() || null,
        items: {
          create: resolvedItems,
        },
      },
      include: {
        items: { include: { menuItem: true } },
      },
    });

    res.status(201).json({ order });
  });

  // Only Admin can delete/void POS customer orders
  router.delete('/pos-orders/:id', async (_req: AuthRequest, res) => {
    res.status(403).json({ error: 'Only Admin can delete saved customer orders' });
  });

  // Check today's cashflow status for both shifts (1 & 2) + POS summaries
  router.get('/cashflow/today', async (req: AuthRequest, res) => {
    const today = (req.query.date as string) || new Date().toISOString().slice(0, 10);
    const [rows, pos1, pos2] = await Promise.all([
      prisma.dailyCashflow.findMany({
        where: {
          branchId: req.user!.id,
          businessDate: today,
        },
        include: {
          saleItems: { include: { menuItem: true } },
        },
      }),
      getPosSummary(req.user!.id, today, 1),
      getPosSummary(req.user!.id, today, 2),
    ]);

    const shift1 = rows.find((r) => r.shiftNumber === 1) || null;
    const shift2 = rows.find((r) => r.shiftNumber === 2) || null;

    res.json({
      businessDate: today,
      shifts: {
        1: shift1,
        2: shift2,
      },
      posSummary: {
        1: pos1.summary,
        2: pos2.summary,
      },
      canSubmitShift1: !shift1 || shift1.reopenApproved,
      canSubmitShift2: !shift2 || shift2.reopenApproved,
      submitted: Boolean(shift1 && shift2),
      canSubmit: !shift1 || shift1.reopenApproved || !shift2 || shift2.reopenApproved,
    });
  });

  // Get branch cashflow history
  router.get('/cashflow/history', async (req: AuthRequest, res) => {
    const cashflows = await prisma.dailyCashflow.findMany({
      where: { branchId: req.user!.id },
      orderBy: [{ businessDate: 'desc' }, { shiftNumber: 'desc' }],
      take: 120,
      include: {
        saleItems: { include: { menuItem: true } },
      },
    });
    res.json({ cashflows });
  });

  // Submit daily cashflow (Shift 1 or Shift 2)
  const cashflowSchema = z.object({
    businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    shiftNumber: z.number().int().min(1).max(2).default(1),
    cardAmount: z.number().min(0).default(0),
    cashBeforeShift: z.number().min(0).default(0),
    cashAfterShift: z.number().min(0).default(0),
    cashAmount: z.number().min(0).optional(),
    yandexGross: z.number().min(0).default(0),
    refundAmount: z.number().min(0).default(0),
    expensesAmount: z.number().min(0).default(0),
    expenseReason: z.string().max(500).optional(),
    saleItems: z
      .array(
        z.object({
          menuItemId: z.string().uuid(),
          quantity: z.number().int().min(1),
        })
      )
      .optional()
      .default([]),
  });

  router.post('/cashflow', async (req: AuthRequest, res) => {
    const parsed = cashflowSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cashflow data', details: parsed.error.flatten() });
      return;
    }

    const branchId = req.user!.id;
    const businessDate = parsed.data.businessDate || new Date().toISOString().slice(0, 10);
    const {
      shiftNumber,
      cardAmount,
      cashBeforeShift,
      cashAfterShift,
      yandexGross,
      refundAmount,
      expensesAmount,
      expenseReason,
      saleItems,
    } = parsed.data;

    if (expensesAmount > 0 && (!expenseReason || !expenseReason.trim())) {
      res.status(400).json({ error: 'Expense reason is required when expenses > 0' });
      return;
    }

    const existing = await prisma.dailyCashflow.findUnique({
      where: {
        branchId_businessDate_shiftNumber: {
          branchId,
          businessDate,
          shiftNumber,
        },
      },
    });

    if (existing && !existing.reopenApproved) {
      res.status(409).json({
        error: `Shift ${shiftNumber} already closed for ${businessDate}. Manager approval is required to re-submit.`,
        code: 'ALREADY_CLOSED',
      });
      return;
    }

    const posData = await getPosSummary(branchId, businessDate, shiftNumber);

    // Cash sales (Наличный): authoritative from POS cash orders when POS orders exist
    const effectiveCash =
      posData.summary.orderCount > 0
        ? posData.summary.cashTotal
        : parsed.data.cashAmount !== undefined
          ? Number(parsed.data.cashAmount.toFixed(2))
          : Number((cashAfterShift - cashBeforeShift).toFixed(2));

    const effectiveSaleItems =
      posData.summary.orderCount > 0
        ? Object.entries(posData.summary.itemQuantities).map(([menuItemId, quantity]) => ({
            menuItemId,
            quantity,
          }))
        : saleItems;

    // Expected cash in register: morning + cash sales - expenses - refund
    const expectedCashInDrawer = Number(
      (cashBeforeShift + effectiveCash - expensesAmount - refundAmount).toFixed(2)
    );
    const cashDelta = Number((cashAfterShift - expectedCashInDrawer).toFixed(2));

    // Yandex 35% deduction -> 65% net
    const yandexNet = Number((yandexGross * 0.65).toFixed(2));

    // Compute menu sales total from branch_menu_items
    let salesTotal = 0;
    const resolvedSaleItems: Array<{
      menuItemId: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }> = [];

    if (effectiveSaleItems.length > 0) {
      const menuIds = effectiveSaleItems.map((s) => s.menuItemId);
      const dbMenuItems = await prisma.branchMenuItem.findMany({
        where: { id: { in: menuIds }, branchId },
      });
      const menuMap = new Map(dbMenuItems.map((m) => [m.id, m]));

      for (const s of effectiveSaleItems) {
        const item = menuMap.get(s.menuItemId);
        if (item) {
          const lineTotal = Number((item.price * s.quantity).toFixed(2));
          salesTotal += lineTotal;
          resolvedSaleItems.push({
            menuItemId: item.id,
            quantity: s.quantity,
            unitPrice: item.price,
            lineTotal,
          });
        }
      }
      salesTotal = Number(salesTotal.toFixed(2));
    }

    const grossTotal = Number((cardAmount + effectiveCash + yandexGross - refundAmount).toFixed(2));
    const totalRevenue = Number((cardAmount + effectiveCash + yandexNet - refundAmount).toFixed(2));
    const netAmount = Number((totalRevenue - expensesAmount).toFixed(2));

    const cashflow = existing
      ? await prisma.$transaction(async (tx) => {
          await tx.shiftSaleItem.deleteMany({ where: { cashflowId: existing.id } });
          return tx.dailyCashflow.update({
            where: { id: existing.id },
            data: {
              cardAmount,
              cashAmount: effectiveCash,
              cashBeforeShift,
              cashAfterShift,
              cashDelta,
              yandexGross,
              yandexNet,
              salesTotal,
              refundAmount,
              expensesAmount,
              expenseReason: expenseReason?.trim() || null,
              totalRevenue,
              netAmount,
              reopenApproved: false,
              saleItems: {
                create: resolvedSaleItems,
              },
            },
            include: {
              branch: { select: { id: true, name: true, username: true } },
              saleItems: { include: { menuItem: true } },
            },
          });
        })
      : await prisma.dailyCashflow.create({
          data: {
            branchId,
            businessDate,
            shiftNumber,
            cardAmount,
            cashAmount: effectiveCash,
            cashBeforeShift,
            cashAfterShift,
            cashDelta,
            yandexGross,
            yandexNet,
            salesTotal,
            refundAmount,
            expensesAmount,
            expenseReason: expenseReason?.trim() || null,
            totalRevenue,
            netAmount,
            saleItems: {
              create: resolvedSaleItems,
            },
          },
          include: {
            branch: { select: { id: true, name: true, username: true } },
            saleItems: { include: { menuItem: true } },
          },
        });

    await prisma.auditLog.create({
      data: {
        action: 'CASHFLOW_SUBMITTED',
        details: `Branch ${cashflow.branch.name} closed ${businessDate} (Shift ${shiftNumber}): Total=${totalRevenue}, Net=${netAmount}, Refund=${refundAmount}`,
      },
    });

    io.emit('cashflow:created', cashflow);

    const salesLines =
      cashflow.saleItems.length > 0
        ? `\n🍽️ <b>Продажи меню (${salesTotal.toFixed(2)}):</b>\n` +
          cashflow.saleItems
            .map((s) => `  • ${s.menuItem.nameRu}: ${s.quantity} × ${s.unitPrice} = ${s.lineTotal.toFixed(2)}`)
            .join('\n')
        : '';

    const tgText =
      `💰 <b>Закрытие кассы (Смена ${shiftNumber})</b>\n` +
      `🏪 <b>Филиал:</b> ${cashflow.branch.name} | 📅 ${businessDate}\n\n` +
      `• Расход: <b>-${expensesAmount.toFixed(2)}</b>${expenseReason ? ` (${expenseReason})` : ''}\n` +
      `• Возврат: <b>-${refundAmount.toFixed(2)}</b>\n` +
      `• Карта: <b>${cardAmount.toFixed(2)}</b>\n` +
      `• Наличный: <b>${effectiveCash.toFixed(2)}</b>\n` +
      `• Яндекс: <b>${yandexGross.toFixed(2)}</b> (65% = ${yandexNet.toFixed(2)})\n` +
      `• Все (брутто): <b>${grossTotal.toFixed(2)}</b>\n` +
      `• В кассе: <b>${cashAfterShift.toFixed(2)}</b> (Ожидалось: ${expectedCashInDrawer.toFixed(2)})\n` +
      `• Был в кассе утром: <b>${cashBeforeShift.toFixed(2)}</b>` +
      `${salesLines}\n\n` +
      `📊 <b>Итого (с вычетом 35% Яндекса):</b> ${totalRevenue.toFixed(2)}\n` +
      `✅ <b>Чистыми (- расходы):</b> <b>${netAmount.toFixed(2)}</b>`;

    sendTelegramMessage(tgText).catch(() => {});

    res.status(201).json({ cashflow });
  });

  // ==================== DAILY TASKS ====================
  router.get('/tasks/today', async (req: AuthRequest, res) => {
    const today = (req.query.date as string) || new Date().toISOString().slice(0, 10);
    const branchId = req.user!.id;

    const tasks = await prisma.dailyTask.findMany({
      where: {
        isActive: true,
        OR: [{ branchId: null }, { branchId }],
      },
      orderBy: { createdAt: 'asc' },
      include: {
        completions: {
          where: { branchId, businessDate: today },
        },
      },
    });

    const formatted = tasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      reminderIntervalMinutes: t.reminderIntervalMinutes,
      completedToday: t.completions.length > 0,
      completedAt: t.completions[0]?.completedAt || null,
    }));

    res.json({ businessDate: today, tasks: formatted });
  });

  router.post('/tasks/:id/complete', async (req: AuthRequest, res) => {
    const taskId = String(req.params.id);
    const branchId = req.user!.id;
    const today = new Date().toISOString().slice(0, 10);

    const task = await prisma.dailyTask.findUnique({ where: { id: taskId } });
    if (!task || !task.isActive || (task.branchId && task.branchId !== branchId)) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const completion = await prisma.dailyTaskCompletion.upsert({
      where: {
        taskId_branchId_businessDate: {
          taskId,
          branchId,
          businessDate: today,
        },
      },
      update: {},
      create: {
        taskId,
        branchId,
        businessDate: today,
      },
      include: {
        branch: { select: { id: true, name: true } },
        task: { select: { id: true, title: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'TASK_COMPLETED',
        details: `Branch ${completion.branch.name} completed task "${completion.task.title}" on ${today}`,
      },
    });

    io.emit('task:completed', completion);

    const tgText =
      `✅ <b>Задача выполнена</b>\n` +
      `🏪 <b>Филиал:</b> ${completion.branch.name}\n` +
      `📋 <b>Задача:</b> ${completion.task.title}\n` +
      `📅 ${today}`;
    sendTelegramMessage(tgText).catch(() => {});

    res.status(201).json({ completion });
  });

  return router;
}
