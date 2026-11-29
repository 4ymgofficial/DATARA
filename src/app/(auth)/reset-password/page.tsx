'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth/auth-client';
import { resetPasswordSchema } from '@/lib/validation/schemas';
import { Button, buttonClassName } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/input';

function ResetPasswordFormContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({
      token,
      newPassword,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      if (nextErrors.token) {
        setFormError(nextErrors.token);
      }
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const result = await authClient.resetPassword({
        token: parsed.data.token,
        newPassword: parsed.data.newPassword,
      });

      if (result.error) {
        if (result.error.status === 503) {
          setFormError('Password reset requires a configured PostgreSQL DATABASE_URL.');
        } else {
          setFormError('This password reset link is invalid or has expired. Please request a new one.');
        }
        return;
      }

      setCompleted(true);
    } catch {
      setFormError('Unable to reset password right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (completed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Password updated</CardTitle>
          <CardDescription>
            Your password has been changed and active sessions have been revoked.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login" className={buttonClassName({ variant: 'primary', fullWidth: true })}>
            Sign In with New Password
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Choose a new password</CardTitle>
        <CardDescription>Set a strong password to recover access to your account.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!token ? (
          <div
            role="alert"
            className="rounded-lg border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-950 dark:text-amber-200"
          >
            No reset token was found in this link. Request a fresh link on the{' '}
            <Link href="/forgot-password" className="font-semibold underline">
              forgot password page
            </Link>
            .
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField
            id="reset-password"
            label="New Password"
            required
            hint="Minimum 10 characters with uppercase, lowercase, and a number."
            error={errors.newPassword}
          >
            <div className="relative">
              <Input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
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
            id="reset-confirm"
            label="Confirm New Password"
            required
            error={errors.confirmPassword}
          >
            <div className="relative">
              <Input
                id="reset-confirm"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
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

          {formError ? (
            <p
              role="alert"
              className="rounded-lg border border-[#DC4545]/30 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs font-medium text-[#DC4545] dark:text-red-300"
            >
              {formError}
            </p>
          ) : null}

          <Button type="submit" variant="primary" fullWidth disabled={isSubmitting || !token}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Updating password...</span>
              </>
            ) : (
              <span>Update Password</span>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <Card>
          <CardHeader>
            <CardTitle>Choose a new password</CardTitle>
            <CardDescription>Loading password reset form...</CardDescription>
          </CardHeader>
        </Card>
      }
    >
      <ResetPasswordFormContent />
    </Suspense>
  );
}
