'use client';

import { RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useHealthCheck } from '@/hooks/useHealthCheck';

export function SystemHealthCard() {
  const { data, isLoading, isError, refetch, isFetching } = useHealthCheck();

  const statusBadge = () => {
    if (isLoading) return <Badge variant="neutral">Checking</Badge>;
    if (isError) return <Badge variant="danger">API Unreachable</Badge>;
    if (data?.status === 'ok') return <Badge variant="sage">Healthy</Badge>;
    return <Badge variant="warning">Degraded</Badge>;
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Backend & Database Connectivity</CardTitle>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Live check against <span className="font-mono">GET /api/v1/health</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {statusBadge()}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            aria-label="Refresh health status"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {isLoading && (
          <p className="text-xs text-ink-secondary">
            Querying backend service health...
          </p>
        )}

        {isError && (
          <div className="rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3.5 py-2.5 text-xs text-[#9B2C2C]">
            Unable to reach the backend API. Ensure <span className="font-mono">apon-api</span> is running on the configured URL.
          </div>
        )}

        {data && (
          <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-ink-secondary">Service</dt>
              <dd className="mt-1 font-mono font-medium text-ink">
                {data.service}
              </dd>
            </div>
            <div>
              <dt className="text-ink-secondary">PostgreSQL</dt>
              <dd className="mt-1 font-mono font-medium text-ink">
                {data.checks.database.status === 'up' ? 'Connected' : 'Down'}
                {data.checks.database.latencyMs !== null &&
                  ` (${data.checks.database.latencyMs} ms)`}
              </dd>
            </div>
            <div>
              <dt className="text-ink-secondary">Environment</dt>
              <dd className="mt-1 font-mono font-medium text-ink">
                {data.environment}
              </dd>
            </div>
            <div>
              <dt className="text-ink-secondary">Uptime</dt>
              <dd className="mt-1 font-mono font-medium text-ink">
                {data.uptimeSeconds}s
              </dd>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
