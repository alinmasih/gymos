import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getPublicEnv } from '@/lib/env';
import type { Database } from '@/models/database';

const PROTECTED_ROUTE_PREFIXES = [
  '/dashboard',
  '/onboarding',
  '/settings',
  '/members',
  '/trials',
  '/memberships',
  '/plans',
  '/payments',
  '/receipts',
  '/reports',
  '/staff',
  '/integrations',
];
const GUEST_ONLY_ROUTES = ['/login', '/signup', '/forgot-password'];

function matchesPrefix({
  pathname,
  prefixes,
}: {
  pathname: string;
  prefixes: string[];
}): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Verifies Supabase JWT claims locally via cached JWKS on protected/guest routes without adding a network auth hop.
 */
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProtectedRoute = matchesPrefix({
    pathname,
    prefixes: PROTECTED_ROUTE_PREFIXES,
  });
  const isGuestOnlyRoute = matchesPrefix({
    pathname,
    prefixes: GUEST_ONLY_ROUTES,
  });

  if (!isProtectedRoute && !isGuestOnlyRoute) {
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const env = getPublicEnv();

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });

          Object.entries(headers).forEach(([key, value]) => {
            response.headers.set(key, value);
          });
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const hasVerifiedUser = Boolean(data?.claims?.sub);

  if (!hasVerifiedUser && isProtectedRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (hasVerifiedUser && isGuestOnlyRoute) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = '/dashboard';
    dashboardUrl.search = '';
    return NextResponse.redirect(dashboardUrl);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!api/|_next/static|_next/image|favicon.ico|search.json|static/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
