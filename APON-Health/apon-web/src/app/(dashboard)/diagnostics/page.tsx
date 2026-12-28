'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api-client';

interface DiagnosticTestItem {
  id: string;
  code: string;
  name: string;
  category: string;
  sampleType: string;
  turnaroundHours: number;
  basePrice: string;
}

interface DiagnosticOrderRecord {
  id: string;
  orderNo: string;
  status: string;
  patient: { id: string; mrn: string; fullName: string };
  branch: { id: string; code: string };
  items: Array<{
    id: string;
    sampleBarcode: string | null;
    sampleStatus: string;
    resultSummary: string | null;
    approvedAt: string | null;
    releasedAt: string | null;
    test: { code: string; name: string };
  }>;
}

export default function DiagnosticsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: catalog } = useQuery({
    queryKey: ['diagnostic-catalog'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { tests: DiagnosticTestItem[] };
      }>('/diagnostics/catalog');
      return res.data.data.tests;
    },
  });

  const { data: orders, isLoading } = useQuery({
    queryKey: ['diagnostic-orders'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { orders: DiagnosticOrderRecord[] };
      }>('/diagnostics/orders');
      return res.data.data.orders;
    },
  });

  const collectMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiClient.post(`/diagnostics/items/${itemId}/collect`, {}),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['diagnostic-orders'] }),
  });

  const approveMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiClient.post(`/diagnostics/items/${itemId}/approve`, {}),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['diagnostic-orders'] }),
  });

  const releaseMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiClient.post(`/diagnostics/items/${itemId}/release`, {}),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['diagnostic-orders'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-ink">
          Diagnostic Laboratory & Reports
        </h1>
        <p className="mt-0.5 text-sm text-ink-secondary">
          Test catalog, sample barcode tracking, result verification, and
          controlled report release.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-forest" />
            Diagnostic Orders & Sample Pipeline
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="p-5 text-xs text-ink-secondary">
              Loading diagnostic orders...
            </p>
          ) : !orders || orders.length === 0 ? (
            <p className="p-5 text-xs text-ink-secondary">
              No diagnostic orders found.
            </p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {orders.map((order) => (
                <div key={order.id} className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-semibold text-ink">
                        {order.orderNo}
                      </span>
                      <span className="ml-3 text-xs text-ink-secondary">
                        {order.patient.fullName} ({order.patient.mrn}) ·{' '}
                        {order.branch.code}
                      </span>
                    </div>
                    <Badge variant="sage">{order.status}</Badge>
                  </div>

                  <div className="space-y-2">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border-subtle bg-canvas px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-ink">
                            {item.test.name}
                          </span>{' '}
                          <span className="font-mono text-[11px] text-ink-secondary">
                            ({item.test.code})
                          </span>
                          {item.sampleBarcode && (
                            <span className="ml-2 font-mono text-[11px] text-forest">
                              #{item.sampleBarcode}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              item.sampleStatus === 'REJECTED'
                                ? 'danger'
                                : 'neutral'
                            }
                          >
                            {item.sampleStatus}
                          </Badge>

                          {(user?.role === 'LAB_TECHNICIAN' ||
                            user?.role === 'BRANCH_ADMIN' ||
                            user?.role === 'SUPER_ADMIN') &&
                            item.sampleStatus === 'PENDING' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void collectMutation.mutateAsync(item.id)
                                }
                              >
                                Collect Sample
                              </Button>
                            )}

                          {(user?.role === 'DOCTOR' ||
                            user?.role === 'BRANCH_ADMIN' ||
                            user?.role === 'SUPER_ADMIN') &&
                            item.sampleStatus === 'PROCESSED' &&
                            !item.approvedAt && (
                              <Button
                                size="sm"
                                onClick={() =>
                                  void approveMutation.mutateAsync(item.id)
                                }
                              >
                                Approve
                              </Button>
                            )}

                          {user?.role !== 'PATIENT' &&
                            item.approvedAt &&
                            !item.releasedAt && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  void releaseMutation.mutateAsync(item.id)
                                }
                              >
                                Release Report
                              </Button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active Test Catalog</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!catalog || catalog.length === 0 ? (
            <p className="p-5 text-xs text-ink-secondary">
              No diagnostic tests configured.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-muted/50 text-xs font-medium text-ink-secondary">
                    <th className="px-5 py-2.5">Code</th>
                    <th className="px-5 py-2.5">Test Name</th>
                    <th className="px-5 py-2.5">Category</th>
                    <th className="px-5 py-2.5">Sample</th>
                    <th className="px-5 py-2.5">TAT</th>
                    <th className="px-5 py-2.5 text-right">Base Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {catalog.map((test) => (
                    <tr key={test.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-ink">
                        {test.code}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink">
                        {test.name}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink-secondary">
                        {test.category}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink-secondary">
                        {test.sampleType}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {test.turnaroundHours}h
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-medium text-ink">
                        BDT {test.basePrice}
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
