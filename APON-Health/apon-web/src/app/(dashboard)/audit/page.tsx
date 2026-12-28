'use client';

import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api-client';

interface AuditRecord {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorRole: string;
  createdAt: string;
  actorUser: { fullName: string; email: string } | null;
  branch: { code: string } | null;
}

export default function AuditPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: AuditRecord[]; total: number };
      }>('/audit');
      return res.data.data;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-ink">
          Immutable Audit Activity
        </h1>
        <p className="mt-0.5 text-sm text-ink-secondary">
          Append-only security, clinical, and financial audit trail.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-forest" />
            Audit Ledger {data ? `(${data.total})` : ''}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="p-5 text-xs text-ink-secondary">
              Loading audit records...
            </p>
          ) : !data || data.items.length === 0 ? (
            <p className="p-5 text-xs text-ink-secondary">
              No audit records found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-muted/50 text-xs font-medium text-ink-secondary">
                    <th className="px-5 py-2.5">Timestamp</th>
                    <th className="px-5 py-2.5">Action</th>
                    <th className="px-5 py-2.5">Actor</th>
                    <th className="px-5 py-2.5">Resource</th>
                    <th className="px-5 py-2.5">Branch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.items.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3 font-mono text-[11px] text-ink-secondary">
                        {new Date(row.createdAt).toISOString().slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs font-medium text-ink">
                        {row.action}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink">
                        {row.actorUser?.fullName ?? 'System'}{' '}
                        <Badge variant="neutral" className="ml-1">
                          {row.actorRole}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {row.resourceType}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {row.branch?.code ?? 'GLOBAL'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
