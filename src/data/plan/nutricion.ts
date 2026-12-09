export interface MacroCardData {
  label: string;
  value: string;
  subtitle: string;
  highlight?: boolean;
}

export interface MenuDayRow {
  dayLabel: string;
  context: string;
  breakfast: string;
  lunch: string;
  periWorkout: string;
  dinner: string;
  isCoast?: boolean;
}

export interface GuideBoxItem {
  lead: string;
  body: string;
}

export interface GuideBoxData {
  title: string;
  accent: 'teal' | 'coral' | 'navy';
  items: readonly GuideBoxItem[];
}

export const MACRO_CARDS: readonly MacroCardData[] = [
  {
    label: 'Días de Entreno (5 días/sem)',
    value: '1,900 – 2,000 kcal',
    subtitle: 'Prot: 135–145 g • Carb: 185–215 g • Grasa: 55–60 g',
    highlight: true,
  },
  {
    label: 'Días de Descanso (Jue / Dom)',
    value: '1,750 – 1,850 kcal',
    subtitle: 'Prot: 130–140 g • Carb: 140–160 g • Grasa: 55–65 g',
  },
  {
    label: 'Despensa Andina / Peruana',
    value: 'Trucha • Pavita • Quinua',
    subtitle: 'Tarwi/chocho, bonito, papa sancochada, camote, palta, arándanos',
  },
  {
    label: 'Hidratación (3000m + Creatina)',
    value: '3.0 – 3.5 L / día',
    subtitle: 'Suma limón + 1/4 cdita sal tras correr en calor de costa',
  },
];

/**
 * Menú semanal peruano (8 filas: Lun–Dom, incluyendo Mié Sierra, Mié Viaje Costa y Domingo,
 * alineado a `05_guia_nutricion_recuperacion_y_validacion.md` según acuerdo Puerta F0).
 */
export const PERUVIAN_MENU_ROWS: readonly MenuDayRow[] = [
  {
    dayLabel: 'Lunes',
    context: 'Fuerza Pierna',
    breakfast: '3 huevos + 1 clara con espinaca + 1/2 taza avena + café pasado',
    lunch: 'Seco de pollo/pavita ligero + 1 taza quinua + ensalada + 1/4 palta',
    periWorkout: '1 scoop Prot. Hidrolizada + 5 g Creatina + 1 plátano',
    dinner: 'Trucha a la plancha (160 g) + brócoli/vainitas + 1 papa sancochada',
  },
  {
    dayLabel: 'Martes',
    context: 'Fuerza Torso',
    breakfast: 'Yogur griego + 40 g kiwicha/avena + arándanos + 2 huevos',
    lunch: 'Lomo saltado casero ligero + 1/2 taza arroz + papa al horno',
    periWorkout: '1 scoop Prot. Hidrolizada + 5 g Creatina + manzana',
    dinner: 'Pechuga a la plancha (160 g) + ensalada fresca con tarwi/chocho',
  },
  {
    dayLabel: 'Mié (Sierra)',
    context: 'Running 1',
    breakfast: '2 pan integral + 3 huevos revueltos + 1/4 palta + fruta',
    lunch: 'Sudado de bonito o trucha + 1 camote mediano + ensalada',
    periWorkout: '1 scoop Prot. Hidrolizada + 5 g Creatina + plátano',
    dinner: 'Saltado de pavita con verduras + 1/2 taza quinua',
  },
  {
    dayLabel: '🌊 Mié (Viaje Costa)',
    context: 'Restaurante / Hotel',
    breakfast: 'Hotel: 3 huevos + papaya/piña + 1 pan integral + café negro',
    lunch:
      'Ceviche de pescado (choclo medido, 1/2 camote, sin chicharrón) o pescado a la plancha + ensalada',
    periWorkout: 'Shaker portátil: 1 scoop Prot. Hidrolizada + 5 g Creatina + plátano',
    dinner: '1/4 pollo a la brasa (pecho sin piel, sin papas fritas) + ensalada abundante',
    isCoast: true,
  },
  {
    dayLabel: 'Jueves',
    context: 'Descanso / Retorno',
    breakfast: 'Batido: 1 scoop Prot. + 5 g Creatina + 30 g avena + 1/2 plátano',
    lunch: 'Menestra (1 taza) + 150 g pollo/pescado a la plancha + ensalada',
    periWorkout: 'Yogur griego o 20 g maní sin sal + 1 fruta',
    dinner: 'Omelette de 3 huevos + 1 lata atún en agua con tomate/espinaca',
  },
  {
    dayLabel: 'Viernes',
    context: 'Full Body',
    breakfast: '3 huevos sancochados + 1/2 taza quinua/avena + café pasado',
    lunch: 'Ají de gallina fit (leche light, poco pan) + 1 papa sancochada + ensalada',
    periWorkout: '1 scoop Prot. Hidrolizada + 5 g Creatina + fruta',
    dinner: 'Pavita al horno/plancha + ensalada con 1/4 palta + 1/2 choclo',
  },
  {
    dayLabel: 'Sábado',
    context: 'Montaña +400m',
    breakfast: 'Pre (60-90m): Avena 50 g + plátano + café + 2 claras',
    lunch: 'Trucha o bistec magro (180 g) + 1 taza arroz/quinua + camote/papa',
    periWorkout: '1 scoop Prot. + 5 g Creatina + agua con limón y sal',
    dinner: 'Sopa ligera de pollo con verduras o pechuga a la plancha + ensalada',
  },
  {
    dayLabel: 'Domingo',
    context: 'Descanso Total',
    breakfast:
      'Desayuno familiar controlado: 3 huevos + queso fresco light (40 g) + 1 pan o 1/2 choclo + fruta',
    lunch:
      'Comida libre consciente (1 comida/sem): disfruta un plato peruano favorito cuidando porción, sin repetir ni gaseosas azucaradas',
    periWorkout: '5 g Creatina con comida o agua + 1 fruta',
    dinner: 'Cena ligera: ensalada grande con 150 g pollo/atún/trucha y limón',
  },
];

