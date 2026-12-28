'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Banknote,
  CalendarCheck,
  ChevronRight,
  Clock,
  FlaskConical,
  ListOrdered,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/components/providers/AuthProvider';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import { InitialsAvatar } from '@/components/ui/avatar-initials';
import { Badge } from '@/components/ui/badge';
import { ChartTooltip } from '@/components/ui/chart-tooltip';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { useHealthCheck } from '@/hooks/useHealthCheck';
import { apiClient } from '@/lib/api-client';
import { formatTimeDhaka } from '@/lib/date';
import { formatBdt, formatStatusLabel } from '@/lib/format';

interface AnalyticsOverview {
  period: { range: string; fromDate: string; toDate: string; timezone: string };
  summary: {
    totalPatients: number;
    appointmentsInPeriod: number;
    completedConsultations: number;
    waitingPatients: number;
    diagnosticOrders: number;
    pendingReports: number;
    collectedPaymentsBdt: string;
    outstandingBalancesBdt: string;
  };
  rates: {
    completionRatePct: number;
    cancellationRatePct: number;
    noShowRatePct: number;
  };
  appointmentBreakdown: Record<string, number>;
}

interface AppointmentSummary {
  id: string;
  appointmentNo: string;
  startsAt: string;
  status: string;
  reason?: string | null;
  patient: { id: string; mrn: string; fullName: string };
  doctor: { user: { fullName: string } };
  branch: { code: string };
}

interface QueueSummary {
  id: string;
  tokenCode: string;
  departmentCode: string;
  status: string;
  patient: { fullName: string };
}

interface DiagnosticOrderSummary {
  id: string;
  orderNo: string;
  status: string;
  createdAt: string;
}

interface DoctorSummary {
  id: string;
  specialization: string;
  isActive: boolean;
  user: { fullName: string };
  branchSchedules: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    branch: { code: string };
  }>;
}

interface InvoiceSummary {
  id: string;
  totalAmount: string;
  paidAmount: string;
  createdAt: string;
}

