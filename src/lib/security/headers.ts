/**
 * Baseline Security Headers Policy (Reference for Middleware / Next Config)
 */

export const SECURITY_HEADERS_BASELINE: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
