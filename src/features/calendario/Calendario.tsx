import { actions } from 'astro:actions';
import { useMemo, useRef, useState } from 'react';
import { Banner, Button, Card, Modal, Pill, TextoEnriquecido } from '@/components/ui';
import type { CardAccent } from '@/components/ui';
import {
  PHASE_LIST,
  PHASE_META,
  WEEKS,
  getPhaseForWeek,
  getRunningWeek,
  getSesiones,
  getWeekMeta,
} from '@/data/plan';
import type {
  PhaseNumber,
  SessionCardType,
  SessionDayId,
  SessionTagVariant,
  WeekCycleType,
  WeekNumber,
} from '@/data/plan';
import { buildCalendarRegisterUrl } from '@/features/progreso/prefill';
import { getSuggestedCycleForWeek } from './week';

const CARD_ACCENT_BY_TYPE: Record<SessionCardType, CardAccent> = {
  'strength-day': 'navy',
  'run-day': 'teal',
  'coast-day': 'sky',
  'rest-day': 'muted',
};

const TAG_CLASS_BY_VARIANT: Record<SessionTagVariant, string> = {
  'tag-sierra': 'bg-slate-100 text-slate-800 border-slate-200',
  'tag-costa': 'bg-sky-100 text-sky-900 border-sky-200',
  'tag-montana': 'bg-amber-100 text-amber-900 border-amber-200',
};

const FIRST_WEEK_OF_PHASE: Record<PhaseNumber, WeekNumber> = {
  1: 1,
  2: 5,
  3: 9,
};

type WeekChecks = Partial<Record<SessionDayId, boolean>>;
type ChecksByWeekMap = Partial<Record<WeekNumber, WeekChecks>>;

function arrayToWeekChecks(sesiones: readonly SessionDayId[]): WeekChecks {
  const result: WeekChecks = {};
  for (const id of sesiones) {
    result[id] = true;
  }
  return result;
}

export interface CalendarioProps {
  isAuthenticated: boolean;
  initialWeek: WeekNumber;
  initialCycle: WeekCycleType;
  initialChecks: SessionDayId[];
  fechaInicioPlan: string | null;
  fechaPrimerViaje: string | null;
  isPersonalizedWeek: boolean;
}

