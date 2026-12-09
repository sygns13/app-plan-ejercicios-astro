import type { APIRoute } from 'astro';
import { auth } from '@/lib/auth';

export const prerender = false;

export const ALL: APIRoute = async (ctx) => {
  if (!ctx.request.headers.has('x-forwarded-for') && ctx.clientAddress) {
    try {
      ctx.request.headers.set('x-forwarded-for', ctx.clientAddress);
    } catch {
      // Si el objeto Headers fuera inmutable en algún adaptador, clonamos la petición
      const headers = new Headers(ctx.request.headers);
      headers.set('x-forwarded-for', ctx.clientAddress);
      return auth.handler(new Request(ctx.request, { headers }));
    }
  }

  return auth.handler(ctx.request);
};
