import type { APIRoute } from 'astro';
import { toLocalIsoDate } from '@/features/calendario/week';
import { serializeRegistrosCsv } from '@/features/progreso/csv';
import { listRegistrosForExport } from '@/lib/db/registro';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  const currentUser = locals.user;
  if (!currentUser) {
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

  const records = await listRegistrosForExport(currentUser.id);
  const csvContent = serializeRegistrosCsv(records);
  const dateStamp = toLocalIsoDate(new Date()).replace(/-/g, '');
  const filename = `registro_progreso_${dateStamp}.csv`;

  return new Response(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
};
