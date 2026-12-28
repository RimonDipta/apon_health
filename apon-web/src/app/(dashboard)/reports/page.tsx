'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { apiClient } from '@/lib/api-client';

interface AnalyticsOverview {
  period: { range: string; fromDate: string; toDate: string; timezone: string };
  summary: {
    totalPatients: number;
    appointmentsInPeriod: number;
    completedConsultations: number;
    diagnosticOrders: number;
    collectedPaymentsBdt: string;
    outstandingBalancesBdt: string;
  };
  appointmentBreakdown: Record<string, number>;
  rates: {
    completionRatePct: number;
    cancellationRatePct: number;
    noShowRatePct: number;
  };
}

export default function ReportsPage() {
  const { selectedBranchId } = useBranchFilter();
  const [range, setRange] = useState<'today' | '7d' | '30d'>('30d');

  const { data, isLoading } = useQuery({
    queryKey: ['analytics-reports', range, selectedBranchId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: AnalyticsOverview;
      }>('/analytics/overview', {
        params: {
          range,
          ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
        },
      });
      return res.data.data;
    },
  });

  const chartData = data
    ? Object.entries(data.appointmentBreakdown).map(([status, count]) => ({
        status,
        count,
      }))
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operational Analytics"
        description="Server-aggregated appointment throughput, completion rates, and BDT collections."
        actions={
          <Tabs
            value={range}
            onChange={setRange}
            options={[
              { value: 'today', label: 'Today' },
              { value: '7d', label: '7 Days' },
              { value: '30d', label: '30 Days' },
            ]}
          />
        }
      />

      {data && (
        <section className="grid grid-cols-2 divide-y divide-border-subtle rounded-md border border-border-subtle bg-surface sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-4">
            <p className="text-[11px] font-medium text-ink-secondary">
              Completion Rate
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-forest">
              {data.rates.completionRatePct}%
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium text-ink-secondary">
              Cancellation Rate
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-ink">
              {data.rates.cancellationRatePct}%
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium text-ink-secondary">
              No-Show Rate
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-ink">
              {data.rates.noShowRatePct}%
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium text-ink-secondary">
              Collected ({data.period.range})
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-ink">
              BDT{' '}
              {Number(data.summary.collectedPaymentsBdt).toLocaleString(
                'en-US',
                { minimumFractionDigits: 2, maximumFractionDigits: 2 },
              )}
            </p>
          </div>
        </section>
      )}

      <section className="rounded-md border border-border-subtle bg-surface p-5">
        <div className="mb-4 flex items-center justify-between border-b border-border-subtle pb-3">
          <h2 className="text-[15px] font-semibold text-ink">
            Appointment Volume by Status
          </h2>
          {data && (
            <Badge variant="sage">
              {data.period.fromDate} → {data.period.toDate} ({data.period.timezone})
            </Badge>
          )}
        </div>
        {isLoading ? (
          <TableSkeleton rows={4} />
        ) : chartData.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No appointment activity"
            description="No appointment records exist in the selected date window."
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E9E5" />
                <XAxis
                  dataKey="status"
                  tick={{ fontSize: 11, fill: '#747D76' }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#747D76' }}
                />
                <Tooltip />
                <Bar dataKey="count" fill="#245C48" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
