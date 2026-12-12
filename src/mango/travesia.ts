/**
 * Viaje en el tiempo como apuesta (economia-v3.md §3 bis). Funciones puras: el
 * reloj y el azar entran por parámetro. Todo se sortea y se guarda al pagar,
 * así recargar no permite volver a tirar.
 */
import { diaDe } from "./economia";
import type { Estado } from "./guardado";
import { anotar } from "./logros";
import { semanaDe } from "./ropero";
import type { Accesorio, Datos } from "./tipos";

export const PRECIO = 500;
/** Chance de que cada evento traiga una pieza */
export const CHANCE = 0.5;
export const EVENTOS = 2;
export const SIN_NADA_PARA_RED = 2;
export const POR_DIA = 1;
export const POR_SEMANA = 2;
export const HORAS_PARA_RETOMAR = 24;
export const DESTINOS = [
  1580, 1650, 1700, 1750, 1800, 1850, 1900, 1950, 1984, 2001,
] as const;
const FIN = 2026;

export interface Travesia {
  /** Índice en `DESTINOS` */
  destino: number;
  /** Año en el que transcurre cada evento */
  anios: number[];
  eventos: string[];
  /** Lo que cada evento da, sorteado al pagar */
  piezas: (string | null)[];
  /** Eventos ya jugados */
  paso: number;
  /** La red de seguridad cambió el resultado */
  red: boolean;
  inicio: number;
  /** Saldo antes de pagar, solo para medir */
  saldo: number;
  /** Monedas que dieron los eventos, solo para medir */
  ganado: number;
}

export const tramo = (destino: number): [number, number] => [
  DESTINOS[destino],
  // El destino anterior a la dictadura termina en 1975.
  DESTINOS[destino] === 1950 ? 1975 : (DESTINOS[destino + 1] ?? FIN + 1) - 1,
];

type Historia = Datos["eventos"][number];

/** Año en el que sale una historia dentro del destino; null: no entra */
export function anioEn(evento: Historia, destino: number) {
  const [desde, hasta] = tramo(destino);
  const [a, b] = evento.rango ?? [evento.decada, evento.decada + 9];
  const lo = Math.max(a, desde);
  const hi = Math.min(b, hasta);
  return lo > hi ? null : Math.round((lo + hi) / 2);
}

/** Sin sensibles ni sin azar: no se apuesta con ellos */
export const historiasDe = (eventos: Historia[], destino: number) =>
  eventos.filter(
    (e) => !e.sensible && !e.sinAzar && !e.azar && anioEn(e, destino) !== null,
  );

/** Piezas de época del destino que todavía no tenés */
export const disponibles = (
  estado: Pick<Estado, "accesorios">,
  destino: number,
  accesorios: Accesorio[],
) =>
  accesorios.filter(
    (a) =>
      a.rareza === "epoca" &&
      a.vias.includes("viaje") &&
      // Una pieza es del destino donde empieza su época (1852 es de 1850-1899)
      a.destino !== null &&
      a.destino[0] >= tramo(destino)[0] &&
      a.destino[0] <= tramo(destino)[1] &&
      !estado.accesorios.includes(a.id),
  );

/** Probabilidades de volver con 0, 1 y 2 piezas (suman 1) */
export function chances(
  cuantas: number,
  red: boolean,
): [number, number, number] {
  const n = Math.min(EVENTOS, cuantas);
  const p = CHANCE;
  const base: [number, number, number] =
    n === 0
      ? [1, 0, 0]
      : n === 1
        ? [(1 - p) ** 2, 1 - (1 - p) ** 2, 0]
        : [(1 - p) ** 2, 2 * p * (1 - p), p * p];
  if (!red || n === 0) return base;
  // Como en `sortear`: sin ninguna, la red fuerza una pieza, así que el cero
  // pasa a ser "una" y lo de dos piezas queda igual
  return [0, base[0] + base[1], base[2]];
}

/**
 * Qué da cada evento. Con la red activa, si no salió ninguna se fuerza una en
 * un evento al azar. `piezas` ya viene sin las que tenés.
 */
export function sortear(
  piezas: string[],
  redActiva: boolean,
  azar: () => number,
) {
  const libres = [...piezas];
  const dan: (string | null)[] = Array(EVENTOS).fill(null);
  const tomar = () => libres.splice(Math.floor(azar() * libres.length), 1)[0];
  for (let i = 0; i < EVENTOS; i++)
    if (azar() < CHANCE && libres.length) dan[i] = tomar();
  let red = false;
  if (redActiva && libres.length && dan.every((p) => p === null)) {
    dan[Math.floor(azar() * EVENTOS)] = tomar();
    red = true;
  }
  return { dan, red };
}

// --- Límites ---
export const redActiva = (estado: Pick<Estado, "sinNadaSeguidos">) =>
  estado.sinNadaSeguidos >= SIN_NADA_PARA_RED;

