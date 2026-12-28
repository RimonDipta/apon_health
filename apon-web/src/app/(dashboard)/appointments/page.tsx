'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient } from '@/lib/api-client';

interface AppointmentRecord {
  id: string;
  appointmentNo: string;
  startsAt: string;
  endsAt: string;
  status: string;
  requiresAttention: boolean;
  branch: { id: string; code: string; name: string };
  patient: { id: string; mrn: string; fullName: string };
  doctor: { id: string; specialization: string; user: { fullName: string } };
}

interface SlotOption {
  startsAt: string;
  endsAt: string;
  localTime: string;
  available: boolean;
}

export default function AppointmentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showBooking, setShowBooking] = useState(false);
  const [branchId, setBranchId] = useState(user?.primaryBranch?.id ?? '');
  const [doctorId, setDoctorId] = useState('');
  const [patientId, setPatientId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedSlot, setSelectedSlot] = useState<SlotOption | null>(null);
  const [reason, setReason] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);

  const { data: appointmentsData, isLoading } = useQuery({
    queryKey: ['appointments'],
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { items: AppointmentRecord[]; total: number };
      }>('/appointments');
      return response.data.data;
    },
  });

  const { data: doctors } = useQuery({
    queryKey: ['doctors'],
    enabled: showBooking,
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: {
          doctors: Array<{ id: string; user: { fullName: string }; specialization: string }>;
        };
      }>('/doctors');
      return response.data.data.doctors;
    },
  });

  const { data: patients } = useQuery({
    queryKey: ['patients', 'selector'],
    enabled: showBooking,
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { items: Array<{ id: string; mrn: string; fullName: string }> };
      }>('/patients');
      return response.data.data.items;
    },
  });

  const { data: slots } = useQuery({
    queryKey: ['doctor-slots', doctorId, branchId, date],
    enabled: Boolean(showBooking && doctorId && branchId && date),
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { slots: SlotOption[] };
      }>(`/doctors/${doctorId}/slots`, { params: { branchId, date } });
      return response.data.data.slots;
    },
  });

  const bookMutation = useMutation({
    mutationFn: async () => {
      if (!selectedSlot) throw new Error('Select a slot');
      return apiClient.post('/appointments', {
        branchId,
        patientId,
        doctorId,
        startsAt: selectedSlot.startsAt,
        endsAt: selectedSlot.endsAt,
        reason: reason || undefined,
      });
    },
    onSuccess: () => {
      setBookingError(null);
      setShowBooking(false);
      setSelectedSlot(null);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Booking failed';
        setBookingError(msg);
      }
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            Appointments
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Transaction-safe slot scheduling across branches and clinicians.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowBooking((v) => !v)}>
          <CalendarPlus className="h-4 w-4" />
          {showBooking ? 'Close Booking' : 'Book Appointment'}
        </Button>
      </div>

      {showBooking && (
        <Card>
          <CardHeader>
            <CardTitle>New Appointment Booking</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {bookingError && (
              <div className="rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2 text-xs text-[#9B2C2C]">
                {bookingError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="apt-branch">Branch</Label>
                <select
                  id="apt-branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-ink"
                >
                  <option value="">Select branch</option>
                  {user?.allowedBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="apt-patient">Patient</Label>
                <select
                  id="apt-patient"
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-ink"
                >
                  <option value="">Select patient</option>
                  {patients?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.mrn} — {p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="apt-doctor">Doctor</Label>
                <select
                  id="apt-doctor"
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-ink"
                >
                  <option value="">Select doctor</option>
                  {doctors?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.user.fullName} ({d.specialization})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="apt-date">Date (Asia/Dhaka)</Label>
                <Input
                  id="apt-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>

            {slots && (
              <div className="space-y-2">
                <Label>Available Slots</Label>
                {slots.length === 0 ? (
                  <p className="text-xs text-ink-secondary">
                    No active schedule slots on this date.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {slots.map((slot) => (
                      <button
                        key={slot.startsAt}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-sm border px-2.5 py-1 font-mono text-xs ${
                          !slot.available
                            ? 'cursor-not-allowed border-border-subtle bg-muted text-ink-secondary/50 line-through'
                            : selectedSlot?.startsAt === slot.startsAt
                              ? 'border-forest bg-sage text-forest font-medium'
                              : 'border-border-subtle bg-surface text-ink hover:border-forest/50'
                        }`}
                      >
                        {slot.localTime}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-full max-w-md space-y-1">
                <Label htmlFor="apt-reason">Reason (Optional)</Label>
                <Input
                  id="apt-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Consultation reason"
                />
              </div>
              <Button
                size="sm"
                disabled={!selectedSlot || !patientId || bookMutation.isPending}
                onClick={() => void bookMutation.mutateAsync()}
              >
                {bookMutation.isPending ? 'Booking...' : 'Confirm Booking'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            Appointment Directory{' '}
            {appointmentsData ? `(${appointmentsData.total})` : ''}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="p-5 text-xs text-ink-secondary">
              Loading appointments...
            </p>
          ) : !appointmentsData || appointmentsData.items.length === 0 ? (
            <p className="p-5 text-xs text-ink-secondary">
              No appointments found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-muted/50 text-xs font-medium text-ink-secondary">
                    <th className="px-5 py-2.5">Appointment No</th>
                    <th className="px-5 py-2.5">Patient</th>
                    <th className="px-5 py-2.5">Doctor</th>
                    <th className="px-5 py-2.5">Branch</th>
                    <th className="px-5 py-2.5">Time (UTC)</th>
                    <th className="px-5 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {appointmentsData.items.map((apt) => (
                    <tr key={apt.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-ink">
                        {apt.appointmentNo}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink">
                        {apt.patient.fullName}{' '}
                        <span className="font-mono text-[11px] text-ink-secondary">
                          ({apt.patient.mrn})
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs text-ink-secondary">
                        {apt.doctor.user.fullName}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {apt.branch.code}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {new Date(apt.startsAt).toISOString().slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          variant={
                            apt.requiresAttention
                              ? 'warning'
                              : apt.status === 'CONFIRMED'
                                ? 'sage'
                                : 'neutral'
                          }
                        >
                          {apt.requiresAttention
                            ? `${apt.status} · Attention`
                            : apt.status}
                        </Badge>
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
