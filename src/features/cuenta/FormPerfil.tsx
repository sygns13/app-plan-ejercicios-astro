import { actions, isInputError } from 'astro:actions';
import { useState, type SyntheticEvent } from 'react';
import { Banner, Button, Card } from '@/components/ui';
import type { PerfilAtletaDTO } from '@/lib/db/perfil';
import type { AvatarOption } from '@/lib/db/schema/dominio';
import { BotonSalir } from './BotonSalir';
import type { VelocidadPreferida } from './perfilSchema';

export interface FormPerfilProps {
  initialProfile: PerfilAtletaDTO;
}

type FieldErrors = Partial<Record<string, string>>;

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-text shadow-2xs transition-colors focus:border-teal-dark focus:outline-2 focus:outline-teal';

export function FormPerfil({ initialProfile }: FormPerfilProps) {
  const [nombre, setNombre] = useState(initialProfile.nombre);
  const [fechaNacimiento, setFechaNacimiento] = useState(initialProfile.fechaNacimiento ?? '');
  const [estaturaCm, setEstaturaCm] = useState(
    initialProfile.estaturaCm !== null ? String(initialProfile.estaturaCm) : '',
  );
  const [pesoInicialKg, setPesoInicialKg] = useState(
    initialProfile.pesoInicialKg !== null ? String(initialProfile.pesoInicialKg) : '',
  );
  const [avatar, setAvatar] = useState<AvatarOption>(initialProfile.avatar);
  const [fechaInicioPlan, setFechaInicioPlan] = useState(initialProfile.fechaInicioPlan ?? '');
  const [fechaPrimerViaje, setFechaPrimerViaje] = useState(initialProfile.fechaPrimerViaje ?? '');
  const [vozActiva, setVozActiva] = useState(initialProfile.vozActiva);
  const [velocidadPreferida, setVelocidadPreferida] = useState<VelocidadPreferida>(
    initialProfile.velocidadPreferida,
  );

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [statusMessage, setStatusMessage] = useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setStatusMessage(null);
    setSaving(true);

    try {
      const { data, error } = await actions.perfil.actualizar({
        nombre,
        fechaNacimiento: fechaNacimiento || null,
        estaturaCm: estaturaCm === '' ? null : Number(estaturaCm),
        pesoInicialKg: pesoInicialKg === '' ? null : Number(pesoInicialKg),
        avatar,
        fechaInicioPlan: fechaInicioPlan || null,
        fechaPrimerViaje: fechaPrimerViaje || null,
        vozActiva,
        velocidadPreferida,
      });

      if (error) {
        if (isInputError(error)) {
          const nextErrors: FieldErrors = {};
          for (const [key, messages] of Object.entries(error.fields)) {
            if (messages && messages.length > 0) {
              nextErrors[key] = messages[0];
            }
          }
          setFieldErrors(nextErrors);
          setStatusMessage({
            variant: 'error',
            text: 'Revisa los campos marcados antes de guardar.',
          });
        } else {
          setStatusMessage({
            variant: 'error',
            text: error.message || 'No se pudieron guardar los cambios.',
          });
        }
        return;
      }

      if (data) {
        setNombre(data.nombre);
        setFechaNacimiento(data.fechaNacimiento ?? '');
        setEstaturaCm(data.estaturaCm !== null ? String(data.estaturaCm) : '');
        setPesoInicialKg(data.pesoInicialKg !== null ? String(data.pesoInicialKg) : '');
        setAvatar(data.avatar);
        setFechaInicioPlan(data.fechaInicioPlan ?? '');
        setFechaPrimerViaje(data.fechaPrimerViaje ?? '');
        setVozActiva(data.vozActiva);
        setVelocidadPreferida(data.velocidadPreferida);
      }

      setStatusMessage({
        variant: 'success',
        text: 'Perfil actualizado correctamente. Los cambios se reflejarán en el encabezado y en el plan.',
      });
    } catch {
      setStatusMessage({
        variant: 'error',
        text: 'Sin conexión: no se pudieron guardar los cambios.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card accent="teal">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-muted text-xs font-bold tracking-wide uppercase">Cuenta activa</p>
            <p className="text-navy mt-0.5 text-base font-extrabold">{initialProfile.email}</p>
          </div>
          <BotonSalir variant="secondary" size="sm" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-6">
          {statusMessage && (
            <Banner
              variant={statusMessage.variant}
              title={statusMessage.variant === 'success' ? 'Listo:' : 'Error:'}
            >
              {statusMessage.text}
            </Banner>
          )}

          <fieldset className="space-y-4">
            <legend className="text-navy text-base font-extrabold">Datos personales</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="perfil-nombre" className="text-navy block text-sm font-bold">
                  Nombre
                </label>
                <input
                  id="perfil-nombre"
                  name="nombre"
                  type="text"
                  autoComplete="name"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.nombre)}
                  aria-describedby={fieldErrors.nombre ? 'perfil-nombre-error' : undefined}
                  className={INPUT_CLASS}
                />
                {fieldErrors.nombre && (
                  <p id="perfil-nombre-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                    {fieldErrors.nombre}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="perfil-nacimiento" className="text-navy block text-sm font-bold">
                  Fecha de nacimiento
                </label>
                <input
                  id="perfil-nacimiento"
                  name="fechaNacimiento"
                  type="date"
                  value={fechaNacimiento}
                  onChange={(e) => setFechaNacimiento(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.fechaNacimiento)}
                  aria-describedby={
                    fieldErrors.fechaNacimiento ? 'perfil-nacimiento-error' : undefined
                  }
                  className={INPUT_CLASS}
                />
                {fieldErrors.fechaNacimiento && (
                  <p
                    id="perfil-nacimiento-error"
                    className="mt-1 text-xs font-semibold text-[#B91C1C]"
                  >
                    {fieldErrors.fechaNacimiento}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="perfil-estatura" className="text-navy block text-sm font-bold">
                  Estatura (cm)
                </label>
                <input
                  id="perfil-estatura"
                  name="estaturaCm"
                  type="number"
                  inputMode="numeric"
                  min={100}
                  max={230}
                  step={1}
                  placeholder="Ej. 165"
                  value={estaturaCm}
                  onChange={(e) => setEstaturaCm(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.estaturaCm)}
                  aria-describedby={fieldErrors.estaturaCm ? 'perfil-estatura-error' : undefined}
                  className={INPUT_CLASS}
                />
                {fieldErrors.estaturaCm && (
                  <p
                    id="perfil-estatura-error"
                    className="mt-1 text-xs font-semibold text-[#B91C1C]"
                  >
                    {fieldErrors.estaturaCm}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="perfil-peso" className="text-navy block text-sm font-bold">
                  Peso inicial (kg)
                </label>
                <input
                  id="perfil-peso"
                  name="pesoInicialKg"
                  type="number"
                  inputMode="decimal"
                  min={30}
                  max={250}
                  step={0.1}
                  placeholder="Ej. 78"
                  value={pesoInicialKg}
                  onChange={(e) => setPesoInicialKg(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.pesoInicialKg)}
                  aria-describedby={fieldErrors.pesoInicialKg ? 'perfil-peso-error' : undefined}
                  className={INPUT_CLASS}
                />
                {fieldErrors.pesoInicialKg && (
                  <p id="perfil-peso-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                    {fieldErrors.pesoInicialKg}
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-4 border-t border-slate-200 pt-5">
            <legend className="text-navy text-base font-extrabold">Fechas del plan</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="perfil-inicio-plan" className="text-navy block text-sm font-bold">
                  Fecha de inicio del plan
                </label>
                <input
                  id="perfil-inicio-plan"
                  name="fechaInicioPlan"
                  type="date"
                  value={fechaInicioPlan}
                  onChange={(e) => setFechaInicioPlan(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.fechaInicioPlan)}
                  aria-describedby={
                    fieldErrors.fechaInicioPlan
                      ? 'perfil-inicio-plan-error'
                      : 'perfil-inicio-plan-help'
                  }
                  className={INPUT_CLASS}
                />
                <p id="perfil-inicio-plan-help" className="text-muted mt-1 text-xs">
                  Se usa para abrir el calendario en tu semana actual (1–12).
                </p>
                {fieldErrors.fechaInicioPlan && (
                  <p
                    id="perfil-inicio-plan-error"
                    className="mt-1 text-xs font-semibold text-[#B91C1C]"
                  >
                    {fieldErrors.fechaInicioPlan}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="perfil-primer-viaje" className="text-navy block text-sm font-bold">
                  Fecha del primer viaje a la costa
                </label>
                <input
                  id="perfil-primer-viaje"
                  name="fechaPrimerViaje"
                  type="date"
                  value={fechaPrimerViaje}
                  onChange={(e) => setFechaPrimerViaje(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.fechaPrimerViaje)}
                  aria-describedby={
                    fieldErrors.fechaPrimerViaje
                      ? 'perfil-primer-viaje-error'
                      : 'perfil-primer-viaje-help'
                  }
                  className={INPUT_CLASS}
                />
                <p id="perfil-primer-viaje-help" className="text-muted mt-1 text-xs">
                  Alterna automáticamente Semana A (Sierra) y Semana B (Viaje Costa).
                </p>
                {fieldErrors.fechaPrimerViaje && (
                  <p
                    id="perfil-primer-viaje-error"
                    className="mt-1 text-xs font-semibold text-[#B91C1C]"
                  >
                    {fieldErrors.fechaPrimerViaje}
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-4 border-t border-slate-200 pt-5">
            <legend className="text-navy text-base font-extrabold">
              Preferencias del estudio 3D
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="perfil-avatar" className="text-navy block text-sm font-bold">
                  Avatar preferido
                </label>
                <select
                  id="perfil-avatar"
                  name="avatar"
                  value={avatar}
                  onChange={(e) => setAvatar(e.target.value as AvatarOption)}
                  aria-invalid={Boolean(fieldErrors.avatar)}
                  className={INPUT_CLASS}
                >
                  <option value="hombre">Hombre</option>
                  <option value="mujer">Mujer</option>
                </select>
                {fieldErrors.avatar && (
                  <p className="mt-1 text-xs font-semibold text-[#B91C1C]">{fieldErrors.avatar}</p>
                )}
              </div>

              <div>
                <label htmlFor="perfil-velocidad" className="text-navy block text-sm font-bold">
                  Velocidad preferida
                </label>
                <select
                  id="perfil-velocidad"
                  name="velocidadPreferida"
                  value={String(velocidadPreferida)}
                  onChange={(e) =>
                    setVelocidadPreferida(Number(e.target.value) as VelocidadPreferida)
                  }
                  aria-invalid={Boolean(fieldErrors.velocidadPreferida)}
                  className={INPUT_CLASS}
                >
                  <option value="0.5">0.5× (Cámara lenta)</option>
                  <option value="1">1.0× (Tempo real)</option>
                  <option value="1.5">1.5× (Rápida)</option>
                </select>
                {fieldErrors.velocidadPreferida && (
                  <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                    {fieldErrors.velocidadPreferida}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                  <input
                    id="perfil-voz"
                    name="vozActiva"
                    type="checkbox"
                    checked={vozActiva}
                    onChange={(e) => setVozActiva(e.target.checked)}
                    className="accent-teal-dark h-4 w-4 rounded"
                  />
                  <span className="text-navy text-sm font-semibold">
                    Activar indicaciones de voz en español durante el conteo del estudio 3D
                  </span>
                </label>
              </div>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <Button type="submit" variant="primary" size="lg" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar perfil'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
