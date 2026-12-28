'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SystemHealthCard } from '@/components/dashboard/SystemHealthCard';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  rates: {
    completionRatePct: number;
    cancellationRatePct: number;
    noShowRatePct: number;
  };
}

export default function DashboardOverviewPage() {
  const { user } = useAuth();
  const [range, setRange] = useState<'today' | '7d' | '30d'>('today');

  const canViewAnalytics =
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'BRANCH_ADMIN' ||
    user?.role === 'DOCTOR';

  const { data, isLoading, isError } = useQuery({
    queryKey: ['analytics-overview', range],
    enabled: canViewAnalytics,
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: AnalyticsOverview;
      }>('/analytics/overview', { params: { range } });
      return res.data.data;
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            Operational Overview
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Live branch operations, clinical throughput, and platform health.
          </p>
        </div>

        {canViewAnalytics && (
          <div className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface p-1">
            {(['today', '7d', '30d'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-sm px-2.5 py-1 text-xs font-medium ${
                  range === r
                    ? 'bg-sage text-forest'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {r === 'today' ? 'Today' : r === '7d' ? '7 Days' : '30 Days'}
              </button>
            ))}
          </div>
        )}
      </div>

      <SystemHealthCard />

      {canViewAnalytics && (
        <>
          {isLoading ? (
            <p className="text-xs text-ink-secondary">
              Loading live operational metrics...
            </p>
          ) : isError ? (
            <Card>
              <CardContent className="p-4 text-xs text-[#9B2C2C]">
                Unable to load analytics metrics. Ensure PostgreSQL is migrated
                and running.
              </CardContent>
            </Card>
          ) : (
            data && (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-ink-secondary">
                        Registered Patients
                      </span>
                      <p className="mt-1.5 font-mono text-xl font-semibold text-ink">
                        {data.summary.totalPatients}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-ink-secondary">
                        Appointments ({data.period.range})
                      </span>
                      <p className="mt-1.5 font-mono text-xl font-semibold text-ink">
                        {data.summary.appointmentsInPeriod}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-secondary">
                        Completed: {data.summary.completedConsultations} (
                        {data.rates.completionRatePct}%)
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-ink-secondary">
                        Waiting Queue & Lab
                      </span>
                      <p className="mt-1.5 font-mono text-xl font-semibold text-ink">
                        {data.summary.waitingPatients} waiting
                      </p>
                      <p className="mt-1 text-[11px] text-ink-secondary">
                        {data.summary.pendingReports} pending lab reports
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-ink-secondary">
                        Collected Payments
                      </span>
                      <p className="mt-1.5 font-mono text-xl font-semibold text-forest">
                        BDT {data.summary.collectedPaymentsBdt}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-secondary">
                        Outstanding: BDT {data.summary.outstandingBalancesBdt}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle>Period & Rate Definitions</CardTitle>
                    <Badge variant="sage">
                      {data.period.fromDate} → {data.period.toDate} (
                      {data.period.timezone})
                    </Badge>
                  </CardHeader>
                  <CardContent className="grid gap-4 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-ink-secondary">Completion Rate</p>
                      <p className="mt-1 font-mono text-base font-semibold text-ink">
                        {data.rates.completionRatePct}%
                      </p>
                    </div>
                    <div>
                      <p className="text-ink-secondary">Cancellation Rate</p>
                      <p className="mt-1 font-mono text-base font-semibold text-ink">
                        {data.rates.cancellationRatePct}%
                      </p>
                    </div>
                    <div>
                      <p className="text-ink-secondary">No-Show Rate</p>
                      <p className="mt-1 font-mono text-base font-semibold text-ink">
                        {data.rates.noShowRatePct}%
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
