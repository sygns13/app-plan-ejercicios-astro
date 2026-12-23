import { defineMiddleware } from 'astro:middleware';
import { auth } from '@/lib/auth';
import { buildLoginRedirectUrl } from '@/lib/returnUrl';

const PROTECTED_PAGE_PREFIXES = ['/perfil', '/progreso'] as const;
const PROTECTED_API_PREFIXES = ['/api/progreso'] as const;

export function isProtectedPagePath(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isProtectedApiPath(pathname: string): boolean {
  return PROTECTED_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) {
    context.locals.user = null;
    context.locals.session = null;
    return next();
  }

  const cookieHeader = context.request.headers.get('cookie') ?? '';
  const hasSessionCookie = cookieHeader.includes('better-auth.session_token');

  const sessionData = hasSessionCookie
    ? await auth.api.getSession({
        headers: context.request.headers,
      })
    : null;

  context.locals.user = sessionData?.user ?? null;
  context.locals.session = sessionData?.session ?? null;

  const { pathname, search } = context.url;

  if (!context.locals.user) {
    if (isProtectedApiPath(pathname)) {
      return new Response(
        JSON.stringify({
          error: 'No autorizado. Debes iniciar sesión.',
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        },
      );
    }

    if (isProtectedPagePath(pathname)) {
      return context.redirect(buildLoginRedirectUrl(pathname, search), 302);
    }
  }

  const response = await next();

  if (
    pathname === '/calendario' ||
    pathname.startsWith('/calendario/') ||
    pathname === '/progreso' ||
    pathname.startsWith('/progreso/') ||
    pathname === '/perfil' ||
    pathname.startsWith('/perfil/') ||
    pathname.startsWith('/cuenta/')
  ) {
    response.headers.set('Cache-Control', 'no-store');
  }

  return response;
});
