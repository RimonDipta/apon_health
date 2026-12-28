'use client';

import { useQuery } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/components/providers/AuthProvider';
import { apiClient } from '@/lib/api-client';
import type { BranchContext } from '@/types/auth';

interface BranchContextValue {
  branches: BranchContext[];
  selectedBranchId: string;
  setSelectedBranchId: (branchId: string) => void;
  activeBranch: BranchContext | null;
}

const BranchStateContext = createContext<BranchContextValue | null>(null);

export function BranchProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [manualBranchId, setManualBranchId] = useState<string | null>(null);

  const canListBranches = Boolean(
    user && user.permissions.includes('branches:read'),
  );

  const { data: fetchedBranches } = useQuery({
    queryKey: ['authorized-branches', user?.id],
    enabled: canListBranches,
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { branches: BranchContext[] };
      }>('/users/branches');
      return res.data.data.branches;
    },
    staleTime: 120_000,
  });

  const branches =
    fetchedBranches && fetchedBranches.length > 0
      ? fetchedBranches
      : user?.allowedBranches ?? [];

  const defaultBranchId =
    user?.role === 'SUPER_ADMIN'
      ? ''
      : user?.primaryBranch?.id ?? branches[0]?.id ?? '';

  const selectedBranchId = manualBranchId ?? defaultBranchId;
  const activeBranch =
    branches.find((b) => b.id === selectedBranchId) ??
    user?.primaryBranch ??
    null;

  return (
    <BranchStateContext.Provider
      value={{
        branches,
        selectedBranchId,
        setSelectedBranchId: setManualBranchId,
        activeBranch,
      }}
    >
      {children}
    </BranchStateContext.Provider>
  );
}

export function useBranchFilter(): BranchContextValue {
  const ctx = useContext(BranchStateContext);
  if (!ctx) {
    throw new Error('useBranchFilter must be used within BranchProvider');
  }
  return ctx;
}