const DONUT_COLORS = ['#1E4D40', '#58A893', '#8EDCC8', '#B8E8DC', '#74857F'];
const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getDhakaTodayParts() {
  const now = new Date();
  const dhakaStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const [y, m, d] = dhakaStr.split('-').map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const todayDayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(
    'en-US',
    { month: 'long', year: 'numeric', timeZone: 'UTC' },
  );
  const todayLongLabel = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(
    'en-US',
    { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' },
  );
  return {
    dhakaStr,
    year: y,
    month: m,
    day: d,
    firstDay,
    daysInMonth,
    todayDayOfWeek,
    monthLabel,
    todayLongLabel,
  };
}

export default function DashboardOverviewPage() {
  const { user } = useAuth();
  const { selectedBranchId } = useBranchFilter();
  const [range, setRange] = useState<'today' | '7d' | '30d'>('7d');
  const {
    data: health,
    isFetching: healthChecking,
    refetch: refetchHealth,
  } = useHealthCheck();

  const canViewAnalytics =
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'BRANCH_ADMIN' ||
    user?.role === 'DOCTOR';

  const branchParam = selectedBranchId ? { branchId: selectedBranchId } : {};

  const { data: analytics, isLoading: analyticsLoading } = useQuery({
    queryKey: ['analytics-overview', range, selectedBranchId],
    enabled: canViewAnalytics,
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: AnalyticsOverview;
      }>('/analytics/overview', { params: { range, ...branchParam } });
      return res.data.data;
    },
  });

  const { data: appointments, isLoading: appointmentsLoading } = useQuery({
    queryKey: ['dashboard-appointments', selectedBranchId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: AppointmentSummary[] };
      }>('/appointments', { params: { limit: 50, ...branchParam } });
      return res.data.data.items;
    },
  });

  const { data: queueData, isLoading: queueLoading } = useQuery({
    queryKey: ['dashboard-queue', selectedBranchId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: QueueSummary[]; waitingCount: number };
      }>('/queue', { params: branchParam });
      return res.data.data;
    },
  });

  const { data: diagnosticOrders } = useQuery({
    queryKey: ['dashboard-diagnostics', selectedBranchId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { orders: DiagnosticOrderSummary[] };
      }>('/diagnostics/orders', { params: { limit: 50, ...branchParam } });
      return res.data.data.orders;
    },
  });

  const { data: doctors } = useQuery({
    queryKey: ['dashboard-doctors', selectedBranchId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { doctors: DoctorSummary[] };
      }>('/doctors', { params: branchParam });
      return res.data.data.doctors;
    },
  });

  const { data: invoices } = useQuery({
    queryKey: ['dashboard-invoices', selectedBranchId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { invoices: InvoiceSummary[] };
      }>('/billing/invoices', { params: { limit: 30, ...branchParam } });
      return res.data.data.invoices;
    },
  });

  const calendar = useMemo(() => getDhakaTodayParts(), []);

  const activityChartData = useMemo(() => {
    const days: Array<{
      key: string;
      label: string;
      appointments: number;
      diagnostics: number;
      collected: number;
    }> = [];
    const now = new Date();
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getTime() - offset * 86_400_000);
      const key = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
      const label = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'Asia/Dhaka',
      });
      days.push({ key, label, appointments: 0, diagnostics: 0, collected: 0 });
    }
    const byKey = new Map(days.map((item) => [item.key, item]));
    for (const apt of appointments ?? []) {
      const key = new Date(apt.startsAt).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Dhaka',
      });
      const entry = byKey.get(key);
      if (entry) entry.appointments += 1;
    }
    for (const order of diagnosticOrders ?? []) {
      const key = new Date(order.createdAt).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Dhaka',
      });
      const entry = byKey.get(key);
      if (entry) entry.diagnostics += 1;
    }
    for (const inv of invoices ?? []) {
      const key = new Date(inv.createdAt).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Dhaka',
      });
      const entry = byKey.get(key);
      if (entry) entry.collected += Number(inv.paidAmount ?? 0);
    }
    return days;
  }, [appointments, diagnosticOrders, invoices]);

  const diagnosticDonutData = useMemo(() => {
    if (!diagnosticOrders || diagnosticOrders.length === 0) return [];
    const counts = new Map<string, number>();
    for (const order of diagnosticOrders) {
      counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([status, count]) => ({
      name: formatStatusLabel(status),
      value: count,
    }));
  }, [diagnosticOrders]);

  const appointmentDaysInMonth = useMemo(() => {
    const days = new Set<number>();
    for (const apt of appointments ?? []) {
      const dateStr = new Date(apt.startsAt).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Dhaka',
      });
      const [y, m, d] = dateStr.split('-').map(Number);
      if (y === calendar.year && m === calendar.month) {
        days.add(d);
      }
    }
    return days;
  }, [appointments, calendar.month, calendar.year]);

  const todayAppointments = useMemo(() => {
    return (appointments ?? [])
      .filter(
        (apt) =>
          new Date(apt.startsAt).toLocaleDateString('en-CA', {
            timeZone: 'Asia/Dhaka',
          }) === calendar.dhakaStr,
      )
      .slice(0, 5);
  }, [appointments, calendar.dhakaStr]);

  const waitingCount = analytics?.summary.waitingPatients ?? 0;
  const pendingReportsCount = analytics?.summary.pendingReports ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Clinical operations overview for ${user?.fullName ?? 'staff'}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-1.5 text-xs">
              <Badge
                dot
                variant={
                  health?.status === 'ok'
                    ? 'sage'
                    : health
                      ? 'warning'
                      : 'neutral'
                }
              >
                {health?.status === 'ok'
                  ? `API & DB (${health.checks.database.latencyMs ?? 0}ms)`
                  : 'Checking API'}
              </Badge>
              <button
                type="button"
                onClick={() => void refetchHealth()}
                className="text-ink-secondary hover:text-ink"
                aria-label="Refresh system health"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${healthChecking ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
            {canViewAnalytics && (
              <Tabs
                value={range}
                onChange={setRange}
                options={[
                  { value: 'today', label: 'Today' },
                  { value: '7d', label: '7D' },
                  { value: '30d', label: '30D' },
                ]}
              />
            )}
          </div>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-9">
          {canViewAnalytics && (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-border-subtle bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-forest">
                    <Users className="h-4 w-4" />
                  </span>
                  <span className="rounded-full bg-sage px-2.5 py-0.5 text-xs font-medium text-forest">
                    Active
                  </span>
                </div>
                <p className="mt-3 text-sm font-medium text-ink-secondary">
                  Total Patients
                </p>
                {analyticsLoading ? (
                  <Skeleton className="mt-1.5 h-8 w-16" />
                ) : (
                  <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-ink">
                    {analytics?.summary.totalPatients ?? 0}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-border-subtle bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-forest">
                    <CalendarCheck className="h-4 w-4" />
                  </span>
                  <span className="rounded-full bg-sage px-2.5 py-0.5 text-xs font-medium tabular-nums text-forest">
                    {analytics?.rates.completionRatePct ?? 0}% done
                  </span>
                </div>
                <p className="mt-3 text-sm font-medium text-ink-secondary">
                  Appointments ({range === 'today' ? 'Today' : range})
                </p>
                {analyticsLoading ? (
                  <Skeleton className="mt-1.5 h-8 w-16" />
                ) : (
                  <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-ink">
                    {analytics?.summary.appointmentsInPeriod ?? 0}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-border-subtle bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-forest">
                    <Banknote className="h-4 w-4" />
                  </span>
                  <Link
                    href="/billing"
                    className="rounded-full bg-sage px-2.5 py-0.5 text-xs font-medium text-forest hover:underline"
                  >
                    Ledger
                  </Link>
                </div>
                <p className="mt-3 text-sm font-medium text-ink-secondary">
                  Collected Revenue
                </p>
                {analyticsLoading ? (
                  <Skeleton className="mt-1.5 h-8 w-28" />
                ) : (
                  <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-ink">
                    {formatBdt(analytics?.summary.collectedPaymentsBdt)}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-border-subtle bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-forest">
                    <FlaskConical className="h-4 w-4" />
                  </span>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium tabular-nums text-ink-secondary">
                    {waitingCount} waiting
                  </span>
                </div>
                <p className="mt-3 text-sm font-medium text-ink-secondary">
                  Pending Reports
                </p>
                {analyticsLoading ? (
                  <Skeleton className="mt-1.5 h-8 w-16" />
                ) : (
                  <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-ink">
                    {pendingReportsCount}
                  </p>
                )}
              </div>
            </section>
          )}

          <div className="grid gap-5 lg:grid-cols-12">
            <section className="rounded-2xl border border-border-subtle bg-surface p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Clinical Activity
                  </h2>
                  <p className="text-sm text-ink-secondary">
                    Appointments and diagnostic orders (Last 7 Days)
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-ink-secondary">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-forest" />
                    Appointments
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#7AD8C6]" />
                    Diagnostics
                  </span>
                </div>
              </div>
              <div className="mt-4 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activityChartData} barGap={6}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#E8EEEC"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#63736E' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: '#63736E' }}
                      axisLine={false}
                      tickLine={false}
                      width={28}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar
                      dataKey="appointments"
                      name="Appointments"
                      fill="#1E4D40"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="diagnostics"
                      name="Diagnostic Orders"
                      fill="#7AD8C6"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-2xl border border-border-subtle bg-surface p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Revenue Trend
                  </h2>
                  <p className="text-sm text-ink-secondary">
                    Daily BDT collections (7D)
                  </p>
                </div>
                <Link
                  href="/billing"
                  className="text-sm font-medium text-forest hover:underline"
                >
                  Details
                </Link>
              </div>
              <div className="mt-4 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activityChartData}>
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#7AD8C6" stopOpacity={0.5} />
                        <stop offset="95%" stopColor="#7AD8C6" stopOpacity={0.04} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#E8EEEC"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#63736E' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip currency />} />
                    <Area
                      type="monotone"
                      dataKey="collected"
                      name="Collected (BDT)"
                      stroke="#1E4D40"
                      strokeWidth={2.2}
                      fill="url(#revFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <div className="grid items-stretch gap-5 lg:grid-cols-12">
            <section className="flex h-full flex-col rounded-2xl border border-border-subtle bg-surface p-5 lg:col-span-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-ink">
                  Diagnostic Pipeline
                </h2>
                <Link
                  href="/diagnostics"
                  className="text-sm font-medium text-forest hover:underline"
                >
                  Open lab
                </Link>
              </div>
              {diagnosticDonutData.length === 0 ? (
                <div className="mt-4 flex h-44 items-center justify-center rounded-xl bg-canvas text-sm text-ink-secondary">
                  No diagnostic orders yet.
                </div>
              ) : (
                <div className="mt-3 flex flex-col items-center gap-3">
                  <div className="relative h-36 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={diagnosticDonutData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={42}
                          outerRadius={60}
                          paddingAngle={2}
                        >
                          {diagnosticDonutData.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xs text-ink-secondary">Orders</span>
                      <span className="text-lg font-semibold tabular-nums text-ink">
                        {diagnosticOrders?.length ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="w-full space-y-1.5 text-xs">
                    {diagnosticDonutData.map((item, idx) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="flex items-center gap-2 text-ink-secondary">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor:
                                DONUT_COLORS[idx % DONUT_COLORS.length],
                            }}
                          />
                          <span>{item.name}</span>
                        </span>
                        <span className="font-semibold tabular-nums text-ink">
                          {item.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="flex h-full flex-col rounded-2xl border border-border-subtle bg-surface p-5 lg:col-span-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-ink">
                  Doctors&apos; Schedule
                </h2>
                <Link
                  href="/doctors"
                  className="text-sm font-medium text-forest hover:underline"
                >
                  Directory
                </Link>
              </div>
              <ul className="mt-3 divide-y divide-border-subtle">
                {(doctors ?? []).slice(0, 5).map((doc) => {
                  const todayShift = doc.branchSchedules.find(
                    (s) => s.dayOfWeek === calendar.todayDayOfWeek,
                  );

                  return (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 py-3 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <InitialsAvatar name={doc.user.fullName} className="h-9 w-9" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">
                            {doc.user.fullName}
                          </p>
                          <p className="truncate text-xs text-ink-secondary">
                            {doc.specialization}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <Badge variant={todayShift ? 'sage' : 'neutral'}>
                          {todayShift ? 'Available' : 'Off Duty'}
                        </Badge>
                        {todayShift && (
                          <p className="mt-0.5 font-mono text-xs text-ink-secondary">
                            {todayShift.startTime}–{todayShift.endTime}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="flex h-full flex-col rounded-2xl border border-border-subtle bg-surface p-5 lg:col-span-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-ink">
                  Recent Appointments
                </h2>
                <Link
                  href="/appointments"
                  className="text-sm font-medium text-forest hover:underline"
                >
                  View all
                </Link>
              </div>
              {appointmentsLoading ? (
                <TableSkeleton rows={4} />
              ) : !appointments || appointments.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck}
                  title="No appointments yet"
                  description="Upcoming bookings will appear here."
                />
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {appointments.slice(0, 5).map((apt) => (
                    <li key={apt.id}>
                      <Link
                        href={`/patients/${apt.patient.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-canvas/60 px-3 py-2.5 transition-colors hover:bg-sage/40"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <InitialsAvatar name={apt.patient.fullName} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">
                              {apt.patient.fullName}
                            </p>
                            <p className="truncate text-xs text-ink-secondary">
                              {apt.doctor.user.fullName} ·{' '}
                              {formatTimeDhaka(apt.startsAt)}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-ink-secondary" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>

        <aside className="space-y-5 xl:col-span-3">
          <section className="rounded-2xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">
                {calendar.monthLabel}
              </h2>
              <span className="font-mono text-xs text-ink-secondary">
                Dhaka
              </span>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
              {WEEKDAY_HEADERS.map((wd) => (
                <span key={wd} className="py-1 font-medium text-ink-secondary">
                  {wd}
                </span>
              ))}
              {Array.from({ length: calendar.firstDay }).map((_, idx) => (
                <span key={`empty-${idx}`} />
              ))}
              {Array.from({ length: calendar.daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const isToday = dayNum === calendar.day;
                const hasApt = appointmentDaysInMonth.has(dayNum);
                return (
                  <span
                    key={dayNum}
                    className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full tabular-nums ${
                      isToday
                        ? 'bg-forest font-semibold text-white'
                        : hasApt
                          ? 'bg-sage font-medium text-forest'
                          : 'text-ink'
                    }`}
                  >
                    {dayNum}
                  </span>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">
                {calendar.todayLongLabel}
              </h2>
              <Link
                href="/appointments"
                className="text-xs font-medium text-forest hover:underline"
              >
                Schedule
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {['09:00', '10:00', '11:00', '14:00', '15:00', '16:00'].map(
                (hourPrefix) => {
                  const hourNum = hourPrefix.slice(0, 2);
                  const slotApts = todayAppointments.filter((apt) =>
                    formatTimeDhaka(apt.startsAt).startsWith(hourNum),
                  );
                  return (
                    <div key={hourPrefix} className="flex items-start gap-2.5">
                      <span className="w-11 shrink-0 pt-2 font-mono text-xs text-ink-secondary">
                        {hourPrefix}
                      </span>
                      {slotApts.length === 0 ? (
                        <div className="flex-1 rounded-xl border border-dashed border-border-subtle px-3 py-2 text-xs text-ink-secondary/70">
                          Open slot
                        </div>
                      ) : (
                        <div className="flex-1 space-y-1.5">
                          {slotApts.map((apt) => (
                            <div
                              key={apt.id}
                              className="rounded-xl bg-sage/75 px-3 py-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-xs font-semibold text-ink">
                                  {apt.patient.fullName}
                                </p>
                                <span className="flex items-center gap-1 font-mono text-xs text-forest">
                                  <Clock className="h-3 w-3" />
                                  {formatTimeDhaka(apt.startsAt)}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-ink-secondary">
                                {apt.doctor.user.fullName}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                },
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">
                Live Queue ({queueData?.waitingCount ?? 0})
              </h2>
              <Link
                href="/queue"
                className="text-sm font-medium text-forest hover:underline"
              >
                Console
              </Link>
            </div>
            <div className="mt-3 space-y-2.5">
              {queueLoading ? (
                <TableSkeleton rows={2} />
              ) : !queueData || queueData.items.length === 0 ? (
                <EmptyState
                  icon={ListOrdered}
                  title="Queue is clear"
                  description="Checked-in tokens for today will stream here."
                />
              ) : (
                queueData.items.slice(0, 4).map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between rounded-xl border border-border-subtle bg-canvas/70 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-mono text-xs font-semibold text-forest">
                        {q.tokenCode}
                      </span>
                      <p className="font-medium text-ink">
                        {q.patient.fullName}
                      </p>
                    </div>
                    <Badge
                      dot
                      variant={
                        q.status === 'IN_PROGRESS' || q.status === 'CALLED'
                          ? 'sage'
                          : q.status === 'WAITING'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {formatStatusLabel(q.status)}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
