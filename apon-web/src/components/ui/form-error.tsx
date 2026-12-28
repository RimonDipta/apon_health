import axios from 'axios';
import { AlertCircle } from 'lucide-react';

export function extractApiErrorMessage(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (axios.isAxiosError(err)) {
    const apiMessage = (
      err.response?.data as { error?: { message?: string } } | undefined
    )?.error?.message;
    if (apiMessage) return apiMessage;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function FormErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2.5 text-xs text-[#9B2C2C]"
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
