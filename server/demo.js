// Usuarios SIMULADOS para demostrar el portal de socios: 25 personas ficticias repartidas por las costas de México.
// No son datos reales ni salen de la base de datos; se generan siempre igual (semilla fija) para que la demostración sea repetible.
import { QUESTIONS } from './stats.js';

// [municipio, estado, lat, lon, personas]
const LUGARES = [
  ['Acapulco de Juárez', 'Guerrero', 16.85, -99.88, 2], ['Zihuatanejo de Azueta', 'Guerrero', 17.64, -101.55, 1],
  ['Puerto Escondido', 'Oaxaca', 15.86, -97.07, 1], ['Santa María Huatulco', 'Oaxaca', 15.77, -96.13, 1], ['Salina Cruz', 'Oaxaca', 16.17, -95.2, 1],
  ['Veracruz', 'Veracruz', 19.19, -96.13, 2], ['Tampico', 'Tamaulipas', 22.25, -97.86, 2],
  ['Paraíso', 'Tabasco', 18.4, -93.21, 1], ['Frontera', 'Tabasco', 18.53, -92.65, 1],
  ['Benito Juárez (Cancún)', 'Quintana Roo', 21.16, -86.85, 1], ['Solidaridad (Playa del Carmen)', 'Quintana Roo', 20.63, -87.07, 1], ['Tulum', 'Quintana Roo', 20.21, -87.47, 1],
  ['Progreso', 'Yucatán', 21.28, -89.66, 2],
  ['Puerto Vallarta', 'Jalisco', 20.65, -105.23, 2], ['Manzanillo', 'Colima', 19.05, -104.32, 2],
  ['Mazatlán', 'Sinaloa', 23.24, -106.42, 2], ['La Paz', 'Baja California Sur', 24.14, -110.31, 1], ['Los Cabos', 'Baja California Sur', 22.89, -109.92, 1],
];

// Probabilidad base de tener la carencia, por amenaza, según la costa: el sur del Pacífico es de ciclones y sismos; el Golfo, de inundación.
const PERFIL = {
  Guerrero: { Ciclones: .72, Sismos: .7, Inundación: .5, Calor: .5, Sequía: .3 }, Oaxaca: { Ciclones: .6, Sismos: .72, Inundación: .45, Calor: .5, Sequía: .4 },
  Veracruz: { Ciclones: .55, Sismos: .4, Inundación: .72, Calor: .5, Sequía: .25 }, Tamaulipas: { Ciclones: .55, Sismos: .25, Inundación: .68, Calor: .6, Sequía: .5 },
  Tabasco: { Ciclones: .5, Sismos: .3, Inundación: .8, Calor: .65, Sequía: .15 }, 'Quintana Roo': { Ciclones: .66, Sismos: .1, Inundación: .5, Calor: .62, Sequía: .2 },
  Yucatán: { Ciclones: .6, Sismos: .1, Inundación: .45, Calor: .7, Sequía: .35 }, Jalisco: { Ciclones: .45, Sismos: .5, Inundación: .45, Calor: .5, Sequía: .35 },
  Colima: { Ciclones: .5, Sismos: .6, Inundación: .35, Calor: .55, Sequía: .3 }, Sinaloa: { Ciclones: .55, Sismos: .3, Inundación: .4, Calor: .68, Sequía: .5 },
  'Baja California Sur': { Ciclones: .6, Sismos: .3, Inundación: .35, Calor: .7, Sequía: .8 },
};
const SEGURO_POR_AMENAZA = { Inundación: 'inund', Ciclones: 'ciclon', Calor: 'calor', Sismos: 'sismo', Sequía: 'agua' };
const KIT = ['water', 'food', 'flashlight', 'radio', 'firstAid', 'docs', 'powerBank', 'cash'];

function rng(seed) {   // mulberry32: determinista
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** 25 documentos con la misma forma que los perfiles reales que aceptaron participar. */
export function demoDocs() {
  const rand = rng(2026), docs = [];
  for (const [municipio, estado, lat, lon, n] of LUGARES) {
    const base = PERFIL[estado];
    for (let i = 0; i < n; i++) {
      const answers = {};
      for (const [id, hazard, , gap] of QUESTIONS) {
        if (rand() < .1) continue;   // algunas preguntas se quedan sin responder
        const hit = rand() < Math.max(.03, Math.min(.97, (base[hazard] ?? .4) + (rand() - .5) * .3));
        answers[id] = hit ? gap : gap === 'yes' ? 'no' : 'yes';
      }
      const kit = {}; const kitN = Math.floor(rand() * 7) + 1; for (const k of [...KIT].sort(() => rand() - .5).slice(0, kitN)) kit[k] = true;
      const seguros = {};
      for (const [hz, id] of Object.entries(SEGURO_POR_AMENAZA)) if (rand() < (base[hz] ?? .3) * .75) seguros[id] = rand() < .22 ? 2 : 1;   // 1 = le interesa, 2 = contratado
      const pasos = Math.floor(rand() * 7); const done = {}; for (let k = 0; k < pasos; k++) done['zone:paso' + k] = true;
      docs.push({ data: {
        profile: { children: rand() < .5 ? 1 + Math.floor(rand() * 3) : 0, elderly: rand() < .3 ? 1 : 0, pets: rand() < .45 ? 1 : 0, mobility: rand() < .1,
          floor: rand() < .55 ? '0' : String(1 + Math.floor(rand() * 4)), answers, kit, seguros, consentStats: true },
        done,
        // Coordenadas aproximadas (~1 km) con un pequeño desplazamiento: así las personas no quedan todas en el mismo punto.
        zone: { municipio, estado, mode: 'real', lat: Math.round((lat + (rand() - .5) * .06) * 100) / 100, lon: Math.round((lon + (rand() - .5) * .06) * 100) / 100 },
      } });
    }
  }
  return docs;
}
