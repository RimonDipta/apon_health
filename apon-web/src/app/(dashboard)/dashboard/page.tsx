'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { CalendarClock, ListOrdered, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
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

function formatBdt(value: string | number | undefined): string {
  const num = Number(value ?? 0);
  return `BDT ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function DashboardOverviewPage() {
  const { user } = useAuth();
  const { selectedBranchId } = useBranchFilter();
  const [range, setRange] = useState<'today' | '7d' | '30d'>('today');
  const { data: health, isFetching: healthChecking, refetch: refetchHealth } =
    useHealthCheck();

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
      }>('/appointments', { params: { limit: 8, ...branchParam } });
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

  const breakdownChartData = analytics
    ? Object.entries(analytics.appointmentBreakdown).map(([status, count]) => ({
        status: status.replace('_', ' '),
        count,
      }))
    : [];

  const waitingCount = analytics?.summary.waitingPatients ?? 0;
  const pendingReportsCount = analytics?.summary.pendingReports ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Overview"
        description="Real-time clinical throughput, patient queue, and branch collections."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-md border border-border-subtle bg-surface px-2.5 py-1 text-xs">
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

      {canViewAnalytics && (
        <section className="grid divide-y divide-border-subtle overflow-hidden rounded-md border border-border-subtle bg-surface lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="flex flex-col justify-between p-5 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-ink-secondary">
                  Collected Revenue ({range === 'today' ? 'Today' : range})
                </p>
                {analyticsLoading ? (
                  <Skeleton className="mt-2 h-8 w-40" />
                ) : (
                  <p className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-ink">
                    {formatBdt(analytics?.summary.collectedPaymentsBdt)}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-6 text-xs">
                <div>
                  <p className="text-ink-secondary">Appointments</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums text-ink">
                    {analytics?.summary.appointmentsInPeriod ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-ink-secondary">Completion</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums text-forest">
                    {analytics?.rates.completionRatePct ?? 0}%
                  </p>
                </div>
                <div>
                  <p className="text-ink-secondary">Patients</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums text-ink">
                    {analytics?.summary.totalPatients ?? 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5">
              {breakdownChartData.length === 0 ? (
                <p className="rounded-sm bg-canvas px-3 py-2.5 text-xs text-ink-secondary">
                  No appointment activity recorded in the selected period.
                </p>
              ) : breakdownChartData.length === 1 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink-secondary">
                      Appointment Status Breakdown
                    </span>
                    <span className="tabular-nums text-ink">
                      {breakdownChartData[0]?.count} {breakdownChartData[0]?.status}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full w-full rounded-full bg-forest" />
                  </div>
                </div>
              ) : (
                <div className="h-28 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={breakdownChartData}>
                      <XAxis
                        dataKey="status"
                        tick={{ fontSize: 10, fill: '#747D76' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="count"
                        fill="#245C48"
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid divide-y divide-border-subtle lg:col-span-4">
            <div className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-ink-secondary">
                  Outstanding Balances
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-ink">
                  {formatBdt(analytics?.summary.outstandingBalancesBdt)}
                </p>
              </div>
              <Link
                href="/billing"
                className="text-xs font-medium text-forest hover:underline"
              >
                View ledger
              </Link>
            </div>
            <div className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-ink-secondary">
                  Waiting Queue & Lab
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-ink">
                  {waitingCount} waiting · {pendingReportsCount}{' '}
                  {pendingReportsCount === 1 ? 'report' : 'reports'}
                </p>
              </div>
              <Link
                href="/queue"
                className="text-xs font-medium text-forest hover:underline"
              >
                Open console
              </Link>
            </div>
          </div>
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="rounded-md border border-border-subtle bg-surface lg:col-span-8">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <h2 className="text-[15px] font-semibold text-ink">
              Appointment Schedule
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
                {appointments.map((apt) => (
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
                          apt.status === 'COMPLETED' || apt.status === 'CONFIRMED'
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

        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-md border border-border-subtle bg-surface">
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
              <h2 className="text-[15px] font-semibold text-ink">
                Live Queue ({queueData?.waitingCount ?? 0} waiting)
              </h2>
              <Link
                href="/queue"
                className="text-xs font-medium text-forest hover:underline"
              >
                Open console
              </Link>
            </div>
            {queueLoading ? (
              <TableSkeleton rows={3} />
            ) : !queueData || queueData.items.length === 0 ? (
              <EmptyState
                icon={ListOrdered}
                title="Queue is clear"
                description="Checked-in tokens for today will stream here."
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {queueData.items.slice(0, 5).map((q) => (
                  <li
                    key={q.id}
                    className="flex items-center justify-between px-4 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-ink">
                        {q.tokenCode}
                      </span>
                      <p className="text-ink-secondary">{q.patient.fullName}</p>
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
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-md border border-border-subtle bg-surface">
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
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
            <dl className="grid grid-cols-2 gap-3 p-4 text-xs">
              <div>
                <dt className="text-ink-secondary">Orders (Period)</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-ink">
                  {analytics?.summary.diagnosticOrders ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-ink-secondary">Pending Reports</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-ink">
                  {analytics?.summary.pendingReports ?? '—'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
