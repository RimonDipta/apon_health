'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useState } from 'react';
import { Building2, Plus, Users } from 'lucide-react';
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
import { Tabs } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { apiClient } from '@/lib/api-client';

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  primaryBranch: { code: string; name: string } | null;
}

export default function SettingsPage() {
  const { user } = useAuth();
  const { branches, selectedBranchId } = useBranchFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'users' | 'branches'>('users');
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'RECEPTIONIST',
    primaryBranchId: selectedBranchId || user?.primaryBranch?.id || '',
  });

  const canCreateUsers = user?.permissions.includes('users:create') ?? false;

  const { data: users, isLoading } = useQuery({
    queryKey: ['admin-users', selectedBranchId],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { users: UserRow[] };
      }>('/users', {
        params: selectedBranchId ? { branchId: selectedBranchId } : undefined,
      });
      return res.data.data.users;
    },
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      apiClient.post('/users', {
        ...newUser,
        branchIds: newUser.primaryBranchId ? [newUser.primaryBranchId] : [],
      }),
    onSuccess: () => {
      setCreateError(null);
      setCreateOpen(false);
      setNewUser({
        fullName: '',
        email: '',
        password: '',
        role: 'RECEPTIONIST',
        primaryBranchId: selectedBranchId || user?.primaryBranch?.id || '',
      });
      toast({ variant: 'success', title: 'Staff account created' });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Failed to create user';
        setCreateError(msg);
      }
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.patch(`/users/${id}/status`, { isActive }),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Account status updated' });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings & Access Control"
        description="Branch configuration, staff accounts, and role-based access permissions."
        actions={
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              options={[
                { value: 'users', label: 'Staff Accounts' },
                { value: 'branches', label: 'Branches' },
              ]}
            />
            {canCreateUsers && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add Staff
              </Button>
            )}
          </>
        }
      />

      {tab === 'users' && (
        <div className="overflow-hidden rounded-md border border-border-subtle bg-surface">
          {isLoading ? (
            <TableSkeleton rows={5} />
          ) : !users || users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No users found"
              description="No staff accounts match the active branch scope."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Primary Branch</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium text-ink">
                      {u.fullName}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {u.email}
                    </TableCell>
                    <TableCell>
                      <Badge variant="sage">{u.role}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">
                      {u.primaryBranch?.code ?? 'GLOBAL'}
                    </TableCell>
                    <TableCell>
                      <Badge dot variant={u.isActive ? 'sage' : 'danger'}>
                        {u.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={u.id === user?.id}
                        onClick={() =>
                          void toggleStatusMutation.mutateAsync({
                            id: u.id,
                            isActive: !u.isActive,
                          })
                        }
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {tab === 'branches' && (
        <div className="overflow-hidden rounded-md border border-border-subtle bg-surface">
          {branches.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No authorized branches"
              description="Branches assigned to your account will appear here."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Code</TableHead>
                  <TableHead>Branch Name</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-mono text-xs font-medium text-ink">
                      {b.code}
                    </TableCell>
                    <TableCell className="font-medium text-ink">
                      {b.name}
                    </TableCell>
                    <TableCell>
                      <Badge dot variant="sage">
                        Active
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Staff Account</DialogTitle>
            <DialogDescription>
              Role assignment and branch scope are enforced server-side.
            </DialogDescription>
          </DialogHeader>
          {createError && (
            <div className="mb-3 rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2 text-xs text-[#9B2C2C]">
              {createError}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void createUserMutation.mutateAsync();
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label htmlFor="u-name">Full Name</Label>
              <Input
                id="u-name"
                required
                value={newUser.fullName}
                onChange={(e) =>
                  setNewUser((s) => ({ ...s, fullName: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="u-email">Work Email</Label>
              <Input
                id="u-email"
                type="email"
                required
                value={newUser.email}
                onChange={(e) =>
                  setNewUser((s) => ({ ...s, email: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="u-pass">Initial Password</Label>
              <Input
                id="u-pass"
                type="password"
                required
                minLength={8}
                value={newUser.password}
                onChange={(e) =>
                  setNewUser((s) => ({ ...s, password: e.target.value }))
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="u-role">Role</Label>
                <Select
                  id="u-role"
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser((s) => ({ ...s, role: e.target.value }))
                  }
                >
                  <option value="RECEPTIONIST">Receptionist</option>
                  <option value="DOCTOR">Doctor</option>
                  <option value="LAB_TECHNICIAN">Lab Technician</option>
                  {user?.role === 'SUPER_ADMIN' && (
                    <option value="BRANCH_ADMIN">Branch Admin</option>
                  )}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="u-branch">Branch</Label>
                <Select
                  id="u-branch"
                  value={newUser.primaryBranchId}
                  onChange={(e) =>
                    setNewUser((s) => ({
                      ...s,
                      primaryBranchId: e.target.value,
                    }))
                  }
                >
                  <option value="">Select branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createUserMutation.isPending}>
                {createUserMutation.isPending ? 'Creating...' : 'Create Account'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
