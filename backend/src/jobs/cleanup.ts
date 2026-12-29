import cron from 'node-cron';
import { prisma } from '../prisma';

export function getRetentionDays(): number {
  const parsed = Number(process.env.RETENTION_DAYS || '660');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 660;
}

export async function runAutoCleanup(): Promise<{
  cutoffDate: string;
  deletedOrders: number;
  deletedCashflows: number;
  deletedLogs: number;
}> {
  const retentionDays = getRetentionDays();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - retentionDays);

  const [ordersRes, cashflowsRes, posRes, taskCompRes, logsRes] = await prisma.$transaction([
    prisma.supplyOrder.deleteMany({
      where: { createdAt: { lt: cutoff } },
    }),
    prisma.dailyCashflow.deleteMany({
      where: { createdAt: { lt: cutoff } },
    }),
    prisma.customerOrder.deleteMany({
      where: { createdAt: { lt: cutoff } },
    }),
    prisma.dailyTaskCompletion.deleteMany({
      where: { completedAt: { lt: cutoff } },
    }),
    prisma.auditLog.deleteMany({
      where: { createdAt: { lt: cutoff } },
    }),
  ]);

  const nowIso = new Date().toISOString();
  const summary = {
    cutoffDate: cutoff.toISOString(),
    deletedOrders: ordersRes.count,
    deletedCashflows: cashflowsRes.count,
    deletedLogs: logsRes.count,
  };

  await prisma.systemSetting.upsert({
    where: { key: 'last_cleanup_at' },
    update: { value: nowIso },
    create: { key: 'last_cleanup_at', value: nowIso },
  });

  await prisma.systemSetting.upsert({
    where: { key: 'last_cleanup_summary' },
    update: { value: JSON.stringify(summary) },
    create: { key: 'last_cleanup_summary', value: JSON.stringify(summary) },
  });

  await prisma.auditLog.create({
    data: {
      action: 'AUTO_CLEANUP',
      details: `Deleted older than ${retentionDays} days: ${ordersRes.count} orders, ${cashflowsRes.count} cashflows, ${logsRes.count} logs`,
    },
  });

  console.log(`[Auto-Cleanup] Completed at ${nowIso}:`, summary);
  return summary;
}

export function startCleanupCron(): void {
  // Runs daily at midnight (00:00)
  cron.schedule('0 0 * * *', () => {
    runAutoCleanup().catch((err) => {
      console.error('[Auto-Cleanup] Cron job failed:', err);
    });
  });
  console.log(`[Auto-Cleanup] Scheduled daily at 00:00 (retention: ${getRetentionDays()} days)`);
}
