'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { brandConfig } from '@/config/brand';
import { contactInquirySchema } from '@/lib/validation/schemas';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, Input, Select, Textarea } from '@/components/ui/input';

export function ContactInquiryForm() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [accountInterest, setAccountInterest] = useState<
    'Customer Support' | 'Reseller Partnership' | 'Enterprise Integration'
  >('Reseller Partnership');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(false);
    const parsed = contactInquirySchema.safeParse({
      fullName,
      email,
      accountInterest,
      message,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <Card>
        <CardContent className="space-y-4 py-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#16A36A] dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-semibold text-[#101D3A] dark:text-white">Inquiry Validated</h3>
          <p className="mx-auto max-w-md text-sm text-slate-600 dark:text-slate-300">
            Your message passed validation. A {brandConfig.name} support specialist will respond
            within 24 hours.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setSubmitted(false);
              setFullName('');
              setEmail('');
              setMessage('');
            }}
          >
            Reset Form
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <FormField id="contact-name" label="Full Name" required error={errors.fullName}>
            <Input
              id="contact-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Chinedu Nwosu"
            />
          </FormField>

          <FormField id="contact-email" label="Email Address" required error={errors.email}>
            <Input
              id="contact-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={`you@${brandConfig.domain}`}
            />
          </FormField>

          <FormField id="contact-interest" label="Inquiry Type" required>
            <Select
              id="contact-interest"
              value={accountInterest}
              onChange={(e) =>
                setAccountInterest(
                  e.target.value as
                    | 'Customer Support'
                    | 'Reseller Partnership'
                    | 'Enterprise Integration',
                )
              }
            >
              <option value="Reseller Partnership">Reseller Partnership</option>
              <option value="Customer Support">Customer Support</option>
              <option value="Enterprise Integration">Enterprise Integration</option>
            </Select>
          </FormField>

          <FormField id="contact-message" label="Message" required error={errors.message}>
            <Textarea
              id="contact-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your wholesale volume or support inquiry..."
            />
          </FormField>

          <Button type="submit" variant="primary" fullWidth>
            Validate Inquiry (Preview)
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
