import {
  SESSION_DAY_IDS,
  getLoad,
  getPhaseForWeek,
  getRunningWeek,
  getSesiones,
  type PhaseNumber,
  type SessionDayId,
  type WeekCycleType,
  type WeekNumber,
} from '@/data/plan';
import { getDateForPlanSession } from '@/features/calendario/week';
import { stripRichText } from '@/lib/textoEnriquecido';
import { CICLO_LABELS, DIA_LABELS, type RegistroInput } from './registroSchema';

export interface SessionPrefillParams {
  semana: WeekNumber;
  ciclo: WeekCycleType;
  dia: SessionDayId;
  fechaInicioPlan?: string | null;
}

export interface SessionPrefillResult {
  initialValues: Partial<RegistroInput>;
  summary: string;
}

function stripLeadingSymbol(text: string): string {
  return text.replace(/^[^\p{L}\p{N}]+/u, '').trim();
}

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

function buildReferenceLoad(
  dia: SessionDayId,
  phase: PhaseNumber,
  ciclo: WeekCycleType,
): string | null {
  switch (dia) {
    case 'lun':
      return truncate(
        `Ref: Copa ${getLoad('sentadilla_copa', phase)} | RDL ${getLoad('peso_muerto_rumano', phase)} | Zanc ${getLoad('zancada_atras', phase)} | Puente ${getLoad('puente_gluteo', phase)}`,
        255,
      );
    case 'mar':
      return truncate(
        `Ref: Floor ${getLoad('floor_press', phase)} | Remo ${getLoad('remo_barra', phase)} | Mil ${getLoad('press_militar', phase)} | Lat ${getLoad('elevaciones_laterales', phase)}`,
        255,
      );
    case 'vie':
      return truncate(
        `Ref: RDL Manc ${getLoad('peso_muerto_rumano_mancuernas', phase)} | Split ${getLoad('split_squat', phase)} | Floor ${getLoad('floor_press', phase)} | Remo Sup ${getLoad('remo_barra_supino', phase)}`,
        255,
      );
    case 'mie':
      return truncate(`Ref: ${getLoad('running_plano', phase)}`, 255);
    case 'sab':
      return truncate(
        `Ref: Subida ${getLoad('running_subida', phase)} | Bajada ${getLoad('running_bajada', phase)}`,
        255,
      );
    case 'jue':
      return ciclo === 'B' ? 'Peso corporal (rutina hotel / trote suave)' : null;
  }
}

export function buildCalendarRegisterUrl(
  semana: WeekNumber,
  ciclo: WeekCycleType,
  dia: SessionDayId,
): string {
  const params = new URLSearchParams({
    semana: String(semana),
    ciclo,
    dia,
  });
  return `/progreso/nuevo?${params.toString()}`;
}

export function parsePrefillQueryParams(
  searchParams: URLSearchParams,
): Pick<SessionPrefillParams, 'semana' | 'ciclo' | 'dia'> | null {
  const rawSemana = searchParams.get('semana');
  const rawCiclo = searchParams.get('ciclo');
  const rawDia = searchParams.get('dia');

  if (!rawSemana || !rawCiclo || !rawDia) {
    return null;
  }

  const semanaNum = Number(rawSemana);
  if (!Number.isInteger(semanaNum) || semanaNum < 1 || semanaNum > 12) {
    return null;
  }

  if (rawCiclo !== 'A' && rawCiclo !== 'B') {
    return null;
  }

  if (!SESSION_DAY_IDS.includes(rawDia as SessionDayId)) {
    return null;
  }

  return {
    semana: semanaNum as WeekNumber,
    ciclo: rawCiclo,
    dia: rawDia as SessionDayId,
  };
}

/**
 * Construye los valores precargados del formulario de registro a partir de una tarjeta
 * del calendario leyendo exclusivamente desde la fuente única `data/plan/` (RF-CAL-08 / RF-CON-03).
 */
export function buildSessionPrefill({
  semana,
  ciclo,
  dia,
  fechaInicioPlan = null,
}: SessionPrefillParams): SessionPrefillResult {
  const phase = getPhaseForWeek(semana);
  const sesiones = getSesiones(semana, ciclo);
  const session = sesiones.find((s) => s.id === dia)!;
  const runningWeek = getRunningWeek(semana);

  const tipoSesion = truncate(stripLeadingSymbol(session.title), 80);
  const lugarAltitud = truncate(stripLeadingSymbol(session.tag), 80);
  const plainItems = session.items.map((item) => stripLeadingSymbol(stripRichText(item)));

  let detalle: string;
  if (dia === 'mie') {
    detalle = `Sem ${semana}: ${stripLeadingSymbol(runningWeek.wednesday)} — ${plainItems.join(' / ')}`;
  } else if (dia === 'sab') {
    detalle = `Sem ${semana}: ${stripLeadingSymbol(runningWeek.saturday)} — ${plainItems.join(' / ')}`;
  } else if (dia === 'jue') {
    detalle = `${plainItems.join(' / ')} (${stripLeadingSymbol(runningWeek.thursday)})`;
  } else {
    detalle = plainItems.join(' / ');
  }

  const cargaPrincipal = buildReferenceLoad(dia, phase, ciclo);
  const fecha = getDateForPlanSession(fechaInicioPlan, semana, dia);

  const initialValues: Partial<RegistroInput> = {
    semanaNum: semana,
    fase: phase,
    ciclo,
    dia,
    fecha,
    tipoSesion,
    lugarAltitud,
    detalle: truncate(detalle, 5000),
    cargaPrincipal,
  };

  const summary = `Semana ${semana} (Fase ${phase} · ${CICLO_LABELS[ciclo]}) — ${DIA_LABELS[dia]}: ${tipoSesion}. Puedes ajustar cualquier campo antes de guardar.`;

  return {
    initialValues,
    summary,
  };
}
