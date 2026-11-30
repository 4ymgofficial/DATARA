'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { signUp } from '@/lib/auth/auth-client';
import { registerInputSchema } from '@/lib/validation/schemas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/input';

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
          setAuthUnavailableReason('Registration is unavailable until PostgreSQL DATABASE_URL is configured.');
        } else if (data.environment === 'production' && data.authSecretConfigured === false) {
          setAuthUnavailableReason(
            'Registration is temporarily unavailable because production BETTER_AUTH_SECRET is not configured on the server.',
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

    const parsed = registerInputSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      acceptedTerms,
    });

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
      const result = await signUp.email({
        name: parsed.data.fullName,
        email: parsed.data.email.toLowerCase(),
        password: parsed.data.password,
      });

      if (result.error) {
        if (result.error.status === 503) {
          setFormError(
            result.error.message ||
              'Registration is unavailable due to incomplete server configuration.',
          );
        } else if (result.error.status === 429) {
          setFormError('Too many registration attempts. Please wait before trying again.');
        } else if (result.error.status === 403) {
          setFormError(
            'Registration request origin was rejected. Ensure BETTER_AUTH_URL and APP_URL match your deployment HTTPS domain.',
          );
        } else if (
          result.error.code === 'USER_ALREADY_EXISTS' ||
          result.error.status === 422 ||
          result.error.message?.toLowerCase().includes('already exists')
        ) {
          setFormError('An account with this email address already exists. Try signing in instead.');
        } else {
          setFormError(result.error.message || 'Unable to create your account. Please verify your details.');
        }
        return;
      }

      const roleRes = await fetch('/api/auth/session-role', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
      });

      if (!roleRes.ok) {
        setFormError(
          'Your account was created, but the browser session cookie was not confirmed. Please sign in on the login page.',
        );
        return;
      }

      const rolePayload = (await roleRes.json()) as {
        data?: { redirectTo?: string };
      };
      const referralCode = new URLSearchParams(window.location.search).get('ref');
      if (referralCode) {
        const referralResponse = await fetch('/api/referrals', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ code: referralCode }),
        });
        if (!referralResponse.ok && referralResponse.status < 500) {
          setFormError('Account created, but this referral could not be recorded. Continue to your account; no reward is promised until eligibility is confirmed.');
          return;
        }
      }
      router.replace(rolePayload?.data?.redirectTo || '/dashboard');
      router.refresh();
    } catch {
      setFormError('Unable to complete registration right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create a {brandConfig.name} account</CardTitle>
        <CardDescription>
          Register for retail mobile data purchases and NGN wallet management.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField id="reg-fullname" label="Full Name" required error={errors.fullName}>
            <Input
              id="reg-fullname"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Adaeze Okafor"
              disabled={isSubmitting}
            />
          </FormField>

          <FormField id="reg-email" label="Email Address" required error={errors.email}>
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.ng"
              disabled={isSubmitting}
            />
          </FormField>

          <FormField
            id="reg-password"
            label="Password"
            required
            hint="Minimum 10 characters with uppercase, lowercase, and a number."
            error={errors.password}
          >
            <div className="relative">
              <Input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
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

          <FormField
            id="reg-confirm-password"
            label="Confirm Password"
            required
            error={errors.confirmPassword}
          >
            <div className="relative">
              <Input
                id="reg-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="pr-10"
                disabled={isSubmitting}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 dark:text-slate-400 transition-colors hover:text-[#101D3A] dark:hover:text-white cursor-pointer"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </FormField>

          <div className="space-y-1">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                disabled={isSubmitting}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[#287BFF] focus:ring-[#287BFF]"
              />
              <span>
                I accept the {brandConfig.name}{' '}
                <Link href="/about" className="font-medium text-[#287BFF] hover:underline">
                  terms of service and privacy policy
                </Link>
                .
              </span>
            </label>
            {errors.acceptedTerms ? (
              <p className="text-xs font-medium text-[#DC4545] dark:text-red-400" role="alert">
                {errors.acceptedTerms}
              </p>
            ) : null}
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
                <span>Creating account...</span>
              </>
            ) : (
              <span>Create Account</span>
            )}
          </Button>
        </form>

        <p className="border-t border-slate-100 dark:border-slate-800 pt-4 text-center text-xs text-slate-600 dark:text-slate-400">
          Already registered?{' '}
          <Link href="/login" className="font-semibold text-[#287BFF] hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
