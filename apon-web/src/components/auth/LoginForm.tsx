'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import axios from 'axios';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AlertCircle, Eye, EyeOff, Lock } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const loginSchema = z.object({
  email: z.string().email('Enter a valid work email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEV_DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'superadmin@aponhealth.example' },
  { role: 'Branch Admin', email: 'branchadmin.north@aponhealth.example' },
  { role: 'Receptionist', email: 'reception.north@aponhealth.example' },
  { role: 'Doctor', email: 'dr.farhana@aponhealth.example' },
  { role: 'Lab Tech', email: 'lab.north@aponhealth.example' },
  { role: 'Patient', email: 'patient.demo@aponhealth.example' },
] as const;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [slowNotice, setSlowNotice] = useState(false);

  const sessionExpired = searchParams.get('reason') === 'session_expired';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  useEffect(() => {
    if (!isSubmitting) return;
    const timer = setTimeout(() => setSlowNotice(true), 3500);
    return () => clearTimeout(timer);
  }, [isSubmitting]);

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setSlowNotice(false);
    try {
      await login(values);
      router.replace('/dashboard');
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const message =
          (error.response?.data as { error?: { message?: string } } | undefined)
            ?.error?.message ?? 'Unable to sign in. Please try again.';
        setServerError(message);
        return;
      }
      setServerError('Unable to reach authentication service.');
    }
  };

  return (
    <div className="space-y-4">
      {sessionExpired && !serverError && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-[#E7D4A8] bg-[#FBF5E8] px-3 py-2 text-xs text-[#8A6116]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Your session has expired. Please sign in again.</span>
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-[#F0CACA] bg-[#FDF2F2] px-3 py-2 text-xs text-[#9B2C2C]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="email">Work Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="clinician@aponhealth.example"
            aria-invalid={Boolean(errors.email)}
            {...register('email')}
          />
          {errors.email && (
            <p className="text-xs text-[#9B2C2C]">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••••••"
              className="pr-9"
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-2 text-ink-secondary hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-[#9B2C2C]">{errors.password.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          <Lock className="h-3.5 w-3.5" />
          {isSubmitting ? 'Signing in...' : 'Sign in to APON'}
        </Button>

        {isSubmitting && slowNotice && (
          <p className="text-center text-[11px] text-ink-secondary">
            Waking up backend service, please hold on...
          </p>
        )}
      </form>

      {process.env.NODE_ENV === 'development' && (
        <div className="border-t border-border-subtle pt-3.5">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
            Development Demo Accounts
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {DEV_DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() =>
                  setValue('email', account.email, { shouldValidate: true })
                }
                className="rounded-sm border border-border-subtle bg-canvas px-2 py-1 text-left text-[11px] text-ink-secondary transition-colors hover:border-forest/40 hover:text-ink"
              >
                {account.role}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
