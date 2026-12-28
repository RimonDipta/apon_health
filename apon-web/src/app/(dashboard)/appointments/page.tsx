'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import Link from 'next/link';
import { useState } from 'react';
import {
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import { InitialsAvatar } from '@/components/ui/avatar-initials';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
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
import { formatDateTimeDhaka, formatTimeDhaka } from '@/lib/date';
import { formatStatusLabel } from '@/lib/format';

interface AppointmentRecord {
  id: string;
  appointmentNo: string;
  startsAt: string;
  endsAt: string;
  status: string;
  requiresAttention: boolean;
  reason: string | null;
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

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function AppointmentsPage() {
  const { user } = useAuth();
  const { branches, selectedBranchId } = useBranchFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<'list' | 'schedule'>('list');
  const [filterDate, setFilterDate] = useState('');
  const [filterDoctorId, setFilterDoctorId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [page, setPage] = useState(1);

  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookBranchId, setBookBranchId] = useState(
    selectedBranchId || user?.primaryBranch?.id || '',
  );
  const [bookDoctorId, setBookDoctorId] = useState('');
  const [bookPatientId, setBookPatientId] = useState('');
  const [bookDate, setBookDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedSlot, setSelectedSlot] = useState<SlotOption | null>(null);
  const [reason, setReason] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<AppointmentRecord | null>(
    null,
  );
  const [cancelReason, setCancelReason] = useState('');

  const { data: appointmentsData, isLoading } = useQuery({
    queryKey: [
      'appointments',
      selectedBranchId,
      filterDate,
      filterDoctorId,
      filterStatus,
      page,
    ],
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { items: AppointmentRecord[]; total: number };
      }>('/appointments', {
        params: {
          ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
          ...(filterDate ? { date: filterDate } : {}),
          ...(filterDoctorId ? { doctorId: filterDoctorId } : {}),
          ...(filterStatus ? { status: filterStatus } : {}),
          page,
          limit: 20,
        },
      });
      return response.data.data;
    },
  });

  const { data: doctors } = useQuery({
    queryKey: ['doctors-filter'],
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: {
          doctors: Array<{
            id: string;
            user: { fullName: string };
            specialization: string;
          }>;
        };
      }>('/doctors');
      return response.data.data.doctors;
    },
  });

  const { data: patients } = useQuery({
    queryKey: ['patients', 'selector'],
    enabled: bookingOpen,
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { items: Array<{ id: string; mrn: string; fullName: string }> };
      }>('/patients');
      return response.data.data.items;
    },
  });

  const { data: slots } = useQuery({
    queryKey: ['doctor-slots', bookDoctorId, bookBranchId, bookDate],
    enabled: Boolean(bookingOpen && bookDoctorId && bookBranchId && bookDate),
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { slots: SlotOption[] };
      }>(`/doctors/${bookDoctorId}/slots`, {
        params: { branchId: bookBranchId, date: bookDate },
      });
      return response.data.data.slots;
    },
  });

  const bookMutation = useMutation({
    mutationFn: async () => {
      if (!selectedSlot) throw new Error('Select a slot');
      return apiClient.post('/appointments', {
        branchId: bookBranchId,
        patientId: bookPatientId,
        doctorId: bookDoctorId,
        startsAt: selectedSlot.startsAt,
        endsAt: selectedSlot.endsAt,
        reason: reason || undefined,
      });
    },
    onSuccess: () => {
      setBookingError(null);
      setBookingOpen(false);
      setSelectedSlot(null);
      setReason('');
      toast({
        variant: 'success',
        title: 'Appointment booked',
        description: 'Slot reserved and notification dispatched.',
      });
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

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!cancelTarget) return;
      return apiClient.post(`/appointments/${cancelTarget.id}/cancel`, {
        reason: cancelReason,
      });
    },
    onSuccess: () => {
      setCancelTarget(null);
      setCancelReason('');
      toast({ variant: 'info', title: 'Appointment cancelled' });
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });

  const checkInMutation = useMutation({
    mutationFn: async (apt: AppointmentRecord) => {
      return apiClient.post('/queue/check-in', {
        branchId: apt.branch.id,
        patientId: apt.patient.id,
        doctorId: apt.doctor.id,
        appointmentId: apt.id,
        departmentCode: 'GENERAL',
      });
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Checked into queue',
        description: 'Queue serial token generated.',
      });
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Check-in failed';
        toast({ variant: 'error', title: msg });
      }
    },
  });

  const completeMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiClient.patch(`/appointments/${id}/status`, {
        status: 'COMPLETED',
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Appointment marked completed' });
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Appointments"
        description="Transaction-safe scheduling across branches, physicians, and Asia/Dhaka slots."
        actions={
          <>
            <Tabs
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'list', label: 'List' },
                { value: 'schedule', label: 'Day View' },
              ]}
            />
            <Button
              size="sm"
              onClick={() => {
                setBookBranchId(
                  selectedBranchId ||
                    user?.primaryBranch?.id ||
                    branches[0]?.id ||
                    '',
                );
                setBookingOpen(true);
              }}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Book Appointment
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const base = filterDate || new Date().toISOString().slice(0, 10);
              setFilterDate(shiftDate(base, -1));
            }}
            aria-label="Previous day"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <Input
            type="date"
            aria-label="Filter by date"
            value={filterDate}
            onChange={(e) => {
              setFilterDate(e.target.value);
              setPage(1);
            }}
            className="w-40"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const base = filterDate || new Date().toISOString().slice(0, 10);
              setFilterDate(shiftDate(base, 1));
            }}
            aria-label="Next day"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
          {filterDate && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilterDate('')}
            >
              Clear date
            </Button>
          )}
        </div>

        <div className="w-52">
          <Select
            aria-label="Filter by doctor"
            value={filterDoctorId}
            onChange={(e) => {
              setFilterDoctorId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Doctors</option>
            {doctors?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.user.fullName}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { value: '', label: 'All' },
            { value: 'CONFIRMED', label: 'Confirmed' },
            { value: 'WAITING', label: 'Waiting' },
            { value: 'IN_CONSULTATION', label: 'In Consultation' },
            { value: 'COMPLETED', label: 'Completed' },
            { value: 'CANCELLED', label: 'Cancelled' },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => {
                setFilterStatus(opt.value);
                setPage(1);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                filterStatus === opt.value
                  ? 'bg-forest text-white'
                  : 'border border-border-subtle bg-surface text-ink-secondary hover:bg-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
        {isLoading ? (
          <TableSkeleton rows={6} />
        ) : !appointmentsData || appointmentsData.items.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No appointments found"
            description="No bookings match the current branch, date, or status filters."
          />
        ) : viewMode === 'list' ? (
          <>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Appointment No</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Doctor</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Schedule</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointmentsData.items.map((apt) => (
                  <TableRow key={apt.id}>
                    <TableCell className="font-mono text-xs font-medium text-ink">
                      {apt.appointmentNo}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <InitialsAvatar name={apt.patient.fullName} />
                        <div>
                          <Link
                            href={`/patients/${apt.patient.id}`}
                            className="font-medium text-ink hover:text-forest hover:underline"
                          >
                            {apt.patient.fullName}
                          </Link>
                          <p className="font-mono text-xs text-ink-secondary">
                            {apt.patient.mrn}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-ink-secondary">
                      {apt.doctor.user.fullName}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {apt.branch.code}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {formatDateTimeDhaka(apt.startsAt)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        dot
                        variant={
                          apt.requiresAttention
                            ? 'warning'
                            : apt.status === 'CONFIRMED' ||
                                apt.status === 'COMPLETED'
                              ? 'sage'
                              : apt.status === 'CANCELLED' ||
                                  apt.status === 'NO_SHOW'
                                ? 'danger'
                                : 'neutral'
                        }
                      >
                        {apt.requiresAttention
                          ? `${formatStatusLabel(apt.status)} · Attention`
                          : formatStatusLabel(apt.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {user?.role !== 'PATIENT' &&
                          ['REQUESTED', 'SCHEDULED', 'CONFIRMED'].includes(
                            apt.status,
                          ) && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={checkInMutation.isPending}
                              onClick={() => void checkInMutation.mutateAsync(apt)}
                            >
                              <UserCheck className="h-3.5 w-3.5 text-forest" />
                              Check In
                            </Button>
                          )}
                        {user?.role !== 'PATIENT' &&
                          [
                            'CHECKED_IN',
                            'WAITING',
                            'IN_CONSULTATION',
                          ].includes(apt.status) && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={completeMutation.isPending}
                              onClick={() =>
                                void completeMutation.mutateAsync(apt.id)
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-forest" />
                              Complete
                            </Button>
                          )}
                        {[
                          'REQUESTED',
                          'SCHEDULED',
                          'CONFIRMED',
                          'CHECKED_IN',
                          'WAITING',
                          'IN_CONSULTATION',
                        ].includes(apt.status) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="More appointment actions"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                              {user?.role !== 'PATIENT' &&
                                [
                                  'CONFIRMED',
                                  'CHECKED_IN',
                                  'WAITING',
                                  'IN_CONSULTATION',
                                ].includes(apt.status) && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      void completeMutation.mutateAsync(apt.id)
                                    }
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-forest" />
                                    Mark Completed
                                  </DropdownMenuItem>
                                )}
                              {['REQUESTED', 'SCHEDULED', 'CONFIRMED'].includes(
                                apt.status,
                              ) && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-[#9B2C2C] focus:bg-[#FDF2F2]"
                                    onClick={() => setCancelTarget(apt)}
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Cancel Appointment
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={page}
              limit={20}
              total={appointmentsData.total}
              onPageChange={setPage}
            />
          </>
        ) : (
          <div className="divide-y divide-border-subtle">
            {['09', '10', '11', '12', '13', '14', '15', '16', '17', '18'].map(
              (hour) => {
                const hourItems = appointmentsData.items.filter((apt) =>
                  formatTimeDhaka(apt.startsAt).startsWith(`${hour}:`),
                );
                return (
                  <div
                    key={hour}
                    className="grid grid-cols-12 items-stretch text-xs"
                  >
                    <div className="col-span-2 border-r border-border-subtle bg-canvas px-4 py-3 font-mono text-ink-secondary sm:col-span-1">
                      {hour}:00
                    </div>
                    <div className="col-span-10 flex flex-wrap items-center gap-2 px-4 py-2.5 sm:col-span-11">
                      {hourItems.length === 0 ? (
                        <span className="text-[11px] text-ink-secondary/50">
                          —
                        </span>
                      ) : (
                        hourItems.map((apt) => (
                          <div
                            key={apt.id}
                            className="flex items-center gap-3 rounded-md border border-forest/25 border-l-2 border-l-forest bg-sage/40 px-3 py-2"
                          >
                            <div>
                              <p className="font-mono text-[11px] font-semibold text-forest">
                                {formatTimeDhaka(apt.startsAt)} –{' '}
                                {formatTimeDhaka(apt.endsAt)}
                              </p>
                              <p className="font-medium text-ink">
                                {apt.patient.fullName}
                              </p>
                              <p className="text-[11px] text-ink-secondary">
                                {apt.doctor.user.fullName} · {apt.branch.code}
                              </p>
                            </div>
                            <Badge
                              dot
                              variant={
                                apt.status === 'CONFIRMED' ? 'sage' : 'neutral'
                              }
                            >
                              {apt.status}
                            </Badge>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              },
            )}
          </div>
        )}
      </div>

      <Dialog open={bookingOpen} onOpenChange={setBookingOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Book Appointment</DialogTitle>
            <DialogDescription>
              Slots are validated server-side against schedules, breaks, and
              PostgreSQL overlap constraints.
            </DialogDescription>
          </DialogHeader>
          {bookingError && (
            <div className="mb-3 rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2 text-xs text-[#9B2C2C]">
              {bookingError}
            </div>
          )}
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="apt-branch">Branch</Label>
                <Select
                  id="apt-branch"
                  value={bookBranchId}
                  onChange={(e) => setBookBranchId(e.target.value)}
                >
                  <option value="">Select branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="apt-date">Date (Asia/Dhaka)</Label>
                <Input
                  id="apt-date"
                  type="date"
                  value={bookDate}
                  onChange={(e) => setBookDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="apt-patient">Patient</Label>
                <Select
                  id="apt-patient"
                  value={bookPatientId}
                  onChange={(e) => setBookPatientId(e.target.value)}
                >
                  <option value="">Select patient</option>
                  {patients?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.mrn} — {p.fullName}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="apt-doctor">Doctor</Label>
                <Select
                  id="apt-doctor"
                  value={bookDoctorId}
                  onChange={(e) => setBookDoctorId(e.target.value)}
                >
                  <option value="">Select doctor</option>
                  {doctors?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.user.fullName} ({d.specialization})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {slots && (
              <div className="space-y-1.5">
                <Label>Available Slots</Label>
                {slots.length === 0 ? (
                  <p className="text-xs text-ink-secondary">
                    No active schedule slots on this date.
                  </p>
                ) : (
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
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
                              ? 'border-forest bg-sage font-medium text-forest'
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

            <div className="space-y-1">
              <Label htmlFor="apt-reason">Reason (Optional)</Label>
              <Input
                id="apt-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Consultation reason"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setBookingOpen(false)}>
                Close
              </Button>
              <Button
                disabled={
                  !selectedSlot || !bookPatientId || bookMutation.isPending
                }
                onClick={() => void bookMutation.mutateAsync()}
              >
                {bookMutation.isPending ? 'Booking...' : 'Confirm Booking'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Appointment</DialogTitle>
            <DialogDescription>
              Cancel {cancelTarget?.appointmentNo} for{' '}
              {cancelTarget?.patient.fullName}. This preserves history and
              notifies the patient.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="cancel-reason">Cancellation Reason</Label>
              <Input
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Patient requested cancellation"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelTarget(null)}>
                Keep Appointment
              </Button>
              <Button
                variant="destructive"
                disabled={cancelReason.trim().length < 3 || cancelMutation.isPending}
                onClick={() => void cancelMutation.mutateAsync()}
              >
                Confirm Cancellation
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
