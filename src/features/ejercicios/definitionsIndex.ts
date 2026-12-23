import { balanceoPiernaDefinition } from './definiciones/balanceo_pierna';
import { caminataEnergicaDefinition } from './definiciones/caminata_energica';
import { curlBarraZDefinition } from './definiciones/curl_barra_z';
import { curlMartilloDefinition } from './definiciones/curl_martillo';
import { deadBugDefinition } from './definiciones/dead_bug';
import { elevacionTalonesDefinition } from './definiciones/elevacion_talones';
import { elevacionesLateralesDefinition } from './definiciones/elevaciones_laterales';
import { estiramientoFigura4Definition } from './definiciones/estiramiento_figura4';
import { estiramientoGemelosDefinition } from './definiciones/estiramiento_gemelos';
import { estiramientoIsquiosDefinition } from './definiciones/estiramiento_isquios';
import { estiramientoMundoDefinition } from './definiciones/estiramiento_mundo';
import { estiramientoPectoralDefinition } from './definiciones/estiramiento_pectoral';
import { estiramientoPsoasDefinition } from './definiciones/estiramiento_psoas';
import { flexionesDefinition } from './definiciones/flexiones';
import { floorPressDefinition } from './definiciones/floor_press';
import { gatoCamelloDefinition } from './definiciones/gato_camello';
import { movilidadArticularDefinition } from './definiciones/movilidad_articular';
import { pesoMuertoRumanoDefinition } from './definiciones/peso_muerto_rumano';
import { pesoMuertoRumanoMancuernasDefinition } from './definiciones/peso_muerto_rumano_mancuernas';
import { planchaFrontalDefinition } from './definiciones/plancha_frontal';
import { planchaLateralDefinition } from './definiciones/plancha_lateral';
import { pressFrancesBarraZDefinition } from './definiciones/press_frances_barra_z';
import { pressMilitarDefinition } from './definiciones/press_militar';
import { puenteGluteoDefinition } from './definiciones/puente_gluteo';
import { remoBarraDefinition } from './definiciones/remo_barra';
import { remoBarraSupinoDefinition } from './definiciones/remo_barra_supino';
import { remoUnBrazoDefinition } from './definiciones/remo_un_brazo';
import { retraccionEscapularDefinition } from './definiciones/retraccion_escapular';
import { rodilloAbdominalDefinition } from './definiciones/rodillo_abdominal';
import { runningBajadaDefinition } from './definiciones/running_bajada';
import { runningPlanoDefinition } from './definiciones/running_plano';
import { runningSubidaDefinition } from './definiciones/running_subida';
import { sentadillaAireDefinition } from './definiciones/sentadilla_aire';
import { sentadillaCopaDefinition } from './definiciones/sentadilla_copa';
import { skippingBajoDefinition } from './definiciones/skipping_bajo';
import { splitSquatDefinition } from './definiciones/split_squat';
import { zancadaAtrasDefinition } from './definiciones/zancada_atras';
import { zancadaDinamicaDefinition } from './definiciones/zancada_dinamica';
import {
  getExerciseDefinition,
  hasExerciseDefinition,
  listRegisteredExercises,
  registerExerciseDefinition,
} from './registry';

// Piloto Fase 7 (T7.6)
registerExerciseDefinition(sentadillaCopaDefinition);

// Fase 8 · T8.1 — Lote pierna (6 ejercicios: 4 legacy/variantes + 2 Viernes)
registerExerciseDefinition(pesoMuertoRumanoDefinition);
registerExerciseDefinition(zancadaAtrasDefinition);
registerExerciseDefinition(puenteGluteoDefinition);
registerExerciseDefinition(elevacionTalonesDefinition);
registerExerciseDefinition(pesoMuertoRumanoMancuernasDefinition);
registerExerciseDefinition(splitSquatDefinition);

