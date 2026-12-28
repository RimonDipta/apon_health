'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Search, Stethoscope } from 'lucide-react';
import { useBranchFilter } from '@/components/providers/BranchProvider';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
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
  const { selectedBranchId } = useBranchFilter();
  const [specialtySearch, setSpecialtySearch] = useState('');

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

      <div className="overflow-hidden rounded-md border border-border-subtle bg-surface">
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
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
