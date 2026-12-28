'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  FlaskConical,
  ListOrdered,
  RefreshCw,
} from 'lucide-react';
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Overview"
        description="Live clinical throughput, queue activity, and branch financial summary."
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
        <section
          aria-label="Key operational metrics"
          className="grid grid-cols-2 divide-y divide-border-subtle rounded-md border border-border-subtle bg-surface sm:grid-cols-5 sm:divide-x sm:divide-y-0"
        >
          {analyticsLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="p-4">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="mt-2 h-6 w-14" />
              </div>
            ))
          ) : (
            <>
              <div className="p-4">
                <p className="text-[11px] font-medium text-ink-secondary">
                  Appointments
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-ink">
                  {analytics?.summary.appointmentsInPeriod ?? 0}
                </p>
              </div>
              <div className="p-4">
                <p className="text-[11px] font-medium text-ink-secondary">
                  Waiting Patients
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-ink">
                  {analytics?.summary.waitingPatients ?? 0}
                </p>
              </div>
              <div className="p-4">
                <p className="text-[11px] font-medium text-ink-secondary">
                  Completed Visits
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-ink">
                  {analytics?.summary.completedConsultations ?? 0}
                </p>
              </div>
              <div className="p-4">
                <p className="text-[11px] font-medium text-ink-secondary">
                  Pending Reports
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-ink">
                  {analytics?.summary.pendingReports ?? 0}
                </p>
              </div>
              <div className="col-span-2 p-4 sm:col-span-1">
                <p className="text-[11px] font-medium text-ink-secondary">
                  Collected Revenue
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-forest">
                  BDT {analytics?.summary.collectedPaymentsBdt ?? '0.00'}
                </p>
              </div>
            </>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-md border border-border-subtle bg-surface lg:col-span-8">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <h2 className="text-[15px] font-semibold text-ink">
              Recent & Upcoming Appointments
            </h2>
            <Link
              href="/appointments"
              className="inline-flex items-center gap-1 text-xs font-medium text-forest hover:underline"
            >
              View schedule <ArrowRight className="h-3.5 w-3.5" />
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
                  <Link href="/appointments">Open Appointments</Link>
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
                  <TableHead>Time</TableHead>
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
                      {new Date(apt.startsAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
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
                className="inline-flex items-center gap-1 text-xs font-medium text-forest hover:underline"
              >
                Console <ArrowRight className="h-3.5 w-3.5" />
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

          <section className="rounded-md border border-border-subtle bg-surface p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-forest" />
                <h2 className="text-[14px] font-semibold text-ink">
                  Diagnostic Pipeline
                </h2>
              </div>
              <Link
                href="/diagnostics"
                className="text-xs font-medium text-forest hover:underline"
              >
                Open Lab
              </Link>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-border-subtle pt-3 text-xs">
              <div>
                <dt className="text-ink-secondary">Orders (Period)</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold text-ink">
                  {analytics?.summary.diagnosticOrders ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-ink-secondary">Pending Reports</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold text-ink">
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