// Fase 8 · T8.2 — Lote torso (7 ejercicios: 6 legacy/variantes + 1 Viernes)
registerExerciseDefinition(floorPressDefinition);
registerExerciseDefinition(flexionesDefinition);
registerExerciseDefinition(pressMilitarDefinition);
registerExerciseDefinition(elevacionesLateralesDefinition);
registerExerciseDefinition(remoBarraDefinition);
registerExerciseDefinition(remoUnBrazoDefinition);
registerExerciseDefinition(remoBarraSupinoDefinition);

// Fase 8 · T8.3 — Lote brazos y core (5 ejercicios: 4 legacy/variantes + 1 Viernes)
registerExerciseDefinition(curlBarraZDefinition);
registerExerciseDefinition(pressFrancesBarraZDefinition);
registerExerciseDefinition(rodilloAbdominalDefinition);
registerExerciseDefinition(deadBugDefinition);
registerExerciseDefinition(curlMartilloDefinition);

// Fase 8 · T8.4 — Lote running (3 ejercicios: plano, subida 2 variantes, bajada)
registerExerciseDefinition(runningPlanoDefinition);
registerExerciseDefinition(runningSubidaDefinition);
registerExerciseDefinition(runningBajadaDefinition);

// Fase 8 · T8.5 — Lote calentamiento (9 ejercicios: 14 configuraciones)
registerExerciseDefinition(movilidadArticularDefinition);
registerExerciseDefinition(gatoCamelloDefinition);
registerExerciseDefinition(estiramientoMundoDefinition);
registerExerciseDefinition(sentadillaAireDefinition);
registerExerciseDefinition(retraccionEscapularDefinition);
registerExerciseDefinition(caminataEnergicaDefinition);
registerExerciseDefinition(balanceoPiernaDefinition);
registerExerciseDefinition(zancadaDinamicaDefinition);
registerExerciseDefinition(skippingBajoDefinition);

// Fase 8 · T8.6 — Lote vuelta a la calma y hotel (7 ejercicios: 9 configuraciones, todos tempo hold)
registerExerciseDefinition(estiramientoGemelosDefinition);
registerExerciseDefinition(estiramientoPsoasDefinition);
registerExerciseDefinition(estiramientoIsquiosDefinition);
registerExerciseDefinition(estiramientoFigura4Definition);
registerExerciseDefinition(estiramientoPectoralDefinition);
registerExerciseDefinition(planchaFrontalDefinition);
registerExerciseDefinition(planchaLateralDefinition);

export {
  balanceoPiernaDefinition,
  caminataEnergicaDefinition,
  curlBarraZDefinition,
  curlMartilloDefinition,
  deadBugDefinition,
  elevacionTalonesDefinition,
  elevacionesLateralesDefinition,
  estiramientoFigura4Definition,
  estiramientoGemelosDefinition,
  estiramientoIsquiosDefinition,
  estiramientoMundoDefinition,
  estiramientoPectoralDefinition,
  estiramientoPsoasDefinition,
  flexionesDefinition,
  floorPressDefinition,
  gatoCamelloDefinition,
  getExerciseDefinition,
  hasExerciseDefinition,
  listRegisteredExercises,
  movilidadArticularDefinition,
  pesoMuertoRumanoDefinition,
  pesoMuertoRumanoMancuernasDefinition,
  planchaFrontalDefinition,
  planchaLateralDefinition,
  pressFrancesBarraZDefinition,
  pressMilitarDefinition,
  puenteGluteoDefinition,
  registerExerciseDefinition,
  remoBarraDefinition,
  remoBarraSupinoDefinition,
  remoUnBrazoDefinition,
  retraccionEscapularDefinition,
  rodilloAbdominalDefinition,
  runningBajadaDefinition,
  runningPlanoDefinition,
  runningSubidaDefinition,
  sentadillaAireDefinition,
  sentadillaCopaDefinition,
  skippingBajoDefinition,
  splitSquatDefinition,
  zancadaAtrasDefinition,
  zancadaDinamicaDefinition,
};