export const SUPPLEMENT_BOXES: readonly GuideBoxData[] = [
  {
    title: '✅ Lo que YA tienes (95% del resultado real)',
    accent: 'teal',
    items: [
      {
        lead: 'Proteína Hidrolizada (1 scoop/día):',
        body: 'Rápida digestión y baja en calorías (~110-130 kcal). Tómala post-entrenamiento o llévala en bolsitas en tus viajes a la costa (Mié-Jue) para asegurar tus 135-145 g diarios de proteína.',
      },
      {
        lead: 'Creatina (5 g TODOS los días):',
        body: 'Incluyendo días de descanso y viajes. No necesita fase de carga. Tómala con tu batido o con una comida.',
      },
      {
        lead: 'Ojo con la balanza en Sem 1-2:',
        body: 'La creatina retiene 0.5–1.5 kg de agua intramuscular (mejora fuerza y apariencia muscular). Mide tu cintura en cm además del peso.',
      },
      {
        lead: 'Agua obligatoria:',
        body: 'A 3000 msnm + creatina, apunta a 3.0 L/día (3.5 L en costa o montaña).',
      },
    ],
  },
  {
    title: '🛒 ¿Comprar algo más? Solo si hace falta',
    accent: 'coral',
    items: [
      {
        lead: 'NO gastes en:',
        body: 'Quemadores de grasa, L-carnitina, BCAA, glutamina ni pre-entrenos caros.',
      },
      {
        lead: 'Electrolitos (solo costa calurosa o montaña >60 min):',
        body: 'Puedes hacerlos gratis (500 ml agua + 1 limón + 1/4 cdita sal) o comprar sobres baratos de Sales de Rehidratación Oral (SRO) en farmacia.',
      },
      {
        lead: 'Café pasado:',
        body: 'Mejor pre-entreno natural (1 taza 30-45 min antes, no después de las 3 pm).',
      },
      {
        lead: 'Vitamina D3 / Omega-3 / Magnesio:',
        body: 'Solo si tu médico detecta déficit en análisis; si comes trucha/bonito/caballa 2-3 veces/sem no necesitas Omega-3.',
      },
    ],
  },
];

export const DELOAD_BOXES: readonly GuideBoxData[] = [
  {
    title: '📉 A) Semanas de Descarga Programada (Deloads)',
    accent: 'navy',
    items: [
      {
        lead: 'Semana 4 (Fin Fase 1):',
        body: 'Mantén tus pesos pero baja a 2 series/ejercicio (RPE 6) y reduce volumen de running ~25-30% (solo Zona 2). Repara tendones antes de Fase 2.',
      },
      {
        lead: 'Semana 8 (Fin Fase 2 — Viaje Costa):',
        body: 'Baja fuerza a 2 series/ejercicio (RPE 6-6.5) y carrera suave sin cuestas. Llegas fresco al bloque de montaña (+400 m D+).',
      },
      {
        lead: 'Semana 12 (Cierre del ciclo):',
        body: '2-3 series RPE 7 para consolidar marcas antes de tu evaluación profesional.',
      },
    ],
  },
  {
    title: '💆‍♂️ B) Descarga Muscular Física (Fisio + Casa)',
    accent: 'teal',
    items: [
      {
        lead: 'Fisioterapeuta deportivo (1 vez cada 4 semanas):',
        body: 'Ideal en Sem 4, Sem 8 y tras subir los +400 m en Sem 11.',
      },
      {
        lead: 'Mejor día:',
        body: 'Jueves (descanso activo) o Domingo. Deja mínimo 24 h antes de pierna pesada o montaña.',
      },
      {
        lead: 'Zonas clave:',
        body: 'Gemelos/sóleo, isquios, cuádriceps, glúteo medio y espalda alta.',
      },
      {
        lead: 'Autodescarga gratis en casa (10 min, 2×/sem):',
        body: 'Pelota de tenis bajo planta del pie (2 min c/pie contra fascitis) + pelota en glúteo medio + piernas en alto contra la pared 5-8 min tras la montaña.',
      },
    ],
  },
];
