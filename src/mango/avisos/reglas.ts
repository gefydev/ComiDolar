/**
 * Avisos al celular (economia-v3.md §3 quater «Notificaciones»). Reglas puras,
 * compartidas por el juego y el servidor: apagados por defecto, como mucho uno
 * por día, nunca de 22 a 9, y se cortan si no se abren 3 seguidos. Sin apuro y
 * sin hablar de plata. Nada en fechas sensibles.
 */
import { diaDe } from "../economia";
import { fiestasActivas, sensibleDeHoy } from "../efemerides";
import { CASAS_MANGO, type CasaMango } from "../guardado";
import { esFecha } from "../subebaja";

export const TIPOS = ["efemeride", "dolar", "vivio", "racha"] as const;
export type TipoAviso = (typeof TIPOS)[number];

/** El renglón de cada interruptor en Ajustes */
export const NOMBRES: Record<TipoAviso, string> = {
  vivio: "Mango vivió algo mientras no estabas",
  efemeride: "Hay una efeméride",
  dolar: "Ya se sabe si el dólar subió",
  racha: "Tu racha sigue ahí. ¿Pasás hoy?",
};
/** Los que se activan al aceptar la oferta; la racha es solo a pedido */
export const POR_DEFECTO: TipoAviso[] = ["vivio", "efemeride", "dolar"];

export const HORA_DESDE = 9;
export const HORA_HASTA = 22;
export const MAX_SIN_ABRIR = 3;
/** Días jugados antes de ofrecer los avisos */
export const DIAS_OFERTA = 5;
/** Días sin venir para «Mango vivió algo» */
export const AUSENCIA = 2;
/** Pruebas por día y por dispositivo */
export const PRUEBAS_POR_DIA = 3;

export const sonTipos = (v: unknown): TipoAviso[] =>
  TIPOS.filter((t) => Array.isArray(v) && v.includes(t));

export interface Esperando {
  casa: CasaMango;
  /** AAAA-MM-DD del último valor publicado cuando se hizo el pronóstico */
  fecha: string;
}

/** Lo que el servidor guarda de cada dispositivo: nada que identifique a nadie */
export interface Suscripcion {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  tipos: TipoAviso[];
  /** Último día (de Buenos Aires) en que vino */
  visita: number;
  /** Pronósticos esperando resultado (cotización y fecha del último valor); el servidor mira si ya hay uno nuevo */
  esperando: Esperando[];
  /** Días de racha al venir */
  racha: number;
  /** Día del último aviso mandado, y cuántos van sin abrirse */
  ultimoEnvio: number;
  sinAbrir: number;
  pruebas: { dia: number; n: number };
  /** Revisión del registro: cada escritura la sube y ninguna pisa a otra */
  rev: number;
}

export interface Aviso {
  tipo: TipoAviso | "prueba";
  titulo: string;
  cuerpo: string;
}

export const horaBA = (ahora: number) =>
  new Date(ahora - 3 * 3_600_000).getUTCHours();

/** Qué aviso toca hoy para este dispositivo, o null */
export function elegirAviso(
  s: Suscripcion,
  ahora: number,
  /** ¿Ya se publicó el valor que resuelve un pronóstico de este dispositivo? */
  dolarListo = false,
): Aviso | null {
  const hoy = diaDe(ahora);
  const hora = horaBA(ahora);
  if (hora < HORA_DESDE || hora >= HORA_HASTA) return null;
  // Fechas de memoria: ni un aviso
  if (sensibleDeHoy(ahora)) return null;
  if (s.ultimoEnvio === hoy || s.sinAbrir >= MAX_SIN_ABRIR) return null;
  // Si ya jugó hoy, no hay nada que avisar
  if (s.visita === hoy) return null;
  const quiere = (t: TipoAviso) => s.tipos.includes(t);

  const fiesta = fiestasActivas(ahora).find((f) => f.dia === 0);
  if (fiesta && quiere("efemeride"))
    return {
      tipo: "efemeride",
      titulo: "Mango",
      cuerpo: `Hoy: ${fiesta.fiesta.nombre}.`,
    };
  // Lo decide el valor publicado (el servidor lo mira), no el calendario:
  // feriados y fines de semana no traen valor nuevo
  if (quiere("dolar") && dolarListo)
    return {
      tipo: "dolar",
      titulo: "Mango",
      cuerpo: "Ya se sabe si el dólar subió.",
    };
  if (quiere("vivio") && hoy - s.visita >= AUSENCIA)
    return {
      tipo: "vivio",
      titulo: "Mango",
      cuerpo: "Mango vivió algo mientras no estabas.",
    };
  // Solo si vino ayer: sin culpa y sin «tu racha está en peligro»
  if (quiere("racha") && s.racha >= 3 && s.visita === hoy - 1)
    return {
      tipo: "racha",
      titulo: "Mango",
      cuerpo: "Tu racha sigue ahí. ¿Pasás hoy?",
    };
  return null;
}

/** Los servicios de push de los navegadores: nada más se acepta (SSRF) */
const SERVICIOS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/,
  /(^|\.)notify\.windows\.com$/,
];

export function endpointValido(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 600) return false;
  try {
    const u = new URL(v);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      SERVICIOS.some((r) => r.test(u.hostname))
    );
  } catch {
    return false;
  }
}

const base64url = (v: unknown, tope: number): v is string =>
  typeof v === "string" &&
  v.length > 0 &&
  v.length <= tope &&
  /^[A-Za-z0-9_-]+$/.test(v);

const entero = (v: unknown, minimo: number, maximo: number, otro: number) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= minimo && v <= maximo
    ? v
    : otro;

const MAX_ESPERANDO = 6;
function sanearEsperando(v: unknown): Esperando[] {
  if (!Array.isArray(v)) return [];
  const vistos = new Set<string>();
  const lista: Esperando[] = [];
  for (const x of v.slice(0, 50)) {
    const o = Object(x) as Record<string, unknown>;
    if (!(CASAS_MANGO as readonly unknown[]).includes(o.casa)) continue;
    if (!esFecha(o.fecha)) continue;
    const casa = o.casa as CasaMango;
    if (vistos.has(`${casa}${o.fecha}`)) continue;
    vistos.add(`${casa}${o.fecha}`);
    lista.push({ casa, fecha: o.fecha });
    if (lista.length === MAX_ESPERANDO) break;
  }
  return lista;
}

/** Lo que llega del navegador, saneado; null si no sirve */
export function sanearSuscripcion(cuerpo: Record<string, unknown>) {
  const sub = Object(cuerpo.sub) as Record<string, unknown>;
  const keys = Object(sub.keys) as Record<string, unknown>;
  if (!endpointValido(sub.endpoint)) return null;
  if (!base64url(keys.p256dh, 200) || !base64url(keys.auth, 60)) return null;
  return {
    endpoint: sub.endpoint,
    keys: { p256dh: keys.p256dh, auth: keys.auth },
    tipos: sonTipos(cuerpo.tipos),
    visita: entero(cuerpo.visita, 0, 100_000, 0),
    esperando: sanearEsperando(cuerpo.esperando),
    racha: entero(cuerpo.racha, 0, 10_000, 0),
  };
}
