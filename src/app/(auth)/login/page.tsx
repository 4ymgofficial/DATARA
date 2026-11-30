'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { signIn } from '@/lib/auth/auth-client';
import { loginInputSchema } from '@/lib/validation/schemas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/input';
import { AccountRole } from '@/types/domain';
import { resolveHomeRouteForRole } from '@/lib/security/rbac';

function isSafeRelativePath(path: string | null): path is string {
  return Boolean(path && path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/api'));
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dbConfigured, setDbConfigured] = useState<boolean | null>(null);
  const [authUnavailableReason, setAuthUnavailableReason] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/capabilities', { cache: 'no-store' })
      .then((res) => res.json())
      .then((payload) => {
        if (!active || !payload?.data) return;
        const data = payload.data as {
          databaseConfigured?: boolean;
          databaseReachable?: boolean;
          authSecretConfigured?: boolean;
          authReady?: boolean;
          environment?: string;
        };
        if (typeof data.databaseConfigured === 'boolean') {
          setDbConfigured(data.databaseConfigured);
        }
        if (data.databaseConfigured === false) {
          setAuthUnavailableReason('Authentication is unavailable until PostgreSQL DATABASE_URL is configured.');
        } else if (data.environment === 'production' && data.authSecretConfigured === false) {
          setAuthUnavailableReason(
            'Sign-in is temporarily unavailable because production BETTER_AUTH_SECRET is not configured on the server.',
          );
        } else if (data.authReady === false && data.databaseReachable === false) {
          setAuthUnavailableReason('Authentication database is currently unreachable. Please try again shortly.');
        } else {
          setAuthUnavailableReason(null);
        }
      })
      .catch(() => {
        if (active) setDbConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    const parsed = loginInputSchema.safeParse({ email, password, rememberMe });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const result = await signIn.email({
        email: parsed.data.email.toLowerCase(),
        password: parsed.data.password,
        rememberMe: parsed.data.rememberMe,
      });

      if (result.error) {
        if (result.error.status === 503) {
          setFormError(
            result.error.message ||
              'Authentication service is temporarily unavailable due to incomplete server configuration.',
          );
        } else if (result.error.status === 429) {
          setFormError('Too many sign-in attempts. Please wait a minute and try again.');
        } else if (result.error.status === 403) {
          setFormError(
            'Sign-in request origin was rejected. Ensure BETTER_AUTH_URL and APP_URL match your deployment HTTPS domain.',
          );
        } else {
          setFormError('Invalid email or password.');
        }
        return;
      }

      // Authoritatively resolve verified session & role from PostgreSQL instead of
      // trusting client-side sign-in response fields or triggering a redirect loop.
      const roleRes = await fetch('/api/auth/session-role', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
      });

      if (!roleRes.ok) {
        setFormError(
          'Credentials verified, but your browser session cookie could not be confirmed. Enable cookies for this preview frame or reload and try again.',
        );
        return;
      }

      const rolePayload = (await roleRes.json()) as {
        ok?: boolean;
        data?: { role?: AccountRole; redirectTo?: string };
      };

      const resolvedRole = rolePayload?.data?.role ?? AccountRole.CUSTOMER;
      const roleHome = rolePayload?.data?.redirectTo || resolveHomeRouteForRole(resolvedRole);
      const target =
        isSafeRelativePath(callbackUrl) && (callbackUrl === roleHome || callbackUrl.startsWith(`${roleHome}/`))
          ? callbackUrl
          : roleHome;

      router.replace(target);
      router.refresh();
    } catch {
      setFormError('Unable to complete sign-in right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in to {brandConfig.name}</CardTitle>
        <CardDescription>
          Enter your credentials to access your Customer, Reseller, or Admin portal.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField id="login-email" label="Email Address" required error={errors.email}>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.ng"
              disabled={isSubmitting}
            />
          </FormField>

          <FormField id="login-password" label="Password" required error={errors.password}>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="pr-10"
                disabled={isSubmitting}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 dark:text-slate-400 transition-colors hover:text-[#101D3A] dark:hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </FormField>

          <div className="flex items-center justify-between text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={isSubmitting}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[#287BFF] focus:ring-[#287BFF]"
              />
              <span>Keep me signed in</span>
            </label>
            <Link href="/forgot-password" className="font-medium text-[#287BFF] hover:underline">
              Forgot password?
            </Link>
          </div>

          {authUnavailableReason ? (
            <p
              role="alert"
              className="rounded-lg border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs font-medium text-amber-950 dark:text-amber-200"
            >
              {authUnavailableReason}
            </p>
          ) : null}

          {formError ? (
            <p
              role="alert"
              className="rounded-lg border border-[#DC4545]/30 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs font-medium text-[#DC4545] dark:text-red-300"
            >
              {formError}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="primary"
            fullWidth
            disabled={isSubmitting || dbConfigured === false || Boolean(authUnavailableReason)}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </Button>
        </form>

        <p className="border-t border-slate-100 dark:border-slate-800 pt-4 text-center text-xs text-slate-600 dark:text-slate-400">
          New to {brandConfig.name}?{' '}
          <Link href="/register" className="font-semibold text-[#287BFF] hover:underline">
            Create a customer account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <Card>
          <CardHeader>
            <CardTitle>Sign in to {brandConfig.name}</CardTitle>
            <CardDescription>Loading authentication form...</CardDescription>
          </CardHeader>
        </Card>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
