'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ListOrdered,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  SkipForward,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { Select } from '@/components/ui/select';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { apiClient } from '@/lib/api-client';
import { formatStatusLabel } from '@/lib/format';
import { getSocketClient } from '@/lib/socket';

interface QueueEntryItem {
  id: string;
  serialNumber: number;
  tokenCode: string;
  departmentCode: string;
  status: string;
  createdAt: string;
  patient: { id: string; mrn: string; fullName: string };
  doctor: { id: string; user: { fullName: string } } | null;
}

function formatWaitMinutes(createdAt: string): string {
  const mins = Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000),
  );
  return `${mins}m`;
}

export default function QueuePage() {
  const { user } = useAuth();
  const { selectedBranchId } = useBranchFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [socketConnected, setSocketConnected] = useState(false);
  const [displayMode, setDisplayMode] = useState<'workspace' | 'board'>(
    'workspace',
  );
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInPatientId, setWalkInPatientId] = useState('');
  const [walkInDept, setWalkInDept] = useState('GENERAL');

  const branchId = selectedBranchId || user?.primaryBranch?.id;

  const { data: patients } = useQuery({
    queryKey: ['queue-patients'],
    enabled: walkInOpen,
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: Array<{ id: string; mrn: string; fullName: string }> };
      }>('/patients', { params: { limit: 50 } });
      return res.data.data.items;
    },
  });

  const walkInMutation = useMutation({
    mutationFn: () =>
      apiClient.post('/queue/check-in', {
        branchId,
        patientId: walkInPatientId,
        departmentCode: walkInDept,
      }),
    onSuccess: () => {
      setWalkInOpen(false);
      setWalkInPatientId('');
      toast({ variant: 'success', title: 'Walk-in patient added to queue' });
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
    onError: () => {
      toast({ variant: 'error', title: 'Unable to check in patient' });
    },
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['queue', branchId],
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { items: QueueEntryItem[]; waitingCount: number; date: string };
      }>('/queue', { params: branchId ? { branchId } : undefined });
      return response.data.data;
    },
  });

  useEffect(() => {
    const socket = getSocketClient();

    const handleConnect = () => {
      setSocketConnected(true);
      if (branchId) {
        socket.emit('join:branch', branchId);
      }
      void refetch();
    };

    const handleDisconnect = () => setSocketConnected(false);
    const handleQueueUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('queue:updated', handleQueueUpdated);
    if (!socket.connected) {
      socket.connect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('queue:updated', handleQueueUpdated);
    };
  }, [branchId, queryClient, refetch]);

  const callNextMutation = useMutation({
    mutationFn: () => apiClient.post('/queue/call-next', { branchId }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Next patient called' });
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
    onError: () => {
      toast({ variant: 'error', title: 'No waiting patients in queue' });
    },
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      apiClient.post(`/queue/${id}/${action}`),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['queue'] }),
  });

  const currentServing =
    data?.items.filter(
      (i) => i.status === 'IN_PROGRESS' || i.status === 'CALLED',
    ) ?? [];
  const nextWaiting =
    data?.items.filter((i) => i.status === 'WAITING').slice(0, 3) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Patient Queue"
        description="Real-time branch waiting room with atomic daily serial numbers."
        actions={
          <>
            <Badge dot variant={socketConnected ? 'sage' : 'warning'}>
              {socketConnected ? 'Live Sync' : 'Reconnecting'}
            </Badge>
            <Tabs
              value={displayMode}
              onChange={setDisplayMode}
              options={[
                { value: 'workspace', label: 'Staff Console' },
                { value: 'board', label: 'Waiting Board' },
              ]}
            />
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            {user?.role !== 'PATIENT' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWalkInOpen(true)}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Walk-In Check-In
                </Button>
                <Button
                  size="sm"
                  disabled={callNextMutation.isPending}
                  onClick={() => void callNextMutation.mutateAsync()}
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  Call Next
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="grid overflow-hidden rounded-2xl border border-border-subtle bg-surface md:grid-cols-12">
        <section className="flex flex-col justify-between bg-forest p-5 text-white md:col-span-5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-white/75">
            <span>Now Serving</span>
            <span className="font-mono">{data?.date ?? 'Today'}</span>
          </div>
          {currentServing.length === 0 ? (
            <div className="py-6">
              <p className="font-mono text-2xl font-semibold text-white/80">
                —
              </p>
              <p className="mt-1 text-xs text-white/70">
                No active token currently called
              </p>
            </div>
          ) : (
            <div className="my-4 space-y-2">
              {currentServing.map((entry) => (
                <div key={entry.id}>
                  <p className="font-mono text-3xl font-semibold tracking-tight text-white">
                    {entry.tokenCode}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-white/90">
                    {entry.patient.fullName}
                    {entry.doctor ? ` · ${entry.doctor.user.fullName}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
          <div className="border-t border-white/15 pt-3 text-[11px] text-white/75">
            {data?.waitingCount ?? 0} patient(s) currently waiting
          </div>
        </section>

        <section className="p-5 md:col-span-7">
          <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
              Waiting Tokens
            </p>
            <span className="font-mono text-xs text-ink-secondary">
              Next {nextWaiting.length} up
            </span>
          </div>
          {nextWaiting.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-secondary">
              No patients waiting in queue.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-border-subtle text-xs">
              {nextWaiting.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-forest">
                      {entry.tokenCode}
                    </span>
                    <span className="font-medium text-ink">
                      {entry.patient.fullName}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-ink-secondary">
                    {entry.departmentCode} · {formatWaitMinutes(entry.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
        {isLoading ? (
          <TableSkeleton rows={5} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={ListOrdered}
            title="No queue entries today"
            description="Checked-in patients for today's session will appear here."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Queue #</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead>Department / Doctor</TableHead>
                <TableHead>Wait</TableHead>
                <TableHead>Status</TableHead>
                {displayMode === 'workspace' && user?.role !== 'PATIENT' && (
                  <TableHead className="text-right">Actions</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="font-mono text-xs font-semibold text-ink">
                    {entry.tokenCode}
                  </TableCell>
                  <TableCell className="font-medium text-ink">
                    {entry.patient.fullName}
                  </TableCell>
                  <TableCell className="text-ink-secondary">
                    <span className="font-mono text-xs">
                      {entry.departmentCode}
                    </span>
                    {entry.doctor && ` · ${entry.doctor.user.fullName}`}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-secondary">
                    {entry.status === 'WAITING'
                      ? formatWaitMinutes(entry.createdAt)
                      : '—'}
                  </TableCell>
                  <TableCell>
                    <Badge
                      dot
                      variant={
                        entry.status === 'IN_PROGRESS' ||
                        entry.status === 'CALLED'
                          ? 'sage'
                          : entry.status === 'WAITING'
                            ? 'warning'
                            : entry.status === 'CANCELLED'
                              ? 'danger'
                              : 'neutral'
                      }
                    >
                      {formatStatusLabel(entry.status)}
                    </Badge>
                  </TableCell>
                  {displayMode === 'workspace' && user?.role !== 'PATIENT' && (
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        {entry.status === 'CALLED' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void actionMutation.mutateAsync({
                                id: entry.id,
                                action: 'start',
                              })
                            }
                          >
                            Start
                          </Button>
                        )}
                        {entry.status === 'IN_PROGRESS' && (
                          <Button
                            size="sm"
                            onClick={() =>
                              void actionMutation.mutateAsync({
                                id: entry.id,
                                action: 'complete',
                              })
                            }
                          >
                            Complete
                          </Button>
                        )}
                        {(entry.status === 'WAITING' ||
                          entry.status === 'CALLED') && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void actionMutation.mutateAsync({
                                id: entry.id,
                                action: 'skip',
                              })
                            }
                          >
                            <SkipForward className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {entry.status === 'SKIPPED' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void actionMutation.mutateAsync({
                                id: entry.id,
                                action: 'requeue',
                              })
                            }
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Requeue
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={walkInOpen} onOpenChange={setWalkInOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Walk-In Queue Check-In</DialogTitle>
            <DialogDescription>
              Issue an atomic daily serial token for a walk-in patient.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="walkin-patient">Patient</Label>
              <Select
                id="walkin-patient"
                value={walkInPatientId}
                onChange={(e) => setWalkInPatientId(e.target.value)}
              >
                <option value="">Select patient...</option>
                {(patients ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.mrn})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="walkin-dept">Department</Label>
              <Select
                id="walkin-dept"
                value={walkInDept}
                onChange={(e) => setWalkInDept(e.target.value)}
              >
                <option value="GENERAL">GENERAL</option>
                <option value="MEDICINE">MEDICINE</option>
                <option value="CARDIOLOGY">CARDIOLOGY</option>
                <option value="PEDIATRICS">PEDIATRICS</option>
                <option value="ORTHOPEDICS">ORTHOPEDICS</option>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setWalkInOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!walkInPatientId || walkInMutation.isPending}
                onClick={() => void walkInMutation.mutateAsync()}
              >
                {walkInMutation.isPending ? 'Issuing...' : 'Issue Token'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