/** Viajes ya hechos hoy y en la semana (de lunes a domingo) */
export function hechos(estado: Pick<Estado, "diasDeViaje">, real: number) {
  const dia = diaDe(real);
  const semana = semanaDe(real);
  return {
    hoy: estado.diasDeViaje.filter((d) => d >= dia).length,
    semana: estado.diasDeViaje.filter((d) => Math.floor((d + 3) / 7) === semana)
      .length,
  };
}

export type Motivo =
  | "ok"
  | "activo"
  | "tutorial"
  | "monedas"
  | "hoy"
  | "semana"
  | "sin-piezas"
  | "sin-historias"
  | "destino";

export function puedeViajar(
  estado: Estado,
  destino: number,
  real: number,
  datos: Pick<Datos, "eventos" | "accesorios">,
): Motivo {
  if (!(destino in DESTINOS)) return "destino";
  if (estado.travesia) return "activo";
  if (!estado.tutorial) return "tutorial";
  const h = hechos(estado, real);
  if (h.hoy >= POR_DIA) return "hoy";
  if (h.semana >= POR_SEMANA) return "semana";
  if (!disponibles(estado, destino, datos.accesorios).length)
    return "sin-piezas";
  if (historiasDe(datos.eventos, destino).length < EVENTOS)
    return "sin-historias";
  if (estado.monedas < PRECIO) return "monedas";
  return "ok";
}

/** Paga y deja todo sorteado. Sin reembolso: gastar no devuelve lugar al tope. */
export function pagar(
  estado: Estado,
  destino: number,
  real: number,
  datos: Pick<Datos, "eventos" | "accesorios">,
  azar: () => number = Math.random,
): Motivo {
  const motivo = puedeViajar(estado, destino, real, datos);
  if (motivo !== "ok") return motivo;
  const historias = [...historiasDe(datos.eventos, destino)];
  const elegidas = Array.from(
    { length: EVENTOS },
    () => historias.splice(Math.floor(azar() * historias.length), 1)[0],
  );
  const { dan, red } = sortear(
    disponibles(estado, destino, datos.accesorios).map((a) => a.id),
    redActiva(estado),
    azar,
  );
  const saldo = estado.monedas;
  estado.monedas -= PRECIO;
  estado.viajes += 1;
  estado.diasDeViaje = [...estado.diasDeViaje, diaDe(real)].slice(-10);
  if (!estado.destinosViajados.includes(destino))
    estado.destinosViajados.push(destino);
  // Cuentan como vistos para la regla de las 2 horas
  for (const e of elegidas) estado.vistos.push({ id: e.id, t: real });
  estado.travesia = {
    destino,
    anios: elegidas.map((e) => anioEn(e, destino)!),
    eventos: elegidas.map((e) => e.id),
    piezas: dan,
    paso: 0,
    red,
    inicio: real,
    saldo,
    ganado: 0,
  };
  return "ok";
}

/**
 * Entre el pago y el evento pudo cambiar lo que tenés (un canje). La pieza
 * sorteada que ya es tuya se cambia por otra del destino que no esté
 * reservada; si no queda, ese evento no da nada. Devuelve lo que se entrega
 * y lo deja guardado, así el resultado y la red cuentan lo entregado.
 */
export function resolverPieza(
  estado: Estado,
  indice: number,
  accesorios: Accesorio[],
): string | null {
  const t = estado.travesia;
  if (!t) return null;
  const sorteada = t.piezas[indice];
  if (sorteada && !estado.accesorios.includes(sorteada)) return sorteada;
  const otra = t.piezas[1 - indice];
  const reemplazo = sorteada
    ? (disponibles(estado, t.destino, accesorios).find((a) => a.id !== otra)
        ?.id ?? null)
    : null;
  t.piezas[indice] = reemplazo;
  return reemplazo;
}

export const caducada = (t: Travesia, ahora: number) =>
  ahora - t.inicio > HORAS_PARA_RETOMAR * 3_600_000;

export interface Fin {
  /** Piezas que Mango trajo en este viaje */
  piezas: string[];
  red: boolean;
  /** Se volvió antes de jugar los dos eventos, o se venció */
  antes: boolean;
  destino: number;
}

/**
 * Cierra el viaje. Solo un viaje jugado completo cuenta para la red y los
 * logros de mala suerte; volver antes no.
 */
export function terminar(estado: Estado): Fin | null {
  const t = estado.travesia;
  if (!t) return null;
  estado.travesia = null;
  const traidas = t.piezas.slice(0, t.paso).filter((p): p is string => !!p);
  const antes = t.paso < EVENTOS;
  if (!antes) {
    if (traidas.length === 0) {
      estado.viajesSinNada += 1;
      estado.sinNadaSeguidos += 1;
    } else estado.sinNadaSeguidos = 0;
    if (traidas.length === EVENTOS) anotar(estado, "doble-suerte");
    if (estado.sinNadaSeguidos >= SIN_NADA_PARA_RED)
      anotar(estado, "mala-racha");
  }
  return { piezas: traidas, red: t.red, antes, destino: t.destino };
}
