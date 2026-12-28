'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Banknote,
  CalendarCheck,
  CalendarClock,
  ListOrdered,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import { useAuth } from '@/components/providers/AuthProvider';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { useHealthCheck } from '@/hooks/useHealthCheck';
import { apiClient } from '@/lib/api-client';
import { formatTimeDhaka } from '@/lib/date';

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

const DONUT_COLORS = ['#245C48', '#4A7C66', '#86B09C', '#B8D0C3', '#747D76'];
const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatBdt(value: string | number | undefined): string {
  const num = Number(value ?? 0);
  return `BDT ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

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
  return {
    year: y,
    month: m,
    day: d,
    firstDay,
    daysInMonth,
    todayDayOfWeek,
    monthLabel,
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
        data: { items: DiagnosticOrderSummary[] };
      }>('/diagnostics/orders', { params: { limit: 50, ...branchParam } });
      return res.data.data.items;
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

  const activityChartData = useMemo(() => {
    const days: Array<{ key: string; label: string; appointments: number; diagnostics: number }> = [];
    const now = new Date();
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getTime() - offset * 86_400_000);
      const key = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
      const label = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'Asia/Dhaka',
      });
      days.push({ key, label, appointments: 0, diagnostics: 0 });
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
    return days;
  }, [appointments, diagnosticOrders]);

  const diagnosticDonutData = useMemo(() => {
    if (!diagnosticOrders || diagnosticOrders.length === 0) return [];
    const counts = new Map<string, number>();
    for (const order of diagnosticOrders) {
      counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([status, count]) => ({
      name: status.replaceAll('_', ' '),
      value: count,
    }));
  }, [diagnosticOrders]);

  const calendar = useMemo(() => getDhakaTodayParts(), []);
  const appointmentDaysInMonth = useMemo(() => {
    const days = new Set<number>();
    if (!appointments) return days;
    for (const apt of appointments) {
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

  const waitingCount = analytics?.summary.waitingPatients ?? 0;
  const pendingReportsCount = analytics?.summary.pendingReports ?? 0;
  const activeDoctorsCount =
    doctors?.filter((doc) => doc.isActive).length ?? 0;
  const onDutyTodayCount =
    doctors?.filter(
      (doc) =>
        doc.isActive &&
        doc.branchSchedules.some(
          (s) => s.dayOfWeek === calendar.todayDayOfWeek,
        ),
    ).length ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        description={`Clinical operations overview for ${user?.fullName ?? 'staff'}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-1 text-xs">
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
                  className={`h-3 w-3 ${healthChecking ? 'animate-spin' : ''}`}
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
        <div className="space-y-5 xl:col-span-8">
          {canViewAnalytics && (
            <section className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-ink-secondary">
                      Total Patients
                    </p>
                    {analyticsLoading ? (
                      <Skeleton className="mt-2 h-7 w-16" />
                    ) : (
                      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-ink">
                        {analytics?.summary.totalPatients ?? 0}
                      </p>
                    )}
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-white">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-lg bg-sage/65 px-2.5 py-1.5 text-[11px] font-medium text-forest">
                  <span>{pendingReportsCount} pending lab {pendingReportsCount === 1 ? 'report' : 'reports'}</span>
                  <Link href="/patients" className="hover:underline">
                    View
                  </Link>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-ink-secondary">
                      Appointments ({range === 'today' ? 'Today' : range})
                    </p>
                    {analyticsLoading ? (
                      <Skeleton className="mt-2 h-7 w-16" />
                    ) : (
                      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-ink">
                        {analytics?.summary.appointmentsInPeriod ?? 0}
                      </p>
                    )}
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-white">
                    <CalendarCheck className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-lg bg-sage/65 px-2.5 py-1.5 text-[11px] font-medium text-forest">
                  <span className="tabular-nums">
                    {analytics?.rates.completionRatePct ?? 0}% completed ·{' '}
                    {waitingCount} waiting
                  </span>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-ink-secondary">
                      Collected Revenue
                    </p>
                    {analyticsLoading ? (
                      <Skeleton className="mt-2 h-7 w-28" />
                    ) : (
                      <p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums text-ink">
                        {formatBdt(analytics?.summary.collectedPaymentsBdt)}
                      </p>
                    )}
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-white">
                    <Banknote className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-lg bg-sage/65 px-2.5 py-1.5 text-[11px] font-medium text-forest">
                  <span className="tabular-nums">
                    Due: {formatBdt(analytics?.summary.outstandingBalancesBdt)}
                  </span>
                  <Link href="/billing" className="hover:underline">
                    Ledger
                  </Link>
                </div>
              </div>
            </section>
          )}

          <div className="grid gap-4 lg:grid-cols-12">
            <section className="rounded-xl border border-border-subtle bg-surface p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">
                    Clinical Activity (Last 7 Days)
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Daily appointments and diagnostic orders (Asia/Dhaka)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-ink-secondary">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-forest" />
                    Appointments
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#86B09C]" />
                    Diagnostics
                  </span>
                </div>
              </div>
              <div className="mt-4 h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activityChartData} barGap={4}>
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#747D76' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip />
                    <Bar
                      dataKey="appointments"
                      name="Appointments"
                      fill="#245C48"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                    <Bar
                      dataKey="diagnostics"
                      name="Diagnostic Orders"
                      fill="#86B09C"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-border-subtle bg-surface p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-ink">
                  Diagnostic Pipeline
                </h2>
                <Link
                  href="/diagnostics"
                  className="text-xs font-medium text-forest hover:underline"
                >
                  Open lab
                </Link>
              </div>
              {diagnosticDonutData.length === 0 ? (
                <div className="mt-4 flex h-40 items-center justify-center rounded-lg bg-canvas text-xs text-ink-secondary">
                  No diagnostic orders yet.
                </div>
              ) : (
                <div className="mt-3 flex flex-col items-center gap-3">
                  <div className="relative h-32 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={diagnosticDonutData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={38}
                          outerRadius={56}
                          paddingAngle={2}
                        >
                          {diagnosticDonutData.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[10px] text-ink-secondary">
                        Orders
                      </span>
                      <span className="text-base font-semibold tabular-nums text-ink">
                        {diagnosticOrders?.length ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="grid w-full grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                    {diagnosticDonutData.map((item, idx) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between gap-1.5 truncate"
                      >
                        <span className="flex items-center gap-1.5 truncate text-ink-secondary">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor:
                                DONUT_COLORS[idx % DONUT_COLORS.length],
                            }}
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="font-medium tabular-nums text-ink">
                          {item.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-ink">
                Patient Appointments
              </h2>
              <Link
                href="/appointments"
                className="text-xs font-medium text-forest hover:underline"
              >
                Open schedule
              </Link>
            </div>
            {appointmentsLoading ? (
              <TableSkeleton rows={4} />
            ) : !appointments || appointments.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No appointments scheduled"
                description="Booked appointments for the selected branch will appear here."
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/appointments">Book Appointment</Link>
                  </Button>
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>ID</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Time (Dhaka)</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(appointments ?? []).slice(0, 8).map((apt) => (
                    <TableRow key={apt.id}>
                      <TableCell className="font-mono text-xs text-ink-secondary">
                        {apt.appointmentNo}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/patients/${apt.patient.id}`}
                          className="font-medium text-ink hover:text-forest hover:underline"
                        >
                          {apt.patient.fullName}
                        </Link>
                      </TableCell>
                      <TableCell className="text-ink-secondary">
                        {apt.doctor.user.fullName}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-ink-secondary">
                        {formatTimeDhaka(apt.startsAt)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          dot
                          variant={
                            apt.status === 'COMPLETED' ||
                            apt.status === 'CONFIRMED'
                              ? 'sage'
                              : apt.status === 'CANCELLED' ||
                                  apt.status === 'NO_SHOW'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          {apt.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>
        </div>

        <aside className="space-y-5 xl:col-span-4">
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-ink">
                {calendar.monthLabel}
              </h2>
              <span className="font-mono text-[11px] text-ink-secondary">
                Asia/Dhaka
              </span>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px]">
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
                    className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full tabular-nums ${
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

          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-ink">
                Live Queue ({queueData?.waitingCount ?? 0})
              </h2>
              <Link
                href="/queue"
                className="text-xs font-medium text-forest hover:underline"
              >
                Open console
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
                    className="flex items-center justify-between rounded-lg bg-sage/55 px-3 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-forest">
                        {q.tokenCode}
                      </span>
                      <p className="mt-0.5 font-medium text-ink">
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
                      {q.status}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-ink">
                Doctors&apos; Schedule
              </h2>
              <Link
                href="/doctors"
                className="text-xs font-medium text-forest hover:underline"
              >
                Directory
              </Link>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-canvas p-3 text-center">
              <div>
                <dt className="text-[11px] text-ink-secondary">All</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-ink">
                  {doctors?.length ?? 0}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-ink-secondary">Active</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-forest">
                  {activeDoctorsCount}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-ink-secondary">On Today</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-ink">
                  {onDutyTodayCount}
                </dd>
              </div>
            </dl>
            <ul className="mt-3 divide-y divide-border-subtle">
              {(doctors ?? []).slice(0, 5).map((doc) => {
                const todayShift = doc.branchSchedules.find(
                  (s) => s.dayOfWeek === calendar.todayDayOfWeek,
                );
                const initials = doc.user.fullName
                  .replace(/^Dr\.\s*/i, '')
                  .split(' ')
                  .map((p) => p[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join('')
                  .toUpperCase();

                return (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage font-mono text-[11px] font-semibold text-forest">
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">
                          {doc.user.fullName}
                        </p>
                        <p className="truncate text-[11px] text-ink-secondary">
                          {doc.specialization}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <Badge variant={todayShift ? 'sage' : 'neutral'}>
                        {todayShift ? 'Available' : 'Off Duty'}
                      </Badge>
                      {todayShift && (
                        <p className="mt-0.5 font-mono text-[10px] text-ink-secondary">
                          {todayShift.startTime}–{todayShift.endTime}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
