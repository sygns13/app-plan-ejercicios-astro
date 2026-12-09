import { actions, isInputError } from 'astro:actions';
import { useState, type SyntheticEvent } from 'react';
import { Banner, Button, Card } from '@/components/ui';
import { WEEK_NUMBERS, getPhaseForWeek } from '@/data/plan';
import {
  cicloValues,
  diaRegistroValues,
  type CicloTipo,
  type DiaRegistro,
} from '@/lib/db/schema/dominio';
import {
  CICLO_LABELS,
  DIA_LABELS,
  FASE_LABELS,
  registroInputSchema,
  type RegistroInput,
} from './registroSchema';

export interface FormularioProgresoProps {
  mode: 'crear' | 'editar';
  recordId?: number;
  initialValues?: Partial<RegistroInput>;
  prefillSummary?: string | null;
}

type FieldErrors = Partial<Record<string, string>>;

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-text shadow-2xs transition-colors focus:border-teal-dark focus:outline-2 focus:outline-teal';

const COMMON_SESSION_TYPES = [
  'Fuerza 1 - Pierna y Core',
  'Fuerza 2 - Tren Superior',
  'Fuerza 3 - Full Body',
  'Running 1 - CaCo',
  'Running 1 - Continuo',
  'Running 1 - Costa',
  'Running 2 - CaCo',
  'Running 2 - Montana Base',
  'Running 2 - META MONTANA',
  'Descanso Activo / Movilidad',
  'Movilidad Hotel / Trote Opc',
  'Descanso Total',
] as const;

const COMMON_LOCATIONS = [
  'Casa (3000m)',
  'Calle Sierra (3000m)',
  'Costa (0m)',
  'Montana (3000m+)',
] as const;

