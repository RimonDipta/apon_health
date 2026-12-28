'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { apiClient } from '@/lib/api-client';

interface AuditRecord {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorRole: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actorUser: { fullName: string; email: string } | null;
  branch: { code: string } | null;
}

export default function AuditPage() {
  const { selectedBranchId } = useBranchFilter();
  const [actionSearch, setActionSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', selectedBranchId, actionSearch, page],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: AuditRecord[]; total: number; page: number; limit: number };
      }>('/audit', {
        params: {
          ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
          ...(actionSearch ? { action: actionSearch } : {}),
          page,
          limit: 25,
        },
      });
      return res.data.data;
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Logs"
        description="Immutable, append-only ledger of clinical, financial, and security events."
      />

      <div className="relative w-full sm:w-80">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink-secondary" />
        <Input
          value={actionSearch}
          onChange={(e) => {
            setActionSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Filter by action (e.g. AUTH_LOGIN, PAYMENT)..."
          className="pl-8"
        />
      </div>

      <div className="overflow-hidden rounded-md border border-border-subtle bg-surface">
        {isLoading ? (
          <TableSkeleton rows={6} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No audit events"
            description="No audit entries match the current branch or action filter."
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Timestamp (UTC)</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Metadata</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap font-mono text-[11px] text-ink-secondary">
                      {new Date(row.createdAt)
                        .toISOString()
                        .slice(0, 19)
                        .replace('T', ' ')}
                    </TableCell>
                    <TableCell>
                      <span className="font-medium text-ink">
                        {row.actorUser?.fullName ?? 'System'}
                      </span>{' '}
                      <Badge variant="neutral" className="ml-1">
                        {row.actorRole}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium text-ink">
                      {row.action}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {row.resourceType}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {row.branch?.code ?? 'GLOBAL'}
                    </TableCell>
                    <TableCell className="max-w-xs truncate font-mono text-[11px] text-ink-secondary">
                      {row.metadata ? JSON.stringify(row.metadata) : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={page}
              limit={25}
              total={data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
