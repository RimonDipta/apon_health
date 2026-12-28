'use client';

import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { apiClient } from '@/lib/api-client';

export interface HealthData {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  checks: {
    database: {
      status: 'up' | 'down';
      latencyMs: number | null;
    };
  };
}

interface HealthApiResponse {
  success: boolean;
  data: HealthData;
}

async function fetchSystemHealth(): Promise<HealthData> {
  try {
    const response = await apiClient.get<HealthApiResponse>('/health');
    return response.data.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 503) {
      const payload = error.response.data as HealthApiResponse | undefined;
      if (payload?.data) {
        return payload.data;
      }
    }
    throw error;
  }
}

export function useHealthCheck() {
  return useQuery({
    queryKey: ['system-health'],
    queryFn: fetchSystemHealth,
    refetchInterval: 30_000,
    retry: 0,
  });
}
