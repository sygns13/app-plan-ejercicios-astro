const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

export function calculateAgeYears(birthDateIso: string, today: Date = new Date()): number | null {
  if (!isValidIsoDate(birthDateIso)) {
    return null;
  }
  const [yearStr, monthStr, dayStr] = birthDateIso.split('-');
  const birthYear = Number(yearStr);
  const birthMonth = Number(monthStr);
  const birthDay = Number(dayStr);

  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const currentDay = today.getDate();

  let age = currentYear - birthYear;
  if (currentMonth < birthMonth || (currentMonth === birthMonth && currentDay < birthDay)) {
    age -= 1;
  }
  if (age < 0 || age > 130) {
    return null;
  }
  return age;
}

export function formatHeightMeters(estaturaCm: number): string {
  return `${(estaturaCm / 100).toFixed(2)} m`;
}

export function formatWeightKg(pesoKg: number | string): string {
  const numeric = typeof pesoKg === 'string' ? Number(pesoKg) : pesoKg;
  if (!Number.isFinite(numeric)) {
    return '';
  }
  const formatted = Number.isInteger(numeric)
    ? String(numeric)
    : numeric.toFixed(2).replace(/\.?0+$/, '');
  return `${formatted} kg`;
}

export interface BadgeProfileInput {
  fechaNacimiento: string | null;
  estaturaCm: number | null;
  pesoInicialKg: string | number | null;
}

export function buildProfileBadgeText(
  name: string,
  profile: BadgeProfileInput | null | undefined,
  today: Date = new Date(),
): string {
  const cleanName = name.trim() || 'Atleta';
  if (!profile) {
    return `${cleanName} • Completa tu perfil`;
  }

  const parts: string[] = [];

  if (profile.fechaNacimiento) {
    const age = calculateAgeYears(profile.fechaNacimiento, today);
    if (age !== null) {
      parts.push(`${age} años`);
    }
  }

  if (profile.estaturaCm !== null && profile.estaturaCm !== undefined) {
    parts.push(formatHeightMeters(profile.estaturaCm));
  }

  if (profile.pesoInicialKg !== null && profile.pesoInicialKg !== undefined) {
    const formattedWeight = formatWeightKg(profile.pesoInicialKg);
    if (formattedWeight) {
      parts.push(formattedWeight);
    }
  }

  if (parts.length === 0) {
    return `${cleanName} • Completa tu perfil`;
  }

  return `${cleanName} • ${parts.join(' • ')}`;
}
