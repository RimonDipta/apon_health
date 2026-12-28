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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api-client';

interface AnalyticsOverview {
  period: { range: string; fromDate: string; toDate: string };
  appointmentBreakdown: Record<string, number>;
  rates: {
    completionRatePct: number;
    cancellationRatePct: number;
    noShowRatePct: number;
  };
}

export default function ReportsPage() {
  const [range, setRange] = useState<'today' | '7d' | '30d'>('30d');

  const { data, isLoading } = useQuery({
    queryKey: ['analytics-reports', range],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: AnalyticsOverview;
      }>('/analytics/overview', { params: { range } });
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            Operational Analytics
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Server-aggregated appointment status distribution and rates.
          </p>
        </div>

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
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Appointment Volume by Status</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-xs text-ink-secondary">
              Loading analytics chart...
            </p>
          ) : chartData.length === 0 ? (
            <p className="text-xs text-ink-secondary">
              No appointment activity recorded in the selected date window.
            </p>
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
        </CardContent>
      </Card>
    </div>
  );
}