export function Calendario({
  isAuthenticated,
  initialWeek,
  initialCycle,
  initialChecks,
  fechaInicioPlan,
  fechaPrimerViaje,
  isPersonalizedWeek,
}: CalendarioProps) {
  const [week, setWeek] = useState<WeekNumber>(initialWeek);
  const [cycle, setCycle] = useState<WeekCycleType>(initialCycle);
  const [checksByWeek, setChecksByWeek] = useState<ChecksByWeekMap>(() => ({
    [initialWeek]: arrayToWeekChecks(initialChecks),
  }));
  const [loadingWeek, setLoadingWeek] = useState(false);
  const [savingSessions, setSavingSessions] = useState<Partial<Record<SessionDayId, boolean>>>({});
  const [resetting, setResetting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadRequestIdRef = useRef(0);

  const phase = getPhaseForWeek(week);
  const phaseMeta = PHASE_META[phase];
  const weekMeta = getWeekMeta(week);
  const runningWeek = getRunningWeek(week);

  const suggestedCycle = useMemo(
    () =>
      getSuggestedCycleForWeek(week, {
        fechaInicioPlan,
        fechaPrimerViaje,
      }),
    [week, fechaInicioPlan, fechaPrimerViaje],
  );

  const sesiones = useMemo(() => getSesiones(week, cycle), [week, cycle]);

  const currentChecks: WeekChecks = isAuthenticated ? (checksByWeek[week] ?? {}) : {};
  const completedCount = sesiones.filter((s) => Boolean(currentChecks[s.id])).length;
  const progressPct = Math.round((completedCount / sesiones.length) * 100);

  const selectWeek = async (nextWeek: WeekNumber) => {
    setWeek(nextWeek);
    setErrorMessage(null);

    if (!isAuthenticated) {
      return;
    }

    const requestId = loadRequestIdRef.current + 1;
    loadRequestIdRef.current = requestId;
    setLoadingWeek(true);

    try {
      const { data, error } = await actions.checklist.semana({ semana: nextWeek });
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      if (error || !data) {
        setErrorMessage('Sin conexión: no se pudo cargar el progreso de esta semana.');
        return;
      }
      setChecksByWeek((prev) => ({
        ...prev,
        [nextWeek]: arrayToWeekChecks(data.sesiones),
      }));
    } catch {
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      setErrorMessage('Sin conexión: no se pudo cargar el progreso de esta semana.');
    } finally {
      if (loadRequestIdRef.current === requestId) {
        setLoadingWeek(false);
      }
    }
  };

  const toggleCheck = async (dayId: SessionDayId, checked: boolean) => {
    if (!isAuthenticated || loadingWeek || resetting) {
      return;
    }

    const targetWeek = week;
    const previousChecked = Boolean(checksByWeek[targetWeek]?.[dayId]);
    setErrorMessage(null);

    setChecksByWeek((prev) => ({
      ...prev,
      [targetWeek]: {
        ...(prev[targetWeek] ?? {}),
        [dayId]: checked,
      },
    }));
    setSavingSessions((prev) => ({ ...prev, [dayId]: true }));

    try {
      const { data, error } = await actions.checklist.marcar({
        semana: targetWeek,
        sesion: dayId,
        completada: checked,
      });

      if (error || !data) {
        setChecksByWeek((prev) => ({
          ...prev,
          [targetWeek]: {
            ...(prev[targetWeek] ?? {}),
            [dayId]: previousChecked,
          },
        }));
        setErrorMessage('Sin conexión: no se guardó');
        return;
      }

      setChecksByWeek((prev) => ({
        ...prev,
        [targetWeek]: arrayToWeekChecks(data.sesiones),
      }));
    } catch {
      setChecksByWeek((prev) => ({
        ...prev,
        [targetWeek]: {
          ...(prev[targetWeek] ?? {}),
          [dayId]: previousChecked,
        },
      }));
      setErrorMessage('Sin conexión: no se guardó');
    } finally {
      setSavingSessions((prev) => ({ ...prev, [dayId]: false }));
    }
  };

  const handleConfirmReset = async () => {
    if (!isAuthenticated || resetting) {
      return;
    }

    const targetWeek = week;
    const previousWeekChecks: WeekChecks = { ...(checksByWeek[targetWeek] ?? {}) };
    setConfirmResetOpen(false);
    setResetting(true);
    setErrorMessage(null);

    setChecksByWeek((prev) => ({
      ...prev,
      [targetWeek]: {},
    }));

    try {
      const { data, error } = await actions.checklist.reiniciar({ semana: targetWeek });
      if (error || !data) {
        setChecksByWeek((prev) => ({
          ...prev,
          [targetWeek]: previousWeekChecks,
        }));
        setErrorMessage('Sin conexión: no se guardó');
        return;
      }
      setChecksByWeek((prev) => ({
        ...prev,
        [targetWeek]: arrayToWeekChecks(data.sesiones),
      }));
    } catch {
      setChecksByWeek((prev) => ({
        ...prev,
        [targetWeek]: previousWeekChecks,
      }));
      setErrorMessage('Sin conexión: no se guardó');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Controles de Fase, Semana 1–12 y Ubicación A/B */}
      <section
        aria-label="Controles del calendario"
        className="bg-card border-border space-y-4 rounded-[var(--radius-card)] border-[1.5px] p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted text-xs font-extrabold tracking-wide uppercase">Fase:</span>
          {PHASE_LIST.map((item) => (
            <Pill
              key={item.phase}
              active={phase === item.phase}
              onClick={() => void selectWeek(FIRST_WEEK_OF_PHASE[item.phase])}
            >
              {item.label}
            </Pill>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted text-xs font-extrabold tracking-wide uppercase">
              Semana (1–12):
            </span>
            <span className="text-muted text-xs font-semibold">
              Fase derivada: <strong className="text-navy">{phaseMeta.shortLabel}</strong>
              {weekMeta.isDeload ? ' • Semana de descarga (Deload)' : ''}
            </span>
          </div>
          <div
            role="group"
            aria-label="Selector de semana 1 a 12"
            className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 lg:grid-cols-12"
          >
            {WEEKS.map((w) => {
              const isSelected = w.week === week;
              return (
                <button
                  key={w.week}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => void selectWeek(w.week)}
                  className={`flex min-h-10 cursor-pointer flex-col items-center justify-center rounded-xl border-[1.5px] px-2 py-1.5 text-xs font-bold transition-colors ${
                    isSelected
                      ? 'bg-teal-dark border-teal-dark text-white shadow-sm'
                      : w.isDeload
                        ? 'border-coral/50 hover:border-coral bg-[#FFF7ED] text-[#7C2D12]'
                        : 'bg-bg border-border text-text hover:border-teal-dark hover:text-teal-dark'
                  }`}
                >
                  <span>Sem {w.week}</span>
                  {w.isDeload && (
                    <span
                      className={`mt-0.5 rounded px-1 text-[0.65rem] font-extrabold uppercase ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-coral/15 text-[#9A3412]'
                      }`}
                    >
                      Deload
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted text-xs font-extrabold tracking-wide uppercase">
              Ubicación:
            </span>
            <Pill active={cycle === 'A'} activeVariant="coral" onClick={() => setCycle('A')}>
              🏔️ Semana A (Sierra)
            </Pill>
            <Pill active={cycle === 'B'} activeVariant="coral" onClick={() => setCycle('B')}>
              🌊 Semana B (Viaje Costa Mié-Jue)
            </Pill>
          </div>
          <div className="text-muted flex flex-wrap items-center gap-2 text-xs">
            <span>
              {isPersonalizedWeek
                ? `Ciclo sugerido según tu perfil en Sem ${week}: `
                : `Ciclo sugerido por plan en Sem ${week}: `}
              <strong className="text-navy">
                {suggestedCycle === 'A' ? 'Semana A (Sierra)' : 'Semana B (Viaje Costa)'}
              </strong>
            </span>
            {cycle !== suggestedCycle && (
              <button
                type="button"
                onClick={() => setCycle(suggestedCycle)}
                className="text-teal-dark hover:text-navy cursor-pointer font-bold underline underline-offset-2"
              >
                Usar sugerido
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Aviso para visitantes sin sesión (RF-CAL-06) */}
      {!isAuthenticated && (
        <Banner variant="info" title="Vista de solo lectura para el checklist:">
          <span>
            Puedes explorar las 12 semanas y todos los ejercicios, pero para marcar sesiones
            completadas y guardar tu progreso necesitas iniciar sesión.{' '}
            <a
              href="/cuenta/ingresar?volver=%2Fcalendario"
              className="text-navy font-extrabold underline underline-offset-2 hover:opacity-80"
            >
              Ingresar
            </a>
          </span>
        </Banner>
      )}

      {/* Aviso de error de conexión (RF-CAL-07 / D14) */}
      {errorMessage && (
        <Banner variant="error" title="Error de conexión:">
          <span>{errorMessage}</span>
        </Banner>
      )}

      {/* Banner de Deload en Semanas 4, 8 y 12 (RF-CAL-02) */}
      {weekMeta.deload && (
        <Banner variant="warning" title={`📉 ${weekMeta.deload.title}:`}>
          <span>
            <strong>Fuerza:</strong> {weekMeta.deload.strengthGuidance} <strong>Running:</strong>{' '}
            {weekMeta.deload.runningGuidance} <strong>Fisio:</strong> {weekMeta.deload.physioNote}
          </span>
        </Banner>
      )}

      {/* Barra de progreso semanal y resumen de fase */}
      <section
        aria-label="Progreso semanal"
        className="bg-card border-border flex flex-col gap-3 rounded-[var(--radius-card)] border-[1.5px] p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-5"
      >
        <div className="space-y-1">
          <div className="text-navy text-sm font-extrabold sm:text-base">
            Progreso de esta semana: {completedCount} / {sesiones.length} sesiones{' '}
            <span className="text-muted font-semibold">
              (Sem {week} · {cycle === 'A' ? 'Semana A - Sierra' : 'Semana B - Viaje Costa'} +
              Domingo descanso)
            </span>
          </div>
          <p className="text-muted text-xs sm:text-sm">{phaseMeta.summary}</p>
          {isAuthenticated && !isPersonalizedWeek && (
            <p className="text-muted text-xs">
              Configura tu fecha de inicio del plan en{' '}
              <a
                href="/perfil"
                className="text-teal-dark hover:text-navy font-bold underline underline-offset-2"
              >
                Mi perfil
              </a>{' '}
              para abrir automáticamente en tu semana actual.
            </p>
          )}
          {loadingWeek && (
            <p className="text-teal-dark text-xs font-semibold" role="status">
              Cargando checks de la Semana {week}...
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
          <div
            role="progressbar"
            aria-label="Progreso de sesiones completadas"
            aria-valuemin={0}
            aria-valuemax={sesiones.length}
            aria-valuenow={completedCount}
            className="bg-border h-3 w-44 overflow-hidden rounded-full sm:w-48"
          >
            <div
              className="bg-teal h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={!isAuthenticated || completedCount === 0 || loadingWeek || resetting}
            onClick={() => setConfirmResetOpen(true)}
          >
            Reiniciar checks
          </Button>
        </div>
      </section>

      {/* Nota contextual de progresión específica de running de esta semana (Doc 03) */}
      <div className="border-teal/30 rounded-xl border bg-[#F0FDFA] px-4 py-3 text-xs leading-relaxed text-[#115E59] sm:text-sm">
        <strong className="font-extrabold">🏃 Detalle de Running Semana {week} (Doc 03):</strong>{' '}
        <strong>Mié:</strong> {runningWeek.wednesday} · <strong>Sáb:</strong> {runningWeek.saturday}
      </div>

      {/* Cuadrícula de 6 tarjetas de sesión (Lunes a Sábado) */}
      <section
        aria-label="Sesiones de la semana"
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
      >
        {sesiones.map((session) => {
          const isChecked = Boolean(currentChecks[session.id]);
          const isSaving = Boolean(savingSessions[session.id]);
          const checkboxId = `check-${week}-${session.id}`;
          const checkboxDisabled = !isAuthenticated || loadingWeek || resetting || isSaving;
          return (
            <Card
              key={session.id}
              accent={CARD_ACCENT_BY_TYPE[session.type]}
              className={`flex flex-col justify-between transition-colors ${
                isChecked ? 'border-teal bg-[#F0FDFA]/70' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-navy text-base font-extrabold">{session.day}</span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${TAG_CLASS_BY_VARIANT[session.tagClass]}`}
                  >
                    {session.tag}
                  </span>
                </div>

                <h2 className="text-navy mt-2 text-[0.98rem] font-extrabold">{session.title}</h2>

                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm leading-snug">
                  {session.items.map((item, idx) => (
                    <li key={`${session.id}-item-${idx}`}>
                      <TextoEnriquecido text={item} />
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-border mt-4 space-y-2.5 border-t pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted text-xs font-semibold">{session.meta}</span>
                  <label
                    htmlFor={checkboxId}
                    className={`inline-flex items-center gap-1.5 text-xs font-bold select-none ${
                      checkboxDisabled
                        ? 'text-muted cursor-not-allowed opacity-75'
                        : 'text-navy cursor-pointer'
                    }`}
                  >
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={isChecked}
                      disabled={checkboxDisabled}
                      onChange={(e) => void toggleCheck(session.id, e.target.checked)}
                      className="accent-teal-dark h-4 w-4 rounded disabled:cursor-not-allowed"
                    />
                    <span>Hecho</span>
                  </label>
                </div>
                <div className="flex justify-end">
                  <a
                    href={buildCalendarRegisterUrl(week, cycle, session.id)}
                    className="text-teal-dark hover:bg-teal-dark border-teal/35 inline-flex items-center rounded-lg border bg-[#F0FDFA] px-2.5 py-1 text-xs font-bold no-underline transition-colors hover:text-white"
                  >
                    Registrar sesión
                  </a>
                </div>
              </div>
            </Card>
          );
        })}
      </section>

      {/* Modal de confirmación para reiniciar checks (RF-CAL-05) */}
      <Modal
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="¿Reiniciar los checks de esta semana?"
        subtitle={`Se desmarcarán las ${completedCount} sesiones completadas de la Semana ${week}.`}
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setConfirmResetOpen(false)}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={() => void handleConfirmReset()} disabled={resetting}>
            Sí, reiniciar checks
          </Button>
        </div>
      </Modal>
    </div>
  );
}
