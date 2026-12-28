'use client';

import { useQuery } from '@tanstack/react-query';
import { Calendar, Stethoscope } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  const { data, isLoading, isError } = useQuery({
    queryKey: ['doctors'],
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { doctors: DoctorItem[] };
      }>('/doctors');
      return response.data.data.doctors;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-ink">
          Doctor Directory & Multi-Branch Schedules
        </h1>
        <p className="mt-0.5 text-sm text-ink-secondary">
          Physician profiles, qualifications, consultation fees, and branch
          rosters.
        </p>
      </div>

      {isLoading ? (
        <p className="text-xs text-ink-secondary">Loading doctor directory...</p>
      ) : isError ? (
        <p className="text-xs text-[#9B2C2C]">
          Unable to load doctors. Verify backend connection.
        </p>
      ) : !data || data.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-xs text-ink-secondary">
            No doctors found for your authorized branches.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((doctor) => (
            <Card key={doctor.id}>
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div className="flex items-start gap-3">
                  <div className="rounded-md bg-sage p-2 text-forest">
                    <Stethoscope className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle>{doctor.user.fullName}</CardTitle>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {doctor.specialization} · {doctor.qualification}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-ink-secondary">
                      {doctor.bmdcRegNo}
                    </p>
                  </div>
                </div>
                <Badge variant={doctor.isActive ? 'sage' : 'neutral'}>
                  {doctor.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">Base Fee</span>
                  <span className="font-mono font-medium text-ink">
                    BDT {doctor.defaultConsultationFee}
                  </span>
                </div>
                <div className="border-t border-border-subtle pt-3">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
                    <Calendar className="h-3.5 w-3.5" />
                    Weekly Branch Schedules
                  </p>
                  {doctor.branchSchedules.length === 0 ? (
                    <p className="text-xs text-ink-secondary">
                      No active schedules configured.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {doctor.branchSchedules.map((sch) => (
                        <li
                          key={sch.id}
                          className="flex items-center justify-between rounded-sm bg-canvas px-2.5 py-1.5"
                        >
                          <span className="font-medium text-ink">
                            {DAY_NAMES[sch.dayOfWeek]} · {sch.startTime}–
                            {sch.endTime}
                          </span>
                          <span className="font-mono text-[11px] text-ink-secondary">
                            {sch.branch.code}
                            {sch.roomNumber ? ` · ${sch.roomNumber}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
