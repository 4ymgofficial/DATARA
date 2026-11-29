/**
 * Transactional Email Delivery Boundary (Phase 02)
 *
 * Detects whether an outbound transactional email provider is configured.
 * Never claims an email was delivered when no provider credentials exist.
 */

export interface EmailDispatchPayload {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}

export function isEmailDeliveryConfigured(): boolean {
  const apiKey = process.env.EMAIL_PROVIDER_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  return Boolean(apiKey || smtpHost);
}

export async function sendTransactionalEmail(payload: EmailDispatchPayload): Promise<{
  delivered: boolean;
  reason?: string;
}> {
  if (!isEmailDeliveryConfigured()) {
    // Intentionally avoid logging recipient PII or reset tokens.
    return {
      delivered: false,
      reason: 'Transactional email delivery provider is not configured in this environment.',
    };
  }

  // Provider HTTP/SMTP dispatch will be implemented once EMAIL_PROVIDER_API_KEY / SMTP_HOST is chosen.
  void payload;
  return {
    delivered: false,
    reason: 'Email provider adapter pending final vendor selection.',
  };
}