function toInputString(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function Formulario({
  mode,
  recordId,
  initialValues = {},
  prefillSummary = null,
}: FormularioProgresoProps) {
  const defaultWeek = initialValues.semanaNum ?? 1;
  const [semanaNum, setSemanaNum] = useState<number>(defaultWeek);
  const [ciclo, setCiclo] = useState<CicloTipo>(initialValues.ciclo ?? 'A');
  const [fecha, setFecha] = useState<string>(initialValues.fecha ?? '');
  const [dia, setDia] = useState<DiaRegistro>(initialValues.dia ?? 'lun');
  const [tipoSesion, setTipoSesion] = useState<string>(initialValues.tipoSesion ?? '');
  const [lugarAltitud, setLugarAltitud] = useState<string>(initialValues.lugarAltitud ?? '');
  const [duracionMin, setDuracionMin] = useState<string>(toInputString(initialValues.duracionMin));
  const [rpe, setRpe] = useState<string>(toInputString(initialValues.rpe));
  const [pesoCorporalKg, setPesoCorporalKg] = useState<string>(
    toInputString(initialValues.pesoCorporalKg),
  );
  const [cinturaCm, setCinturaCm] = useState<string>(toInputString(initialValues.cinturaCm));
  const [detalle, setDetalle] = useState<string>(initialValues.detalle ?? '');
  const [cargaPrincipal, setCargaPrincipal] = useState<string>(initialValues.cargaPrincipal ?? '');
  const [dolorArticular, setDolorArticular] = useState<string>(
    toInputString(initialValues.dolorArticular),
  );
  const [notas, setNotas] = useState<string>(initialValues.notas ?? '');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [statusError, setStatusError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fase = getPhaseForWeek(semanaNum);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setStatusError(null);

    const rawCandidate = {
      semanaNum,
      fase,
      ciclo,
      fecha: fecha.trim() || null,
      dia,
      tipoSesion,
      lugarAltitud: lugarAltitud.trim() || null,
      duracionMin: duracionMin.trim() === '' ? null : duracionMin.trim(),
      rpe: rpe.trim() === '' ? null : rpe.trim(),
      pesoCorporalKg: pesoCorporalKg.trim() === '' ? null : pesoCorporalKg.trim(),
      cinturaCm: cinturaCm.trim() === '' ? null : cinturaCm.trim(),
      detalle: detalle.trim() || null,
      cargaPrincipal: cargaPrincipal.trim() || null,
      dolorArticular: dolorArticular.trim() === '' ? null : dolorArticular.trim(),
      notas: notas.trim() || null,
    };

    const parsed = registroInputSchema.safeParse(rawCandidate);
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] ? String(issue.path[0]) : 'general';
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setStatusError('Revisa los campos marcados antes de guardar el registro.');
      return;
    }

    setSaving(true);
    try {
      const response =
        mode === 'editar' && recordId !== undefined
          ? await actions.registro.actualizar({
              id: recordId,
              ...parsed.data,
            })
          : await actions.registro.crear(parsed.data);

      if (response.error) {
        if (isInputError(response.error)) {
          const nextErrors: FieldErrors = {};
          for (const [key, messages] of Object.entries(response.error.fields)) {
            if (messages && messages.length > 0) {
              nextErrors[key] = messages[0];
            }
          }
          setFieldErrors(nextErrors);
          setStatusError('Revisa los campos marcados antes de guardar el registro.');
        } else {
          setStatusError(response.error.message || 'No se pudo guardar el registro.');
        }
        return;
      }

      const flag = mode === 'editar' ? 'actualizado' : 'creado';
      window.location.assign(`/progreso?guardado=${flag}`);
    } catch {
      setStatusError('Sin conexión: no se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card accent="teal">
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
        {prefillSummary && (
          <Banner variant="info" title="Sesión precargada desde el calendario:">
            <span>{prefillSummary}</span>
          </Banner>
        )}

        {statusError && (
          <Banner variant="error" title="No se pudo guardar:">
            <span>{statusError}</span>
          </Banner>
        )}

        <fieldset className="space-y-4">
          <legend className="text-navy text-base font-extrabold">Ubicación en el plan</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="reg-semana" className="text-navy block text-sm font-bold">
                Semana (1–12)
              </label>
              <select
                id="reg-semana"
                name="semanaNum"
                value={semanaNum}
                onChange={(e) => setSemanaNum(Number(e.target.value))}
                aria-invalid={Boolean(fieldErrors.semanaNum)}
                aria-describedby={fieldErrors.semanaNum ? 'reg-semana-error' : undefined}
                className={INPUT_CLASS}
              >
                {WEEK_NUMBERS.map((w) => (
                  <option key={w} value={w}>
                    Semana {w}
                  </option>
                ))}
              </select>
              {fieldErrors.semanaNum && (
                <p id="reg-semana-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.semanaNum}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-fase" className="text-navy block text-sm font-bold">
                Fase (derivada)
              </label>
              <input
                id="reg-fase"
                name="fase"
                type="text"
                readOnly
                value={FASE_LABELS[fase]}
                className={`${INPUT_CLASS} bg-slate-50 font-semibold text-slate-700`}
              />
              {fieldErrors.fase && (
                <p className="mt-1 text-xs font-semibold text-[#B91C1C]">{fieldErrors.fase}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-ciclo" className="text-navy block text-sm font-bold">
                Ciclo / Ubicación
              </label>
              <select
                id="reg-ciclo"
                name="ciclo"
                value={ciclo}
                onChange={(e) => setCiclo(e.target.value as CicloTipo)}
                aria-invalid={Boolean(fieldErrors.ciclo)}
                aria-describedby={fieldErrors.ciclo ? 'reg-ciclo-error' : undefined}
                className={INPUT_CLASS}
              >
                {cicloValues.map((c) => (
                  <option key={c} value={c}>
                    {CICLO_LABELS[c]}
                  </option>
                ))}
              </select>
              {fieldErrors.ciclo && (
                <p id="reg-ciclo-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.ciclo}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-fecha" className="text-navy block text-sm font-bold">
                Fecha (opcional)
              </label>
              <input
                id="reg-fecha"
                name="fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                aria-invalid={Boolean(fieldErrors.fecha)}
                aria-describedby={fieldErrors.fecha ? 'reg-fecha-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.fecha && (
                <p id="reg-fecha-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.fecha}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-dia" className="text-navy block text-sm font-bold">
                Día
              </label>
              <select
                id="reg-dia"
                name="dia"
                value={dia}
                onChange={(e) => setDia(e.target.value as DiaRegistro)}
                aria-invalid={Boolean(fieldErrors.dia)}
                aria-describedby={fieldErrors.dia ? 'reg-dia-error' : undefined}
                className={INPUT_CLASS}
              >
                {diaRegistroValues.map((d) => (
                  <option key={d} value={d}>
                    {DIA_LABELS[d]}
                  </option>
                ))}
              </select>
              {fieldErrors.dia && (
                <p id="reg-dia-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.dia}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-4 border-t border-slate-200 pt-5">
          <legend className="text-navy text-base font-extrabold">Sesión y esfuerzo</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="reg-tipo" className="text-navy block text-sm font-bold">
                Tipo de sesión *
              </label>
              <input
                id="reg-tipo"
                name="tipoSesion"
                type="text"
                list="tipos-sesion-sugeridos"
                required
                maxLength={80}
                placeholder="Ej. Fuerza 1 - Pierna y Core"
                value={tipoSesion}
                onChange={(e) => setTipoSesion(e.target.value)}
                aria-invalid={Boolean(fieldErrors.tipoSesion)}
                aria-describedby={fieldErrors.tipoSesion ? 'reg-tipo-error' : undefined}
                className={INPUT_CLASS}
              />
              <datalist id="tipos-sesion-sugeridos">
                {COMMON_SESSION_TYPES.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
              {fieldErrors.tipoSesion && (
                <p id="reg-tipo-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.tipoSesion}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-lugar" className="text-navy block text-sm font-bold">
                Lugar / Altitud
              </label>
              <input
                id="reg-lugar"
                name="lugarAltitud"
                type="text"
                list="lugares-sugeridos"
                maxLength={80}
                placeholder="Ej. Casa (3000m)"
                value={lugarAltitud}
                onChange={(e) => setLugarAltitud(e.target.value)}
                aria-invalid={Boolean(fieldErrors.lugarAltitud)}
                aria-describedby={fieldErrors.lugarAltitud ? 'reg-lugar-error' : undefined}
                className={INPUT_CLASS}
              />
              <datalist id="lugares-sugeridos">
                {COMMON_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
              {fieldErrors.lugarAltitud && (
                <p id="reg-lugar-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.lugarAltitud}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-duracion" className="text-navy block text-sm font-bold">
                Duración (min)
              </label>
              <input
                id="reg-duracion"
                name="duracionMin"
                type="number"
                inputMode="numeric"
                min={0}
                max={1440}
                step={1}
                placeholder="Ej. 50"
                value={duracionMin}
                onChange={(e) => setDuracionMin(e.target.value)}
                aria-invalid={Boolean(fieldErrors.duracionMin)}
                aria-describedby={fieldErrors.duracionMin ? 'reg-duracion-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.duracionMin && (
                <p id="reg-duracion-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.duracionMin}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-rpe" className="text-navy block text-sm font-bold">
                RPE (1–10)
              </label>
              <input
                id="reg-rpe"
                name="rpe"
                type="number"
                inputMode="decimal"
                min={1}
                max={10}
                step={0.5}
                placeholder="Ej. 7.5"
                value={rpe}
                onChange={(e) => setRpe(e.target.value)}
                aria-invalid={Boolean(fieldErrors.rpe)}
                aria-describedby={fieldErrors.rpe ? 'reg-rpe-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.rpe && (
                <p id="reg-rpe-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.rpe}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-dolor" className="text-navy block text-sm font-bold">
                Dolor articular (0–10)
              </label>
              <input
                id="reg-dolor"
                name="dolorArticular"
                type="number"
                inputMode="numeric"
                min={0}
                max={10}
                step={1}
                placeholder="0 = sin dolor"
                value={dolorArticular}
                onChange={(e) => setDolorArticular(e.target.value)}
                aria-invalid={Boolean(fieldErrors.dolorArticular)}
                aria-describedby={fieldErrors.dolorArticular ? 'reg-dolor-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.dolorArticular && (
                <p id="reg-dolor-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.dolorArticular}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-4 border-t border-slate-200 pt-5">
          <legend className="text-navy text-base font-extrabold">
            Seguimiento corporal (opcional)
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-peso" className="text-navy block text-sm font-bold">
                Peso corporal (kg)
              </label>
              <input
                id="reg-peso"
                name="pesoCorporalKg"
                type="number"
                inputMode="decimal"
                min={30}
                max={250}
                step={0.1}
                placeholder="Ej. 78.0"
                value={pesoCorporalKg}
                onChange={(e) => setPesoCorporalKg(e.target.value)}
                aria-invalid={Boolean(fieldErrors.pesoCorporalKg)}
                aria-describedby={fieldErrors.pesoCorporalKg ? 'reg-peso-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.pesoCorporalKg && (
                <p id="reg-peso-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.pesoCorporalKg}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-cintura" className="text-navy block text-sm font-bold">
                Cintura (cm)
              </label>
              <input
                id="reg-cintura"
                name="cinturaCm"
                type="number"
                inputMode="decimal"
                min={40}
                max={200}
                step={0.1}
                placeholder="Ej. 84.5"
                value={cinturaCm}
                onChange={(e) => setCinturaCm(e.target.value)}
                aria-invalid={Boolean(fieldErrors.cinturaCm)}
                aria-describedby={fieldErrors.cinturaCm ? 'reg-cintura-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.cinturaCm && (
                <p id="reg-cintura-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.cinturaCm}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-4 border-t border-slate-200 pt-5">
          <legend className="text-navy text-base font-extrabold">Detalle y sensaciones</legend>
          <div className="space-y-4">
            <div>
              <label htmlFor="reg-detalle" className="text-navy block text-sm font-bold">
                Detalle de ejercicios o running
              </label>
              <textarea
                id="reg-detalle"
                name="detalle"
                rows={3}
                maxLength={5000}
                placeholder="Ej. Sentadilla Copa / RDL / Zancadas / Puente / Gemelos / Rodillo"
                value={detalle}
                onChange={(e) => setDetalle(e.target.value)}
                aria-invalid={Boolean(fieldErrors.detalle)}
                aria-describedby={fieldErrors.detalle ? 'reg-detalle-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.detalle && (
                <p id="reg-detalle-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.detalle}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-carga" className="text-navy block text-sm font-bold">
                Carga principal (kg)
              </label>
              <input
                id="reg-carga"
                name="cargaPrincipal"
                type="text"
                maxLength={255}
                placeholder="Ej. Ref: Copa 10-12kg | RDL 20-25kg | Zanc 5kg c/u"
                value={cargaPrincipal}
                onChange={(e) => setCargaPrincipal(e.target.value)}
                aria-invalid={Boolean(fieldErrors.cargaPrincipal)}
                aria-describedby={fieldErrors.cargaPrincipal ? 'reg-carga-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.cargaPrincipal && (
                <p id="reg-carga-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.cargaPrincipal}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-notas" className="text-navy block text-sm font-bold">
                Notas y sensaciones
              </label>
              <textarea
                id="reg-notas"
                name="notas"
                rows={3}
                maxLength={5000}
                placeholder="Ej. Ritmo conversacional, buenas sensaciones en rodillas"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                aria-invalid={Boolean(fieldErrors.notas)}
                aria-describedby={fieldErrors.notas ? 'reg-notas-error' : undefined}
                className={INPUT_CLASS}
              />
              {fieldErrors.notas && (
                <p id="reg-notas-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                  {fieldErrors.notas}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <a
            href="/progreso"
            className="text-muted hover:text-navy text-sm font-bold underline underline-offset-2"
          >
            ← Volver al listado
          </a>
          <Button type="submit" variant="primary" size="lg" disabled={saving}>
            {saving ? 'Guardando...' : mode === 'editar' ? 'Guardar cambios' : 'Guardar registro'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
