import { prisma } from '../../config/database.js';
import type { AuthUser } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import { fromPaisa, toPaisa } from '../../utils/money.js';
import {
  getBusinessDayUtcBounds,
  getTodayBusinessDateString,
} from '../../utils/timezone.js';
import type { AnalyticsQuery } from './analytics.schema.js';

function resolveDateRangeUtc(query: AnalyticsQuery): {
  startUtc: Date;
  endUtc: Date;
  fromDate: string;
  toDate: string;
} {
  const todayStr = getTodayBusinessDateString();

  if (query.range === 'custom' && query.from && query.to) {
    const start = getBusinessDayUtcBounds(query.from).startUtc;
    const end = getBusinessDayUtcBounds(query.to).endUtc;
    return { startUtc: start, endUtc: end, fromDate: query.from, toDate: query.to };
  }

  const days =
    query.range === '30d' ? 29 : query.range === '7d' ? 6 : 0;
  const todayBounds = getBusinessDayUtcBounds(todayStr);
  const startUtc = new Date(
    todayBounds.startUtc.getTime() - days * 24 * 60 * 60 * 1000,
  );
  const fromDate = new Date(startUtc.getTime() + 6 * 3600_000)
    .toISOString()
    .slice(0, 10);

  return {
    startUtc,
    endUtc: todayBounds.endUtc,
    fromDate,
    toDate: todayStr,
  };
}

export async function getAnalyticsOverviewService(
  actor: AuthUser,
  query: AnalyticsQuery,
) {
  let branchIds: string[] | undefined;
  if (actor.role === 'SUPER_ADMIN') {
    branchIds = query.branchId ? [query.branchId] : undefined;
  } else {
    if (query.branchId) {
      if (
        !actor.allowedBranchIds.includes(query.branchId) &&
        actor.branchId !== query.branchId
      ) {
        throw new AppError(
          'Access restricted to your assigned branch',
          403,
          'BRANCH_ACCESS_DENIED',
        );
      }
      branchIds = [query.branchId];
    } else {
      branchIds =
        actor.allowedBranchIds.length > 0
          ? actor.allowedBranchIds
          : actor.branchId
            ? [actor.branchId]
            : [];
    }
  }

  const { startUtc, endUtc, fromDate, toDate } = resolveDateRangeUtc(query);
  const branchFilter = branchIds ? { branchId: { in: branchIds } } : {};
  const patientFilter = branchIds
    ? { registeredBranchId: { in: branchIds } }
    : {};

  const [
    totalPatients,
    appointmentGroups,
    waitingPatients,
    diagnosticOrders,
    pendingReports,
    paymentSum,
    invoiceAggregates,
    branches,
  ] = await prisma.$transaction([
    prisma.patient.count({ where: patientFilter }),
    prisma.appointment.groupBy({
      by: ['status'],
      where: {
        ...branchFilter,
        startsAt: { gte: startUtc, lt: endUtc },
      },
      orderBy: { status: 'asc' },
      _count: { _all: true },
    }),
    prisma.queueEntry.count({
      where: {
        ...branchFilter,
        status: 'WAITING',
      },
    }),
    prisma.diagnosticOrder.count({
      where: {
        ...branchFilter,
        createdAt: { gte: startUtc, lt: endUtc },
      },
    }),
    prisma.diagnosticOrderItem.count({
      where: {
        order: branchFilter,
        releasedAt: null,
        sampleStatus: { not: 'REJECTED' },
      },
    }),
    prisma.payment.aggregate({
      where: {
        ...branchFilter,
        status: 'COMPLETED',
        paidAt: { gte: startUtc, lt: endUtc },
      },
      _sum: { amount: true },
    }),
    prisma.invoice.aggregate({
      where: {
        ...branchFilter,
        status: { in: ['ISSUED', 'PARTIALLY_PAID'] },
      },
      _sum: { totalAmount: true, paidAmount: true },
    }),
    prisma.branch.findMany({
      where: {
        isActive: true,
        ...(branchIds ? { id: { in: branchIds } } : {}),
      },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  const statusCounts: Record<string, number> = {};
  let totalAppointments = 0;
  for (const row of appointmentGroups) {
    const c =
      typeof row._count === 'object' && row._count !== null
        ? (row._count._all ?? 0)
        : 0;
    statusCounts[row.status] = c;
    totalAppointments += c;
  }

  const completedConsultations = statusCounts.COMPLETED ?? 0;
  const cancelledCount = statusCounts.CANCELLED ?? 0;
  const noShowCount = statusCounts.NO_SHOW ?? 0;

  const pct = (part: number) =>
    totalAppointments > 0
      ? Number(((part / totalAppointments) * 100).toFixed(1))
      : 0;

  const collectedBdt = paymentSum._sum.amount?.toString() ?? '0.00';
  const totalInvPaisa = toPaisa(
    invoiceAggregates._sum.totalAmount?.toString() ?? '0.00',
  );
  const paidInvPaisa = toPaisa(
    invoiceAggregates._sum.paidAmount?.toString() ?? '0.00',
  );
  const outstandingBdt = fromPaisa(Math.max(0, totalInvPaisa - paidInvPaisa));

  return {
    period: { range: query.range, fromDate, toDate, timezone: 'Asia/Dhaka' },
    summary: {
      totalPatients,
      appointmentsInPeriod: totalAppointments,
      completedConsultations,
      waitingPatients,
      diagnosticOrders,
      pendingReports,
      collectedPaymentsBdt: collectedBdt,
      outstandingBalancesBdt: outstandingBdt,
    },
    rates: {
      completionRatePct: pct(completedConsultations),
      cancellationRatePct: pct(cancelledCount),
      noShowRatePct: pct(noShowCount),
    },
    appointmentBreakdown: statusCounts,
    branches,
  };
}
