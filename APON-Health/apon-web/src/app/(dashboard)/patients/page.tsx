'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useState } from 'react';
import { Plus, Search, UserPlus } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  registeredBranch: { id: string; code: string; name: string };
}

export default function PatientsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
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

  const { data, isLoading, isError } = useQuery({
    queryKey: ['patients', search],
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: { items: PatientRecord[]; total: number };
      }>('/patients', { params: search ? { search } : undefined });
      return response.data.data;
    },
  });

  const registerMutation = useMutation({
    mutationFn: async () => {
      const response = await apiClient.post('/patients', formState);
      return response.data;
    },
    onSuccess: () => {
      setFormError(null);
      setShowForm(false);
      setFormState({
        fullName: '',
        dateOfBirth: '',
        gender: 'MALE',
        phone: '',
        email: '',
        bloodGroup: '',
        address: '',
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            Patient Registry
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Centralized multi-branch patient identities and medical record
            numbers.
          </p>
        </div>
        {canCreate && (
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-4 w-4" />
            {showForm ? 'Close Form' : 'Register Patient'}
          </Button>
        )}
      </div>

      {showForm && canCreate && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-forest" />
              New Patient Registration
            </CardTitle>
          </CardHeader>
          <CardContent>
            {formError && (
              <div className="mb-4 rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2 text-xs text-[#9B2C2C]">
                {formError}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void registerMutation.mutateAsync();
              }}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <div className="space-y-1">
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
                <select
                  id="p-gender"
                  value={formState.gender}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, gender: e.target.value }))
                  }
                  className="flex h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-ink"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                  <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                </select>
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
              <div className="space-y-1">
                <Label htmlFor="p-blood">Blood Group (Optional)</Label>
                <Input
                  id="p-blood"
                  placeholder="O+"
                  value={formState.bloodGroup}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, bloodGroup: e.target.value }))
                  }
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
                <Button
                  type="submit"
                  size="sm"
                  disabled={registerMutation.isPending}
                >
                  {registerMutation.isPending ? 'Saving...' : 'Save Patient'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle>
            Patients {data ? `(${data.total})` : ''}
          </CardTitle>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink-secondary" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search MRN, name, or phone..."
              className="pl-8"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="p-5 text-xs text-ink-secondary">
              Loading patient records...
            </p>
          ) : isError ? (
            <p className="p-5 text-xs text-[#9B2C2C]">
              Unable to load patients. Verify backend connection.
            </p>
          ) : !data || data.items.length === 0 ? (
            <p className="p-5 text-xs text-ink-secondary">
              No matching patient records found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-muted/50 text-xs font-medium text-ink-secondary">
                    <th className="px-5 py-2.5">MRN</th>
                    <th className="px-5 py-2.5">Full Name</th>
                    <th className="px-5 py-2.5">Phone</th>
                    <th className="px-5 py-2.5">Gender</th>
                    <th className="px-5 py-2.5">Origin Branch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.items.map((patient) => (
                    <tr key={patient.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-ink">
                        {patient.mrn}
                      </td>
                      <td className="px-5 py-3 text-xs font-medium text-ink">
                        {patient.fullName}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {patient.phone}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink-secondary">
                        {patient.gender}
                      </td>
                      <td className="px-5 py-3">
                        <Badge variant="sage">
                          {patient.registeredBranch.code}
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
