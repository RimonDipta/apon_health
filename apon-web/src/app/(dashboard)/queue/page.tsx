'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PhoneCall, RefreshCw, RotateCcw, SkipForward } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api-client';
import { getSocketClient } from '@/lib/socket';

interface QueueEntryItem {
  id: string;
  serialNumber: number;
  tokenCode: string;
  departmentCode: string;
  status: string;
  patient: { id: string; mrn: string; fullName: string };
  doctor: { id: string; user: { fullName: string } } | null;
}

export default function QueuePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [socketConnected, setSocketConnected] = useState(false);
  const [displayMode, setDisplayMode] = useState<'workspace' | 'board'>(
    'workspace',
  );

  const branchId = user?.primaryBranch?.id;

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
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['queue'] }),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      apiClient.post(`/queue/${id}/${action}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['queue'] }),
  });

  const currentCalled = data?.items.filter(
    (item) => item.status === 'CALLED' || item.status === 'IN_PROGRESS',
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            Real-Time Queue Operations
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Live branch token progression with database-backed serial
            generation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={socketConnected ? 'sage' : 'warning'}>
            {socketConnected ? 'Live Socket Connected' : 'Reconnecting'}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setDisplayMode((m) => (m === 'workspace' ? 'board' : 'workspace'))
            }
          >
            {displayMode === 'workspace' ? 'Waiting Board View' : 'Staff View'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </Button>
          {user?.role !== 'PATIENT' && (
            <Button
              size="sm"
              disabled={callNextMutation.isPending}
              onClick={() => void callNextMutation.mutateAsync()}
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Call Next
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-secondary">Waiting Count</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-ink">
              {data?.waitingCount ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card className="sm:col-span-2">
          <CardContent className="p-4">
            <p className="text-xs text-ink-secondary">Now Serving / Called</p>
            {currentCalled && currentCalled.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {currentCalled.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-sm border border-forest/20 bg-sage px-3 py-1.5"
                  >
                    <span className="font-mono text-sm font-semibold text-forest">
                      {entry.tokenCode}
                    </span>
                    <span className="ml-2 text-xs text-ink">
                      {entry.patient.fullName}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-ink-secondary">
                No active token currently called.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            Queue Ledger {data ? `(${data.date})` : ''}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="p-5 text-xs text-ink-secondary">Loading queue...</p>
          ) : !data || data.items.length === 0 ? (
            <p className="p-5 text-xs text-ink-secondary">
              No queue entries recorded for today.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-muted/50 text-xs font-medium text-ink-secondary">
                    <th className="px-5 py-2.5">Token</th>
                    <th className="px-5 py-2.5">Patient</th>
                    <th className="px-5 py-2.5">Department</th>
                    <th className="px-5 py-2.5">Status</th>
                    {displayMode === 'workspace' && user?.role !== 'PATIENT' && (
                      <th className="px-5 py-2.5 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.items.map((entry) => (
                    <tr key={entry.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-ink">
                        {entry.tokenCode}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink">
                        {entry.patient.fullName}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {entry.departmentCode}
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          variant={
                            entry.status === 'IN_PROGRESS' ||
                            entry.status === 'CALLED'
                              ? 'sage'
                              : entry.status === 'SKIPPED'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {entry.status}
                        </Badge>
                      </td>
                      {displayMode === 'workspace' && user?.role !== 'PATIENT' && (
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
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
                        </td>
                      )}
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
