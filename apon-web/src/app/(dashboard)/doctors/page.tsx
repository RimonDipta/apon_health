'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useState } from 'react';
import { CalendarPlus, Search, Stethoscope } from 'lucide-react';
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

interface DoctorItem {
  id: string;
  bmdcRegNo: string;
  specialization: string;
  qualification: string;
  defaultConsultationFee: string;
  isActive: boolean;
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
  branchSchedules: Array<{
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    roomNumber: string | null;
    consultationFee: string;
    branch: { id: string; code: string; name: string };
  }>;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function DoctorsPage() {
  const { user } = useAuth();
  const { selectedBranchId, branches } = useBranchFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [specialtySearch, setSpecialtySearch] = useState('');
  const [scheduleDoctor, setScheduleDoctor] = useState<DoctorItem | null>(null);
  const [scheduleBranchId, setScheduleBranchId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState('2');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('13:00');
  const [consultationFee, setConsultationFee] = useState('1200');
  const [roomNumber, setRoomNumber] = useState('Room 204');

  const canManageSchedules =
    user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';

  const addScheduleMutation = useMutation({
    mutationFn: async () => {
      if (!scheduleDoctor) return;
      return apiClient.post(`/doctors/${scheduleDoctor.id}/schedules`, {
        branchId: scheduleBranchId,
        dayOfWeek: Number(dayOfWeek),
        startTime,
        endTime,
        slotDurationMinutes: 15,
        consultationFee: Number(consultationFee),
        roomNumber: roomNumber || undefined,
      });
    },
    onSuccess: () => {
      setScheduleDoctor(null);
      toast({ variant: 'success', title: 'Schedule added' });
      void queryClient.invalidateQueries({ queryKey: ['doctors'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Failed to add schedule';
        toast({ variant: 'error', title: msg });
      }
    },
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['doctors', selectedBranchId, specialtySearch],
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { doctors: DoctorItem[] };
      }>('/doctors', {
        params: {
          ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
          ...(specialtySearch ? { specialization: specialtySearch } : {}),
        },
      });
      return response.data.data.doctors;
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Doctors"
        description="Multi-branch physician directory, specializations, fees, and weekly rosters."
      />

      <div className="relative w-full sm:w-80">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink-secondary" />
        <Input
          value={specialtySearch}
          onChange={(e) => setSpecialtySearch(e.target.value)}
          placeholder="Filter by specialty (e.g. Medicine)..."
          className="pl-8"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
        {isLoading ? (
          <TableSkeleton rows={5} />
        ) : isError ? (
          <div className="p-6 text-xs text-[#9B2C2C]">
            Unable to load doctor directory.
          </div>
        ) : !data || data.length === 0 ? (
          <EmptyState
            icon={Stethoscope}
            title="No doctors found"
            description="No active physicians match the current branch or specialty filter."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Physician</TableHead>
                <TableHead>Specialty</TableHead>
                <TableHead>BMDC Reg</TableHead>
                <TableHead>Weekly Branch Schedule</TableHead>
                <TableHead className="text-right">Fee</TableHead>
                <TableHead>Status</TableHead>
                {canManageSchedules && (
                  <TableHead className="text-right">Actions</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((doctor) => (
                <TableRow key={doctor.id}>
                  <TableCell>
                    <p className="font-medium text-ink">
                      {doctor.user.fullName}
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      {doctor.qualification}
                    </p>
                  </TableCell>
                  <TableCell className="text-ink">
                    {doctor.specialization}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink-secondary">
                    {doctor.bmdcRegNo}
                  </TableCell>
                  <TableCell>
                    {doctor.branchSchedules.length === 0 ? (
                      <span className="text-xs text-ink-secondary">
                        Unscheduled
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {doctor.branchSchedules.map((sch) => (
                          <span
                            key={sch.id}
                            className="inline-flex items-center gap-1 rounded-sm border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink"
                          >
                            {DAY_NAMES[sch.dayOfWeek]} {sch.startTime}–
                            {sch.endTime} ({sch.branch.code})
                          </span>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-ink">
                    BDT {doctor.defaultConsultationFee}
                  </TableCell>
                  <TableCell>
                    <Badge dot variant={doctor.isActive ? 'sage' : 'neutral'}>
                      {doctor.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  {canManageSchedules && (
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setScheduleDoctor(doctor);
                          setScheduleBranchId(
                            selectedBranchId || branches[0]?.id || '',
                          );
                          setConsultationFee(doctor.defaultConsultationFee);
                        }}
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Add Schedule
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog
        open={Boolean(scheduleDoctor)}
        onOpenChange={(open) => !open && setScheduleDoctor(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Add Schedule — {scheduleDoctor?.user.fullName}
            </DialogTitle>
            <DialogDescription>
              Assign a weekly branch consultation shift (15-minute slots).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="sch-branch">Branch</Label>
                <Select
                  id="sch-branch"
                  value={scheduleBranchId}
                  onChange={(e) => setScheduleBranchId(e.target.value)}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="sch-day">Day of Week</Label>
                <Select
                  id="sch-day"
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value)}
                >
                  {DAY_NAMES.map((name, idx) => (
                    <option key={name} value={String(idx)}>
                      {name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="sch-start">Start Time</Label>
                <Input
                  id="sch-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sch-end">End Time</Label>
                <Input
                  id="sch-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="sch-fee">Fee (BDT)</Label>
                <Input
                  id="sch-fee"
                  type="number"
                  value={consultationFee}
                  onChange={(e) => setConsultationFee(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sch-room">Room</Label>
                <Input
                  id="sch-room"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setScheduleDoctor(null)}>
                Cancel
              </Button>
              <Button
                disabled={!scheduleBranchId || addScheduleMutation.isPending}
                onClick={() => void addScheduleMutation.mutateAsync()}
              >
                {addScheduleMutation.isPending ? 'Saving...' : 'Save Schedule'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
