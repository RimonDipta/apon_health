'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  const queryClient = useQueryClient();

  const { data: users, isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { users: UserRow[] };
      }>('/users');
      return res.data.data.users;
    },
  });

  const { data: branches } = useQuery({
    queryKey: ['admin-branches'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: {
          branches: Array<{
            id: string;
            code: string;
            name: string;
            timezone: string;
          }>;
        };
      }>('/users/branches');
      return res.data.data.branches;
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.patch(`/users/${id}/status`, { isActive }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-ink">
          Branch & Staff Settings
        </h1>
        <p className="mt-0.5 text-sm text-ink-secondary">
          Authorized branches and branch-scoped staff accounts.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-forest" />
            Authorized Branches
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!branches || branches.length === 0 ? (
            <p className="text-xs text-ink-secondary">No branches assigned.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {branches.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-sm border border-border-subtle bg-canvas px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-ink">{b.name}</p>
                    <p className="font-mono text-[11px] text-ink-secondary">
                      {b.code}
                    </p>
                  </div>
                  <Badge variant="neutral">{b.timezone}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-forest" />
            Staff & User Accounts
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="p-5 text-xs text-ink-secondary">Loading users...</p>
          ) : !users || users.length === 0 ? (
            <p className="p-5 text-xs text-ink-secondary">No users found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-muted/50 text-xs font-medium text-ink-secondary">
                    <th className="px-5 py-2.5">Name</th>
                    <th className="px-5 py-2.5">Email</th>
                    <th className="px-5 py-2.5">Role</th>
                    <th className="px-5 py-2.5">Branch</th>
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3 text-xs font-medium text-ink">
                        {u.fullName}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {u.email}
                      </td>
                      <td className="px-5 py-3">
                        <Badge variant="sage">{u.role}</Badge>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-secondary">
                        {u.primaryBranch?.code ?? 'GLOBAL'}
                      </td>
                      <td className="px-5 py-3">
                        <Badge variant={u.isActive ? 'sage' : 'danger'}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void toggleStatusMutation.mutateAsync({
                              id: u.id,
                              isActive: !u.isActive,
                            })
                          }
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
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
