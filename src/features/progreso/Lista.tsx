import { actions } from 'astro:actions';
import { useMemo, useState } from 'react';
import { Banner, Button, Card, Modal } from '@/components/ui';
import { WEEK_NUMBERS } from '@/data/plan';
import type { RegistroEntrenamientoDTO } from '@/lib/db/registro';
import { ImportarCsvModal } from './ImportarCsvModal';
import { CICLO_LABELS, DIA_LABELS } from './registroSchema';

export interface ListaProgresoProps {
  initialRecords: RegistroEntrenamientoDTO[];
  flashMessage?: string | null;
}

const CONTROL_CLASS =
  'mt-1 block w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text shadow-2xs focus:border-teal-dark focus:outline-2 focus:outline-teal';

function formatPainBadge(dolor: number | null): { text: string; className: string } | null {
  if (dolor === null) return null;
  if (dolor <= 2) {
    return {
      text: `Dolor ${dolor}/10`,
      className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    };
  }
  if (dolor <= 4) {
    return {
      text: `Dolor ${dolor}/10`,
      className: 'bg-amber-50 text-amber-900 border-amber-200',
    };
  }
  return {
    text: `Dolor ${dolor}/10`,
    className: 'bg-red-50 text-red-900 border-red-200',
  };
}

export function Lista({ initialRecords, flashMessage = null }: ListaProgresoProps) {
  const [records, setRecords] = useState<RegistroEntrenamientoDTO[]>(initialRecords);
  const [semanaFilter, setSemanaFilter] = useState<string>('');
  const [faseFilter, setFaseFilter] = useState<string>('');
  const [tipoFilter, setTipoFilter] = useState<string>('');

  const [recordToDelete, setRecordToDelete] = useState<RegistroEntrenamientoDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(flashMessage ? { variant: 'success', text: flashMessage } : null);

  const distinctTypes = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      set.add(r.tipoSesion);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const tipoNeedle = tipoFilter.trim().toLowerCase();
    return records.filter((rec) => {
      if (semanaFilter !== '' && rec.semanaNum !== Number(semanaFilter)) {
        return false;
      }
      if (faseFilter !== '' && rec.fase !== Number(faseFilter)) {
        return false;
      }
      if (tipoNeedle !== '' && !rec.tipoSesion.toLowerCase().includes(tipoNeedle)) {
        return false;
      }
      return true;
    });
  }, [records, semanaFilter, faseFilter, tipoFilter]);

  const hasActiveFilters = semanaFilter !== '' || faseFilter !== '' || tipoFilter.trim() !== '';

  const clearFilters = () => {
    setSemanaFilter('');
    setFaseFilter('');
    setTipoFilter('');
  };

  const handleConfirmDelete = async () => {
    if (!recordToDelete || deleting) return;

    const target = recordToDelete;
    setDeleting(true);
    setStatusBanner(null);

    try {
      const { error } = await actions.registro.eliminar({ id: target.id });
      if (error) {
        setStatusBanner({
          variant: 'error',
          text: error.message || 'No se pudo eliminar el registro.',
        });
        return;
      }

      setRecords((prev) => prev.filter((item) => item.id !== target.id));
      setRecordToDelete(null);
      setStatusBanner({
        variant: 'success',
        text: `Registro "${target.tipoSesion}" eliminado correctamente.`,
      });
    } catch {
      setStatusBanner({
        variant: 'error',
        text: 'Sin conexión: no se pudo eliminar el registro.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Barra de acciones principales */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/progreso/nuevo"
            className="bg-teal-dark hover:bg-navy inline-flex min-h-10 items-center justify-center rounded-xl px-4 py-2 text-sm font-bold text-white no-underline shadow-xs transition-colors"
          >
            + Nuevo registro
          </a>
          <a
            href="/api/progreso/exportar"
            download
            className="bg-card border-border text-navy hover:border-teal-dark hover:text-teal-dark inline-flex min-h-10 items-center justify-center rounded-xl border-[1.5px] px-4 py-2 text-sm font-bold no-underline transition-colors"
          >
            Exportar CSV
          </a>
          <Button variant="secondary" onClick={() => setImportOpen(true)}>
            Importar CSV
          </Button>
        </div>

        <p className="text-muted text-xs font-semibold sm:text-sm">
          Mostrando <strong className="text-navy">{filteredRecords.length}</strong> de{' '}
          <strong className="text-navy">{records.length}</strong> registros
        </p>
      </div>

      {statusBanner && (
        <Banner
          variant={statusBanner.variant}
          title={statusBanner.variant === 'success' ? 'Listo:' : 'Error:'}
        >
          <span>{statusBanner.text}</span>
        </Banner>
      )}

      {/* Filtros por semana, fase y tipo de sesión (RF-REG-03) */}
      <section
        aria-label="Filtros de registros"
        className="bg-card border-border rounded-[var(--radius-card)] border-[1.5px] p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)]"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="filtro-semana"
              className="text-navy block text-xs font-extrabold uppercase"
            >
              Semana
            </label>
            <select
              id="filtro-semana"
              value={semanaFilter}
              onChange={(e) => setSemanaFilter(e.target.value)}
              className={CONTROL_CLASS}
            >
              <option value="">Todas las semanas</option>
              {WEEK_NUMBERS.map((w) => (
                <option key={w} value={String(w)}>
                  Semana {w}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filtro-fase"
              className="text-navy block text-xs font-extrabold uppercase"
            >
              Fase
            </label>
            <select
              id="filtro-fase"
              value={faseFilter}
              onChange={(e) => setFaseFilter(e.target.value)}
              className={CONTROL_CLASS}
            >
              <option value="">Todas las fases</option>
              <option value="1">Fase 1 (Sem 1–4)</option>
              <option value="2">Fase 2 (Sem 5–8)</option>
              <option value="3">Fase 3 (Sem 9–12)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filtro-tipo"
              className="text-navy block text-xs font-extrabold uppercase"
            >
              Tipo de sesión
            </label>
            <input
              id="filtro-tipo"
              type="search"
              list="filtro-tipos-existentes"
              placeholder="Buscar (ej. Fuerza, Running)"
              value={tipoFilter}
              onChange={(e) => setTipoFilter(e.target.value)}
              className={CONTROL_CLASS}
            />
            <datalist id="filtro-tipos-existentes">
              {distinctTypes.map((typeName) => (
                <option key={typeName} value={typeName} />
              ))}
            </datalist>
          </div>

          <div className="flex items-end">
            <Button
              variant="secondary"
              size="sm"
              disabled={!hasActiveFilters}
              onClick={clearFilters}
              className="w-full"
            >
              Limpiar filtros
            </Button>
          </div>
        </div>
      </section>

      {/* Estado vacío */}
      {filteredRecords.length === 0 ? (
        <Card accent="muted" className="py-8 text-center">
          <p className="text-navy text-base font-extrabold">
            {records.length === 0
              ? 'Todavía no tienes registros de entrenamiento.'
              : 'No hay registros que coincidan con los filtros seleccionados.'}
          </p>
          <p className="text-muted mt-1 text-sm">
            {records.length === 0
              ? 'Crea tu primer registro manualmente, impórtalo desde CSV o usa "Registrar sesión" en el calendario.'
              : 'Prueba limpiando los filtros para ver todos tus registros.'}
          </p>
        </Card>
      ) : (
        <>
          {/* Vista de tabla para escritorio */}
          <div className="bg-card border-border hidden overflow-x-auto rounded-[var(--radius-card)] border-[1.5px] shadow-[0_2px_8px_rgba(15,23,42,0.04)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                <tr className="border-border border-b">
                  <th className="px-4 py-3">Fecha / Plan</th>
                  <th className="px-4 py-3">Sesión y lugar</th>
                  <th className="px-4 py-3">Métricas</th>
                  <th className="px-4 py-3">Detalle y cargas</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {filteredRecords.map((rec) => {
                  const painBadge = formatPainBadge(rec.dolorArticular);
                  return (
                    <tr key={rec.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-navy font-extrabold">{rec.fecha ?? 'Sin fecha'}</div>
                        <div className="text-muted text-xs font-semibold">
                          Sem {rec.semanaNum} · Fase {rec.fase} · {DIA_LABELS[rec.dia]}
                        </div>
                        <div className="text-muted text-xs">{CICLO_LABELS[rec.ciclo]}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-navy font-extrabold">{rec.tipoSesion}</div>
                        {rec.lugarAltitud && (
                          <div className="text-muted mt-0.5 text-xs font-semibold">
                            {rec.lugarAltitud}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                          {rec.duracionMin !== null && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-800">
                              {rec.duracionMin} min
                            </span>
                          )}
                          {rec.rpe !== null && (
                            <span className="bg-teal-light rounded-full px-2 py-0.5 text-[#115E59]">
                              RPE {rec.rpe}
                            </span>
                          )}
                          {painBadge && (
                            <span
                              className={`rounded-full border px-2 py-0.5 ${painBadge.className}`}
                            >
                              {painBadge.text}
                            </span>
                          )}
                        </div>
                        {(rec.pesoCorporalKg !== null || rec.cinturaCm !== null) && (
                          <div className="text-muted mt-1 text-xs">
                            {rec.pesoCorporalKg !== null ? `${rec.pesoCorporalKg} kg` : ''}
                            {rec.pesoCorporalKg !== null && rec.cinturaCm !== null ? ' · ' : ''}
                            {rec.cinturaCm !== null ? `${rec.cinturaCm} cm` : ''}
                          </div>
                        )}
                      </td>
                      <td className="max-w-sm px-4 py-3 text-xs leading-relaxed">
                        {rec.detalle && <p className="text-text">{rec.detalle}</p>}
                        {rec.cargaPrincipal && (
                          <p className="text-teal-dark mt-1 font-bold">{rec.cargaPrincipal}</p>
                        )}
                        {rec.notas && <p className="text-muted mt-1 italic">{rec.notas}</p>}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <a
                            href={`/progreso/${rec.id}`}
                            className="text-teal-dark hover:text-navy border-teal/30 bg-teal-light/40 rounded-lg border px-2.5 py-1.5 text-xs font-bold no-underline transition-colors"
                          >
                            Editar
                          </a>
                          <Button variant="danger" size="sm" onClick={() => setRecordToDelete(rec)}>
                            Eliminar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Vista en tarjetas para móvil (360px sin scroll horizontal) */}
          <div className="space-y-3 md:hidden">
            {filteredRecords.map((rec) => {
              const painBadge = formatPainBadge(rec.dolorArticular);
              return (
                <Card key={rec.id} accent="navy" className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-navy text-sm font-extrabold">{rec.tipoSesion}</p>
                      <p className="text-muted text-xs font-semibold">
                        {rec.fecha ?? 'Sin fecha'} · Sem {rec.semanaNum} (Fase {rec.fase}) ·{' '}
                        {DIA_LABELS[rec.dia]}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[0.7rem] font-bold text-slate-800">
                      Ciclo {rec.ciclo}
                    </span>
                  </div>

                  {rec.lugarAltitud && (
                    <p className="text-muted text-xs font-semibold">{rec.lugarAltitud}</p>
                  )}

                  <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                    {rec.duracionMin !== null && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-800">
                        {rec.duracionMin} min
                      </span>
                    )}
                    {rec.rpe !== null && (
                      <span className="bg-teal-light rounded-full px-2 py-0.5 text-[#115E59]">
                        RPE {rec.rpe}
                      </span>
                    )}
                    {painBadge && (
                      <span className={`rounded-full border px-2 py-0.5 ${painBadge.className}`}>
                        {painBadge.text}
                      </span>
                    )}
                    {rec.pesoCorporalKg !== null && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-800">
                        {rec.pesoCorporalKg} kg
                      </span>
                    )}
                    {rec.cinturaCm !== null && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-800">
                        {rec.cinturaCm} cm
                      </span>
                    )}
                  </div>

                  {rec.detalle && (
                    <p className="text-text text-xs leading-relaxed">{rec.detalle}</p>
                  )}
                  {rec.cargaPrincipal && (
                    <p className="text-teal-dark text-xs font-bold">{rec.cargaPrincipal}</p>
                  )}
                  {rec.notas && <p className="text-muted text-xs italic">{rec.notas}</p>}

                  <div className="border-border flex items-center justify-end gap-2 border-t pt-2.5">
                    <a
                      href={`/progreso/${rec.id}`}
                      className="text-teal-dark hover:text-navy border-teal/30 bg-teal-light/40 rounded-lg border px-3 py-1.5 text-xs font-bold no-underline"
                    >
                      Editar
                    </a>
                    <Button variant="danger" size="sm" onClick={() => setRecordToDelete(rec)}>
                      Eliminar
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Modal de importación CSV (RF-REG-05) */}
      <ImportarCsvModal open={importOpen} onClose={() => setImportOpen(false)} />

      {/* Modal de confirmación para eliminar registro */}
      <Modal
        open={recordToDelete !== null}
        onClose={() => setRecordToDelete(null)}
        title="¿Eliminar este registro?"
        subtitle={
          recordToDelete
            ? `${recordToDelete.tipoSesion} · Sem ${recordToDelete.semanaNum} (${DIA_LABELS[recordToDelete.dia]}). Esta acción no se puede deshacer.`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setRecordToDelete(null)} disabled={deleting}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={() => void handleConfirmDelete()} disabled={deleting}>
            {deleting ? 'Eliminando...' : 'Sí, eliminar'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
