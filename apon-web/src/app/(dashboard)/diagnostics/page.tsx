'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FlaskConical, Plus } from 'lucide-react';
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
import {
  extractApiErrorMessage,
  FormErrorBanner,
} from '@/components/ui/form-error';
import { Input } from '@/components/ui/input';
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
  createdAt: string;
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
  const { selectedBranchId } = useBranchFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'orders' | 'catalog'>('orders');
  const [statusFilter, setStatusFilter] = useState('');
  const [resultTargetId, setResultTargetId] = useState<string | null>(null);
  const [resultSummary, setResultSummary] = useState('');

  const [orderOpen, setOrderOpen] = useState(false);
  const [orderPatientId, setOrderPatientId] = useState('');
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);
  const [orderError, setOrderError] = useState<string | null>(null);

  const branchParam = selectedBranchId ? { branchId: selectedBranchId } : {};

  const { data: catalog, isLoading: catalogLoading } = useQuery({
    queryKey: ['diagnostic-catalog', selectedBranchId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { tests: DiagnosticTestItem[] };
      }>('/diagnostics/catalog', { params: branchParam });
      return res.data.data.tests;
    },
  });

  const { data: orders, isLoading: ordersLoading } = useQuery({
    queryKey: ['diagnostic-orders', selectedBranchId, statusFilter],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { orders: DiagnosticOrderRecord[] };
      }>('/diagnostics/orders', {
        params: {
          ...branchParam,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      });
      return res.data.data.orders;
    },
  });

  const { data: patients } = useQuery({
    queryKey: ['patients', 'diag-selector'],
    enabled: orderOpen,
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: Array<{ id: string; mrn: string; fullName: string }> };
      }>('/patients');
      return res.data.data.items;
    },
  });

  const createOrderMutation = useMutation({
    mutationFn: () =>
      apiClient.post('/diagnostics/orders', {
        ...branchParam,
        patientId: orderPatientId,
        testIds: selectedTestIds,
      }),
    onSuccess: () => {
      setOrderError(null);
      setOrderOpen(false);
      setSelectedTestIds([]);
      toast({ variant: 'success', title: 'Diagnostic order created' });
      void queryClient.invalidateQueries({ queryKey: ['diagnostic-orders'] });
    },
    onError: (err) => {
      setOrderError(extractApiErrorMessage(err, 'Failed to create diagnostic order'));
    },
  });

  const collectMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiClient.post(`/diagnostics/items/${itemId}/collect`, {}),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Sample collected' });
      void queryClient.invalidateQueries({ queryKey: ['diagnostic-orders'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: extractApiErrorMessage(err, 'Sample collection failed'),
      });
    },
  });

  const resultMutation = useMutation({
    mutationFn: () =>
      apiClient.post(`/diagnostics/items/${resultTargetId}/result`, {
        resultSummary,
      }),
    onSuccess: () => {
      setResultTargetId(null);
      setResultSummary('');
      toast({ variant: 'success', title: 'Result submitted for review' });
      void queryClient.invalidateQueries({ queryKey: ['diagnostic-orders'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: extractApiErrorMessage(err, 'Failed to submit result'),
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiClient.post(`/diagnostics/items/${itemId}/approve`, {}),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Report approved' });
      void queryClient.invalidateQueries({ queryKey: ['diagnostic-orders'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: extractApiErrorMessage(err, 'Approval failed'),
      });
    },
  });

  const releaseMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiClient.post(`/diagnostics/items/${itemId}/release`, {}),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Report released to patient' });
      void queryClient.invalidateQueries({ queryKey: ['diagnostic-orders'] });
    },
  });

  const canCreateOrder =
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'BRANCH_ADMIN' ||
    user?.role === 'DOCTOR' ||
    user?.role === 'RECEPTIONIST';

  const isLabOrAdmin =
    user?.role === 'LAB_TECHNICIAN' ||
    user?.role === 'BRANCH_ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  const isDoctorOrAdmin =
    user?.role === 'DOCTOR' ||
    user?.role === 'BRANCH_ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Diagnostics & Reports"
        description="Laboratory test catalog, sample barcode tracking, approval, and controlled report release."
        actions={
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              options={[
                { value: 'orders', label: 'Orders & Pipeline' },
                { value: 'catalog', label: 'Test Catalog' },
              ]}
            />
            {canCreateOrder && (
              <Button size="sm" onClick={() => setOrderOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New Lab Order
              </Button>
            )}
          </>
        }
      />

      {tab === 'orders' && (
        <>
          <div className="w-52">
            <Select
              aria-label="Filter by order status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Workflow States</option>
              <option value="ORDERED">Ordered</option>
              <option value="SAMPLE_COLLECTED">Sample Collected</option>
              <option value="PENDING_APPROVAL">Pending Review</option>
              <option value="APPROVED">Approved</option>
              <option value="RELEASED">Released</option>
              <option value="REJECTED">Rejected</option>
            </Select>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
            {ordersLoading ? (
              <TableSkeleton rows={5} />
            ) : !orders || orders.length === 0 ? (
              <EmptyState
                icon={FlaskConical}
                title="No diagnostic orders"
                description="Laboratory orders matching your branch and status filter will appear here."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Order No</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Test & Barcode</TableHead>
                    <TableHead>Sample Status</TableHead>
                    <TableHead>Order Status</TableHead>
                    <TableHead className="text-right">Workflow Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.flatMap((order) =>
                    order.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs font-medium text-ink">
                          {order.orderNo}
                          <p className="text-[11px] text-ink-secondary">
                            {order.branch.code}
                          </p>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-ink">
                            {order.patient.fullName}
                          </p>
                          <p className="font-mono text-[11px] text-ink-secondary">
                            {order.patient.mrn}
                          </p>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-ink">
                            {item.test.name}
                          </p>
                          <p className="font-mono text-[11px] text-ink-secondary">
                            {item.test.code}
                            {item.sampleBarcode ? ` · #${item.sampleBarcode}` : ''}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            dot
                            variant={
                              item.sampleStatus === 'REJECTED'
                                ? 'danger'
                                : item.sampleStatus === 'PROCESSED'
                                  ? 'sage'
                                  : 'warning'
                            }
                          >
                            {formatStatusLabel(item.sampleStatus)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            dot
                            variant={
                              order.status === 'RELEASED' ||
                              order.status === 'APPROVED'
                                ? 'sage'
                                : order.status === 'REJECTED'
                                  ? 'danger'
                                  : 'neutral'
                            }
                          >
                            {formatStatusLabel(order.status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {isLabOrAdmin && item.sampleStatus === 'PENDING' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void collectMutation.mutateAsync(item.id)
                                }
                              >
                                Collect
                              </Button>
                            )}
                            {isLabOrAdmin &&
                              item.sampleStatus === 'COLLECTED' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setResultTargetId(item.id)}
                                >
                                  Enter Result
                                </Button>
                              )}
                            {isDoctorOrAdmin &&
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
                                  Release
                                </Button>
                              )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )),
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </>
      )}

      {tab === 'catalog' && (
        <div className="overflow-hidden rounded-md border border-border-subtle bg-surface">
          {catalogLoading ? (
            <TableSkeleton rows={5} />
          ) : !catalog || catalog.length === 0 ? (
            <EmptyState
              icon={FlaskConical}
              title="No diagnostic tests"
              description="No active tests configured in the diagnostic catalog."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Code</TableHead>
                  <TableHead>Test Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Sample Type</TableHead>
                  <TableHead>TAT</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {catalog.map((test) => (
                  <TableRow key={test.id}>
                    <TableCell className="font-mono text-xs font-medium text-ink">
                      {test.code}
                    </TableCell>
                    <TableCell className="font-medium text-ink">
                      {test.name}
                    </TableCell>
                    <TableCell className="text-ink-secondary">
                      {test.category}
                    </TableCell>
                    <TableCell className="text-ink-secondary">
                      {test.sampleType}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {test.turnaroundHours}h
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-medium text-ink">
                      BDT {test.basePrice}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      <Dialog open={orderOpen} onOpenChange={setOrderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Diagnostic Order</DialogTitle>
            <DialogDescription>
              Select a patient and one or more catalog tests.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <FormErrorBanner message={orderError} />
            <div className="space-y-1">
              <Label htmlFor="diag-patient">Patient</Label>
              <Select
                id="diag-patient"
                value={orderPatientId}
                onChange={(e) => setOrderPatientId(e.target.value)}
              >
                <option value="">Select patient</option>
                {patients?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.mrn} — {p.fullName}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Tests</Label>
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-border-subtle p-2">
                {catalog?.map((t) => {
                  const checked = selectedTestIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className="flex cursor-pointer items-center justify-between rounded-sm px-2 py-1 text-xs hover:bg-canvas"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedTestIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== t.id)
                                : [...prev, t.id],
                            )
                          }
                        />
                        {t.name}
                      </span>
                      <span className="font-mono text-ink-secondary">
                        BDT {t.basePrice}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOrderOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={
                  !orderPatientId ||
                  selectedTestIds.length === 0 ||
                  createOrderMutation.isPending
                }
                onClick={() => void createOrderMutation.mutateAsync()}
              >
                Create Order
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(resultTargetId)}
        onOpenChange={(open) => !open && setResultTargetId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enter Laboratory Result</DialogTitle>
            <DialogDescription>
              Submit verified findings for doctor review and approval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <FormErrorBanner message={orderError} />
            <div className="space-y-1">
              <Label htmlFor="res-summary">Result Summary</Label>
              <Input
                id="res-summary"
                value={resultSummary}
                onChange={(e) => setResultSummary(e.target.value)}
                placeholder="e.g. Hemoglobin 13.8 g/dL (Normal range)"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setResultTargetId(null)}
              >
                Cancel
              </Button>
              <Button
                disabled={
                  resultSummary.trim().length < 2 || resultMutation.isPending
                }
                onClick={() => void resultMutation.mutateAsync()}
              >
                Submit Result
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
