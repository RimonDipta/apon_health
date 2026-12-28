'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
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
import { apiClient } from '@/lib/api-client';
import { formatDateTimeDhaka } from '@/lib/date';

interface PatientDetail {
  id: string;
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  email: string | null;
  address: string | null;
  bloodGroup: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  isActive: boolean;
  registeredBranch: { code: string; name: string };
}

export default function PatientDetailPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const [tab, setTab] = useState<'appointments' | 'diagnostics' | 'billing'>(
    'appointments',
  );

  const { data: patient, isLoading } = useQuery({
    queryKey: ['patient-detail', patientId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { patient: PatientDetail };
      }>(`/patients/${patientId}`);
      return res.data.data.patient;
    },
  });

  const { data: appointments } = useQuery({
    queryKey: ['patient-appointments', patientId],
    enabled: tab === 'appointments',
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: {
          items: Array<{
            id: string;
            appointmentNo: string;
            startsAt: string;
            status: string;
            doctor: { user: { fullName: string } };
            branch: { code: string };
          }>;
        };
      }>('/appointments', { params: { patientId } });
      return res.data.data.items;
    },
  });

  const { data: orders } = useQuery({
    queryKey: ['patient-diagnostics', patientId],
    enabled: tab === 'diagnostics',
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: {
          orders: Array<{
            id: string;
            orderNo: string;
            status: string;
            createdAt: string;
            branch: { code: string };
          }>;
        };
      }>('/diagnostics/orders', { params: { patientId } });
      return res.data.data.orders;
    },
  });

  const { data: invoices } = useQuery({
    queryKey: ['patient-billing', patientId],
    enabled: tab === 'billing',
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: {
          invoices: Array<{
            id: string;
            invoiceNo: string;
            currency: string;
            totalAmount: string;
            paidAmount: string;
            status: string;
          }>;
        };
      }>('/billing/invoices', { params: { patientId } });
      return res.data.data.invoices;
    },
  });

  if (isLoading || !patient) {
    return <TableSkeleton rows={6} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={patient.fullName}
        description={`MRN ${patient.mrn} · Registered at ${patient.registeredBranch.name}`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/patients">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Directory
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-md border border-border-subtle bg-surface p-4">
          <h2 className="border-b border-border-subtle pb-2 text-[15px] font-semibold text-ink">
            Personal Information
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-ink-secondary">MRN</dt>
              <dd className="mt-0.5 font-mono font-medium text-ink">
                {patient.mrn}
              </dd>
            </div>
            <div>
              <dt className="text-ink-secondary">Date of Birth</dt>
              <dd className="mt-0.5 font-mono text-ink">
                {new Date(patient.dateOfBirth).toISOString().slice(0, 10)}
              </dd>
            </div>
            <div>
              <dt className="text-ink-secondary">Gender</dt>
              <dd className="mt-0.5 text-ink">{patient.gender}</dd>
            </div>
            <div>
              <dt className="text-ink-secondary">Blood Group</dt>
              <dd className="mt-0.5 font-mono text-ink">
                {patient.bloodGroup ?? '—'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-md border border-border-subtle bg-surface p-4">
          <h2 className="border-b border-border-subtle pb-2 text-[15px] font-semibold text-ink">
            Contact Details
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-ink-secondary">Phone</dt>
              <dd className="mt-0.5 font-mono text-ink">{patient.phone}</dd>
            </div>
            <div>
              <dt className="text-ink-secondary">Email</dt>
              <dd className="mt-0.5 text-ink">{patient.email ?? '—'}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink-secondary">Address</dt>
              <dd className="mt-0.5 text-ink">{patient.address ?? '—'}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink-secondary">Emergency Contact</dt>
              <dd className="mt-0.5 text-ink">
                {patient.emergencyContactName
                  ? `${patient.emergencyContactName} (${patient.emergencyContactPhone ?? ''})`
                  : '—'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="space-y-3">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'appointments', label: 'Appointment History' },
            { value: 'diagnostics', label: 'Diagnostic History' },
            { value: 'billing', label: 'Billing History' },
          ]}
        />

        <div className="overflow-hidden rounded-md border border-border-subtle bg-surface">
          {tab === 'appointments' && (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Appointment No</TableHead>
                  <TableHead>Doctor</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Date & Time</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!appointments || appointments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-ink-secondary">
                      No appointments recorded.
                    </TableCell>
                  </TableRow>
                ) : (
                  appointments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono text-xs">{a.appointmentNo}</TableCell>
                      <TableCell>{a.doctor.user.fullName}</TableCell>
                      <TableCell className="font-mono text-xs">{a.branch.code}</TableCell>
                      <TableCell className="font-mono text-xs text-ink-secondary">
                        {formatDateTimeDhaka(a.startsAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{a.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}

          {tab === 'diagnostics' && (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Order No</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!orders || orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-xs text-ink-secondary">
                      No diagnostic orders recorded.
                    </TableCell>
                  </TableRow>
                ) : (
                  orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono text-xs">{o.orderNo}</TableCell>
                      <TableCell className="font-mono text-xs">{o.branch.code}</TableCell>
                      <TableCell className="font-mono text-xs text-ink-secondary">
                        {new Date(o.createdAt).toISOString().slice(0, 10)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="sage">{o.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}

          {tab === 'billing' && (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Invoice No</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!invoices || invoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-xs text-ink-secondary">
                      No invoices recorded.
                    </TableCell>
                  </TableRow>
                ) : (
                  invoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono text-xs">{inv.invoiceNo}</TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {inv.currency} {inv.totalAmount}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {inv.currency} {inv.paidAmount}
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{inv.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>
    </div>
  );
}
