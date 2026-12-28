'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useState } from 'react';
import { CreditCard, Printer } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient } from '@/lib/api-client';

interface InvoiceRecord {
  id: string;
  invoiceNo: string;
  currency: string;
  status: string;
  totalAmount: string;
  paidAmount: string;
  refundedAmount: string;
  branch: { code: string; name: string };
  patient: { mrn: string; fullName: string };
  items: Array<{ id: string; description: string; quantity: number; lineTotal: string }>;
  payments: Array<{ id: string; paymentNo: string; amount: string; method: string; paidAt: string }>;
}

export default function BillingPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(
    null,
  );
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payError, setPayError] = useState<string | null>(null);

  const canCollect =
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'BRANCH_ADMIN' ||
    user?.role === 'RECEPTIONIST';

  const { data: invoices, isLoading } = useQuery({
    queryKey: ['invoices'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { invoices: InvoiceRecord[] };
      }>('/billing/invoices');
      return res.data.data.invoices;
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            Billing & Financial Ledger
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Server-verified BDT invoices, partial payments, and auditable
            refunds.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => window.print()}
          className="print:hidden"
        >
          <Printer className="h-3.5 w-3.5" />
          Print View
        </Button>
      </div>

      {selectedInvoice && canCollect && (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-forest" />
              Collect Payment · {selectedInvoice.invoiceNo}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {payError && (
              <div className="rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2 text-xs text-[#9B2C2C]">
                {payError}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="pay-amount">Amount (BDT)</Label>
                <Input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pay-method">Method</Label>
                <select
                  id="pay-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-ink"
                >
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card (Simulated)</option>
                  <option value="MOBILE_BANKING">
                    Mobile Banking (Simulated)
                  </option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
              <div className="flex items-end gap-2">
                <Button
                  size="sm"
                  disabled={!payAmount || payMutation.isPending}
                  onClick={() => void payMutation.mutateAsync()}
                >
                  {payMutation.isPending ? 'Posting...' : 'Post Payment'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedInvoice(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="p-5 text-xs text-ink-secondary">
              Loading invoices...
            </p>
          ) : !invoices || invoices.length === 0 ? (
            <p className="p-5 text-xs text-ink-secondary">
              No invoices recorded.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-muted/50 text-xs font-medium text-ink-secondary">
                    <th className="px-5 py-2.5">Invoice No</th>
                    <th className="px-5 py-2.5">Patient</th>
                    <th className="px-5 py-2.5 text-right">Total</th>
                    <th className="px-5 py-2.5 text-right">Paid</th>
                    <th className="px-5 py-2.5">Status</th>
                    {canCollect && (
                      <th className="px-5 py-2.5 text-right print:hidden">
                        Action
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-ink">
                        {inv.invoiceNo}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink">
                        {inv.patient.fullName}{' '}
                        <span className="font-mono text-[11px] text-ink-secondary">
                          ({inv.patient.mrn})
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-ink">
                        {inv.currency} {inv.totalAmount}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-ink-secondary">
                        {inv.currency} {inv.paidAmount}
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          variant={
                            inv.status === 'PAID'
                              ? 'sage'
                              : inv.status === 'PARTIALLY_PAID'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {inv.status}
                        </Badge>
                      </td>
                      {canCollect && (
                        <td className="px-5 py-3 text-right print:hidden">
                          {inv.status !== 'PAID' &&
                            inv.status !== 'REFUNDED' &&
                            inv.status !== 'VOID' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedInvoice(inv)}
                              >
                                Collect
                              </Button>
                            )}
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
