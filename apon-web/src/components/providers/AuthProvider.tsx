'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { apiClient } from '@/lib/api-client';
import type { UserProfile } from '@/types/auth';

interface AuthApiResponse {
  success: boolean;
  data: {
    user: UserProfile;
  };
}

interface LoginCredentials {
  email: string;
  password: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<UserProfile>;
  logout: () => Promise<void>;
  isLoggingOut: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const AUTH_QUERY_KEY = ['auth', 'me'] as const;

async function fetchCurrentUser(): Promise<UserProfile | null> {
  try {
    const response = await apiClient.get<AuthApiResponse>('/auth/me');
    return response.data.data.user;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();

  const { data: user = null, isLoading } = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    const handleSessionExpired = () => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.clear();
      router.replace('/login?reason=session_expired');
    };
    window.addEventListener('apon:session-expired', handleSessionExpired);
    return () => {
      window.removeEventListener('apon:session-expired', handleSessionExpired);
    };
  }, [queryClient, router]);

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginCredentials) => {
      const response = await apiClient.post<AuthApiResponse>(
        '/auth/login',
        credentials,
      );
      return response.data.data.user;
    },
    onSuccess: (authenticatedUser) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, authenticatedUser);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post('/auth/logout');
    },
    onSettled: () => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.clear();
      router.replace('/login');
    },
  });

  const value: AuthContextValue = {
    user,
    isLoading,
    isAuthenticated: Boolean(user),
    login: (credentials) => loginMutation.mutateAsync(credentials),
    logout: () => logoutMutation.mutateAsync(),
    isLoggingOut: logoutMutation.isPending,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
