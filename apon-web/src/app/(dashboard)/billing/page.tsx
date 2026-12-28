'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useState } from 'react';
import { CreditCard, Plus, Printer, RotateCcw } from 'lucide-react';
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
import { useToast } from '@/components/ui/toast';
import { apiClient } from '@/lib/api-client';
import { formatStatusLabel } from '@/lib/format';

interface InvoiceRecord {
  id: string;
  invoiceNo: string;
  currency: string;
  status: string;
  totalAmount: string;
  paidAmount: string;
  refundedAmount: string;
  createdAt: string;
  branch: { code: string; name: string };
  patient: { mrn: string; fullName: string };
}

function calcOutstanding(total: string, paid: string): string {
  const t = Math.round(Number(total) * 100);
  const p = Math.round(Number(paid) * 100);
  return ((Math.max(0, t - p)) / 100).toFixed(2);
}

export default function BillingPage() {
  const { user } = useAuth();
  const { selectedBranchId } = useBranchFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(
    null,
  );
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payError, setPayError] = useState<string | null>(null);

  const [refundTarget, setRefundTarget] = useState<InvoiceRecord | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [invPatientId, setInvPatientId] = useState('');
  const [invItemType, setInvItemType] = useState<'CONSULTATION' | 'DIAGNOSTIC' | 'SERVICE'>('CONSULTATION');
  const [invDescription, setInvDescription] = useState('');
  const [invUnitPrice, setInvUnitPrice] = useState('1200');

  const canCollect =
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'BRANCH_ADMIN' ||
    user?.role === 'RECEPTIONIST';

  const canRefund =
    user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';

  const { data: invoices, isLoading } = useQuery({
    queryKey: ['invoices', selectedBranchId, statusFilter],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { invoices: InvoiceRecord[] };
      }>('/billing/invoices', {
        params: {
          ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      });
      return res.data.data.invoices;
    },
  });

  const { data: patients } = useQuery({
    queryKey: ['billing-patients'],
    enabled: createOpen,
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: Array<{ id: string; mrn: string; fullName: string }> };
      }>('/patients', { params: { limit: 50 } });
      return res.data.data.items;
    },
  });

  const createInvoiceMutation = useMutation({
    mutationFn: async () => {
      return apiClient.post('/billing/invoices', {
        branchId: selectedBranchId || user?.primaryBranch?.id,
        patientId: invPatientId,
        items: [
          {
            itemType: invItemType,
            description: invDescription,
            quantity: 1,
            unitPrice: Number(invUnitPrice),
          },
        ],
      });
    },
    onSuccess: () => {
      setCreateOpen(false);
      setInvPatientId('');
      setInvDescription('');
      toast({ variant: 'success', title: 'Invoice created' });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Failed to create invoice';
        toast({ variant: 'error', title: msg });
      }
    },
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      if (!selectedInvoice) return;
      const idempotencyKey = `web-${selectedInvoice.id}-${Date.now()}`;
      return apiClient.post(
        `/billing/invoices/${selectedInvoice.id}/payments`,
        {
          amount: Number(payAmount),
          method: payMethod,
          idempotencyKey,
        },
      );
    },
    onSuccess: () => {
      setPayError(null);
      setPayAmount('');
      setSelectedInvoice(null);
      toast({ variant: 'success', title: 'Payment posted' });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Payment failed';
        setPayError(msg);
      }
    },
  });

  const refundMutation = useMutation({
    mutationFn: async () => {
      if (!refundTarget) return;
      return apiClient.post(`/billing/invoices/${refundTarget.id}/refunds`, {
        amount: Number(refundAmount),
        reason: refundReason,
      });
    },
    onSuccess: () => {
      setRefundTarget(null);
      setRefundAmount('');
      setRefundReason('');
      toast({ variant: 'info', title: 'Refund processed' });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Refund failed';
        toast({ variant: 'error', title: msg });
      }
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing & Payments"
        description="Server-calculated BDT invoices, idempotent partial payments, and auditable refunds."
        actions={
          <div className="flex items-center gap-2 print:hidden">
            {canCollect && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create Invoice
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" />
              Print Ledger
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-[11px] font-medium text-ink-secondary">
            Total Billed (Loaded)
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-ink">
            BDT{' '}
            {(
              (invoices ?? []).reduce(
                (acc, inv) => acc + Math.round(Number(inv.totalAmount) * 100),
                0,
              ) / 100
            ).toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-ink-secondary">
            Collected Paid
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-forest">
            BDT{' '}
            {(
              (invoices ?? []).reduce(
                (acc, inv) => acc + Math.round(Number(inv.paidAmount) * 100),
                0,
              ) / 100
            ).toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-ink-secondary">
            Outstanding Balance
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-ink">
            BDT{' '}
            {(
              (invoices ?? []).reduce(
                (acc, inv) =>
                  acc +
                  Math.max(
                    0,
                    Math.round(Number(inv.totalAmount) * 100) -
                      Math.round(Number(inv.paidAmount) * 100),
                  ),
                0,
              ) / 100
            ).toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
      </div>

      <div className="w-48 print:hidden">
        <Select
          aria-label="Filter by invoice status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="ISSUED">Issued</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="PAID">Paid</option>
          <option value="REFUNDED">Refunded</option>
        </Select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
        {isLoading ? (
          <TableSkeleton rows={5} />
        ) : !invoices || invoices.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title="No invoices found"
            description="Issued consultation and diagnostic invoices will appear here."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Invoice No</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead>Status</TableHead>
                {(canCollect || canRefund) && (
                  <TableHead className="text-right print:hidden">
                    Actions
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((inv) => {
                const outstanding = calcOutstanding(
                  inv.totalAmount,
                  inv.paidAmount,
                );
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs font-medium text-ink">
                      {inv.invoiceNo}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-ink">
                        {inv.patient.fullName}
                      </p>
                      <p className="font-mono text-xs text-ink-secondary">
                        {inv.patient.mrn} · {inv.branch.code}
                      </p>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {new Date(inv.createdAt).toISOString().slice(0, 10)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-ink">
                      {inv.currency} {inv.totalAmount}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-ink-secondary">
                      {inv.currency} {inv.paidAmount}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-medium text-ink">
                      {inv.currency} {outstanding}
                    </TableCell>
                    <TableCell>
                      <Badge
                        dot
                        variant={
                          inv.status === 'PAID'
                            ? 'sage'
                            : inv.status === 'PARTIALLY_PAID'
                              ? 'warning'
                              : inv.status === 'REFUNDED' || inv.status === 'VOID'
                                ? 'danger'
                                : 'neutral'
                        }
                      >
                        {formatStatusLabel(inv.status)}
                      </Badge>
                    </TableCell>
                    {(canCollect || canRefund) && (
                      <TableCell className="text-right print:hidden">
                        <div className="inline-flex items-center gap-1">
                          {canCollect &&
                            inv.status !== 'PAID' &&
                            inv.status !== 'REFUNDED' &&
                            inv.status !== 'VOID' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setPayAmount(outstanding);
                                  setSelectedInvoice(inv);
                                }}
                              >
                                Collect
                              </Button>
                            )}
                          {canRefund &&
                            Number(inv.paidAmount) >
                              Number(inv.refundedAmount) && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setRefundTarget(inv)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Refund
                              </Button>
                            )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog
        open={Boolean(selectedInvoice)}
        onOpenChange={(open) => !open && setSelectedInvoice(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Collect Payment · {selectedInvoice?.invoiceNo}
            </DialogTitle>
            <DialogDescription>
              Protected by idempotency keys to prevent duplicate charges.
            </DialogDescription>
          </DialogHeader>
          {payError && (
            <div className="mb-3 rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2 text-xs text-[#9B2C2C]">
              {payError}
            </div>
          )}
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="pay-amount">Amount (BDT)</Label>
              <Input
                id="pay-amount"
                type="number"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pay-method">Method</Label>
              <Select
                id="pay-method"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
              >
                <option value="CASH">Cash</option>
                <option value="CARD">Card (Simulated)</option>
                <option value="MOBILE_BANKING">
                  Mobile Banking (Simulated)
                </option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setSelectedInvoice(null)}
              >
                Cancel
              </Button>
              <Button
                disabled={!payAmount || payMutation.isPending}
                onClick={() => void payMutation.mutateAsync()}
              >
                {payMutation.isPending ? 'Posting...' : 'Post Payment'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => !open && setRefundTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Process Refund · {refundTarget?.invoiceNo}</DialogTitle>
            <DialogDescription>
              Refunds are bounded to the net paid amount and recorded in the
              audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="ref-amount">Refund Amount (BDT)</Label>
              <Input
                id="ref-amount"
                type="number"
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ref-reason">Reason</Label>
              <Input
                id="ref-reason"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Reason for refund"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setRefundTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={
                  !refundAmount ||
                  refundReason.trim().length < 3 ||
                  refundMutation.isPending
                }
                onClick={() => void refundMutation.mutateAsync()}
              >
                Confirm Refund
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Invoice</DialogTitle>
            <DialogDescription>
              Issue a BDT invoice for consultation, diagnostic, or clinical services.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="inv-patient">Patient</Label>
              <Select
                id="inv-patient"
                value={invPatientId}
                onChange={(e) => setInvPatientId(e.target.value)}
              >
                <option value="">Select patient...</option>
                {(patients ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.mrn})
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="inv-type">Item Type</Label>
                <Select
                  id="inv-type"
                  value={invItemType}
                  onChange={(e) =>
                    setInvItemType(
                      e.target.value as
                        | 'CONSULTATION'
                        | 'DIAGNOSTIC'
                        | 'SERVICE',
                    )
                  }
                >
                  <option value="CONSULTATION">Consultation</option>
                  <option value="DIAGNOSTIC">Diagnostic</option>
                  <option value="SERVICE">Service</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="inv-price">Unit Price (BDT)</Label>
                <Input
                  id="inv-price"
                  type="number"
                  step="0.01"
                  value={invUnitPrice}
                  onChange={(e) => setInvUnitPrice(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="inv-desc">Description</Label>
              <Input
                id="inv-desc"
                value={invDescription}
                onChange={(e) => setInvDescription(e.target.value)}
                placeholder="e.g. Cardiology Consultation - Dr. Tanvir Ahmed"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={
                  !invPatientId ||
                  invDescription.trim().length < 2 ||
                  createInvoiceMutation.isPending
                }
                onClick={() => void createInvoiceMutation.mutateAsync()}
              >
                {createInvoiceMutation.isPending
                  ? 'Creating...'
                  : 'Create Invoice'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
