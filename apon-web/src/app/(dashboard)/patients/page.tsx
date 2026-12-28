'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import Link from 'next/link';
import { useState } from 'react';
import { Plus, Search, Users } from 'lucide-react';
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
import { useToast } from '@/components/ui/toast';
import { apiClient } from '@/lib/api-client';

interface PatientRecord {
  id: string;
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  email: string | null;
  bloodGroup: string | null;
  isActive: boolean;
  createdAt: string;
  registeredBranch: { id: string; code: string; name: string };
}

export default function PatientsPage() {
  const { user } = useAuth();
  const { selectedBranchId } = useBranchFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    fullName: '',
    dateOfBirth: '',
    gender: 'MALE',
    phone: '',
    email: '',
    bloodGroup: '',
    address: '',
  });

  const canCreate = user?.permissions.includes('patients:create') ?? false;
  const limit = 20;

  const { data, isLoading, isError } = useQuery({
    queryKey: ['patients', search, selectedBranchId, page],
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { items: PatientRecord[]; total: number; page: number; limit: number };
      }>('/patients', {
        params: {
          ...(search ? { search } : {}),
          ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
          page,
          limit,
        },
      });
      return response.data.data;
    },
  });

  const registerMutation = useMutation({
    mutationFn: async () => {
      const response = await apiClient.post('/patients', {
        ...formState,
        ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
      });
      return response.data;
    },
    onSuccess: () => {
      setFormError(null);
      setDialogOpen(false);
      setFormState({
        fullName: '',
        dateOfBirth: '',
        gender: 'MALE',
        phone: '',
        email: '',
        bloodGroup: '',
        address: '',
      });
      toast({
        variant: 'success',
        title: 'Patient registered',
        description: 'Centralized MRN created and linked to branch.',
      });
      void queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Failed to register patient';
        setFormError(msg);
      }
    },
  });

  const filteredItems =
    data?.items.filter((p) =>
      genderFilter === 'ALL' ? true : p.gender === genderFilter,
    ) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Patients"
        description="Centralized multi-branch patient directory and medical record identities."
        actions={
          canCreate && (
            <Button size="sm" onClick={() => setDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Patient
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink-secondary" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by MRN, name, or phone..."
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { value: 'ALL', label: 'All' },
            { value: 'MALE', label: 'Male' },
            { value: 'FEMALE', label: 'Female' },
            { value: 'OTHER', label: 'Other' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setGenderFilter(opt.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                genderFilter === opt.value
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
        ) : isError ? (
          <div className="p-6 text-xs text-[#9B2C2C]">
            Unable to load patient directory. Verify backend connectivity.
          </div>
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No patients found"
            description="Adjust your search query or register a new patient."
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Patient ID</TableHead>
                  <TableHead>Patient Name</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Origin Branch</TableHead>
                  <TableHead>Registered</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Profile</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((patient) => (
                  <TableRow key={patient.id}>
                    <TableCell className="font-mono text-xs font-medium text-ink">
                      {patient.mrn}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <InitialsAvatar name={patient.fullName} />
                        <div>
                          <Link
                            href={`/patients/${patient.id}`}
                            className="font-medium text-ink hover:text-forest hover:underline"
                          >
                            {patient.fullName}
                          </Link>
                          <p className="text-xs text-ink-secondary">
                            {patient.gender.charAt(0) +
                              patient.gender.slice(1).toLowerCase()}
                            {patient.bloodGroup ? ` · ${patient.bloodGroup}` : ''}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="font-mono text-xs text-ink">{patient.phone}</p>
                      {patient.email && (
                        <p className="text-xs text-ink-secondary">
                          {patient.email}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {patient.registeredBranch.code}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {new Date(patient.createdAt).toISOString().slice(0, 10)}
                    </TableCell>
                    <TableCell>
                      <Badge dot variant={patient.isActive ? 'sage' : 'neutral'}>
                        {patient.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" asChild>
                        <Link href={`/patients/${patient.id}`}>View</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={page}
              limit={limit}
              total={data?.total ?? 0}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register New Patient</DialogTitle>
            <DialogDescription>
              Creates a centralized MRN checked for duplicates across all
              branches.
            </DialogDescription>
          </DialogHeader>
          {formError && (
            <div className="mb-3 rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2 text-xs text-[#9B2C2C]">
              {formError}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void registerMutation.mutateAsync();
            }}
            className="space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="p-name">Full Name</Label>
                <Input
                  id="p-name"
                  required
                  value={formState.fullName}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, fullName: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-dob">Date of Birth</Label>
                <Input
                  id="p-dob"
                  type="date"
                  required
                  value={formState.dateOfBirth}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, dateOfBirth: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-gender">Gender</Label>
                <Select
                  id="p-gender"
                  value={formState.gender}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, gender: e.target.value }))
                  }
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                  <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-phone">Phone</Label>
                <Input
                  id="p-phone"
                  required
                  placeholder="+88017..."
                  value={formState.phone}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, phone: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-blood">Blood Group</Label>
                <Input
                  id="p-blood"
                  placeholder="O+"
                  value={formState.bloodGroup}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, bloodGroup: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="p-email">Email (Optional)</Label>
                <Input
                  id="p-email"
                  type="email"
                  value={formState.email}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, email: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={registerMutation.isPending}>
                {registerMutation.isPending ? 'Saving...' : 'Save Patient'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
