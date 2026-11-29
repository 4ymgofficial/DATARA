import { NextRequest, NextResponse } from 'next/server';

const PROTECTED_PREFIXES = ['/dashboard', '/reseller', '/admin'] as const;

function hasSessionCookie(request: NextRequest): boolean {
  return Boolean(
    request.cookies.get('better-auth.session_token')?.value ||
      request.cookies.get('__Secure-better-auth.session_token')?.value ||
      request.cookies.get('__Host-better-auth.session_token')?.value,
  );
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const requiresAuth = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (!requiresAuth) {
    return NextResponse.next();
  }

  // Fast Edge UX pre-check for Better Auth session cookie presence.
  // Authoritative DB session, account status, and RBAC checks run in Server Layouts and API routes.
  if (!hasSessionCookie(request)) {
    const loginUrl = new URL('/login', request.url);
    const callbackTarget = `${pathname}${search}`;
    if (callbackTarget.startsWith('/') && !callbackTarget.startsWith('//')) {
      loginUrl.searchParams.set('callbackUrl', callbackTarget);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/reseller/:path*', '/admin/:path*'],
};
