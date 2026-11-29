'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth/auth-client';
import { forgotPasswordSchema } from '@/lib/validation/schemas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/input';

interface AuthCapabilities {
  databaseConfigured: boolean;
  emailDeliveryConfigured: boolean;
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [capabilities, setCapabilities] = useState<AuthCapabilities | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/capabilities')
      .then((res) => res.json())
      .then((payload) => {
        if (active && payload?.data) {
          setCapabilities(payload.data as AuthCapabilities);
        }
      })
      .catch(() => {
        if (active) setCapabilities(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice(null);
    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);

    if (capabilities && !capabilities.databaseConfigured) {
      setFormError('Password reset requires a configured PostgreSQL DATABASE_URL.');
      return;
    }

    if (capabilities && !capabilities.emailDeliveryConfigured) {
      setFormError(
        'Transactional email delivery is not configured in this environment. Configure EMAIL_PROVIDER_API_KEY or SMTP_HOST before sending reset emails.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: parsed.data.email.toLowerCase(),
        redirectTo: '/reset-password',
      });

      if (result.error) {
        if (result.error.status === 503) {
          setFormError('Password reset service is unavailable until PostgreSQL is configured.');
        } else if (result.error.status === 429) {
          setFormError('Too many reset requests. Please wait before trying again.');
        } else {
          setFormError('Unable to initiate password reset right now.');
        }
        return;
      }

      setNotice(
        'If an account matches that email address, a time-limited password reset link has been sent.',
      );
    } catch {
      setFormError('Unable to initiate password reset right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reset password</CardTitle>
        <CardDescription>
          Enter the email address associated with your account to request a reset link.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {capabilities && !capabilities.emailDeliveryConfigured ? (
          <div
            role="status"
            className="rounded-lg border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs leading-relaxed text-amber-950 dark:text-amber-200"
          >
            Outbound transactional email delivery is not configured in this environment yet. Reset
            tokens are generated cleanly by Better Auth once an email provider is connected.
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField id="forgot-email" label="Email Address" required error={error}>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@datara.ng"
              disabled={isSubmitting}
            />
          </FormField>

          {formError ? (
            <p
              role="alert"
              className="rounded-lg border border-[#DC4545]/30 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs font-medium text-[#DC4545] dark:text-red-300"
            >
              {formError}
            </p>
          ) : null}

          {notice ? (
            <p
              role="status"
              className="rounded-lg border border-[#287BFF]/25 dark:border-[#287BFF]/40 bg-[#E8F0FF] dark:bg-[#172F62]/60 p-3 text-xs text-[#172F62] dark:text-[#E8F0FF]"
            >
              {notice}
            </p>
          ) : null}

          <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Sending request...</span>
              </>
            ) : (
              <span>Request Password Reset</span>
            )}
          </Button>
        </form>

        <p className="border-t border-slate-100 dark:border-slate-800 pt-4 text-center text-xs text-slate-600 dark:text-slate-400">
          Remembered your credentials?{' '}
          <Link href="/login" className="font-medium text-[#287BFF] hover:underline">
            Return to Sign In
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
