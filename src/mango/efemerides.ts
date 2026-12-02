/**
 * Efemérides (economia-v3.md §3 quater; textos-fase2.md §4). Las fiestas patrias
 * y de época duran 7 días desde la fecha, vuelven cada año y dan una pieza de
 * temporada. Las fechas sensibles son solo un mensaje sobrio: sin premios, sin
 * misiones, sin avisos. Funciones puras; la fecha es la de Buenos Aires (UTC-3).
 */
import efemerides from "./contenido/efemerides.json";
import type { Estado } from "./guardado";

export interface Fiesta {
  id: string;
  /** Fecha fija; las móviles («carnaval») se calculan cada año */
  mes?: number;
  dia?: number;
  movil?: string;
  /** Línea para el calendario cuando la fecha cambia cada año */
  nota?: string;
  nombre: string;
  texto: string;
  pieza: string;
}
export interface Sensible {
  id: string;
  mes: number;
  dia: number;
  nombre: string;
  texto: string;
}

export const DURACION: number = efemerides.duracion;
export const FIESTAS: Fiesta[] = efemerides.fiestas;
export const SENSIBLES: Sensible[] = efemerides.sensibles;

/** Año, mes (1 a 12) y día de Buenos Aires para un instante */
export function fechaBA(ahora: number) {
  const f = new Date(ahora - 3 * 3_600_000);
  return {
    anio: f.getUTCFullYear(),
    mes: f.getUTCMonth() + 1,
    dia: f.getUTCDate(),
  };
}

const diaNumero = (anio: number, mes: number, dia: number) =>
  Math.floor(Date.UTC(anio, mes - 1, dia) / 86_400_000);

/** Domingo de Pascua por el cómputo gregoriano (Meeus/Jones/Butcher) */
export function pascua(anio: number) {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return { mes, dia };
}

/** Lunes de carnaval: 48 días antes de Pascua (el martes es el 47) */
export function carnaval(anio: number) {
  const { mes, dia } = pascua(anio);
  const f = new Date((diaNumero(anio, mes, dia) - 48) * 86_400_000);
  return { mes: f.getUTCMonth() + 1, dia: f.getUTCDate() };
}

/** Mes y día de una fiesta en un año */
export function fechaDe(fiesta: Fiesta, anio: number) {
  if (fiesta.movil === "carnaval") return carnaval(anio);
  return { mes: fiesta.mes!, dia: fiesta.dia! };
}
const numeroDe = (fiesta: Fiesta, anio: number) => {
  const { mes, dia } = fechaDe(fiesta, anio);
  return diaNumero(anio, mes, dia);
};

/** Mensaje sobrio de hoy, si hoy es una fecha sensible */
export function sensibleDeHoy(ahora: number) {
  const { mes, dia } = fechaBA(ahora);
  return SENSIBLES.find((s) => s.mes === mes && s.dia === dia) ?? null;
}

/**
 * Las fiestas que están en sus 7 días (el día 0 es la fecha). Pueden ser dos si
 * se pisan, como carnaval con la Bandera: cada una vale por sí misma. La más
 * reciente va primero.
 */
export function fiestasActivas(ahora: number) {
  const { anio, mes, dia } = fechaBA(ahora);
  const hoy = diaNumero(anio, mes, dia);
  // Si hoy es una fecha sensible no hay fiesta, aunque una venga corriendo
  if (sensibleDeHoy(ahora)) return [];
  return FIESTAS.map((fiesta) => ({
    fiesta,
    dia: hoy - numeroDe(fiesta, anio),
  }))
    .filter((f) => f.dia >= 0 && f.dia < DURACION)
    .sort((a, b) => a.dia - b.dia);
}

/** La más reciente de las activas, si hay alguna */
export const fiestaActiva = (ahora: number) => fiestasActivas(ahora)[0] ?? null;

/** Clave de «ya la vi este año»: id y año */
export const claveDe = (fiesta: Fiesta, ahora: number) =>
  `${fiesta.id}-${fechaBA(ahora).anio}`;

/** Las próximas fiestas, de hoy en adelante (da la vuelta al año) */
export function proximas(ahora: number, cuantas = 3) {
  const { anio, mes, dia } = fechaBA(ahora);
  const hoy = diaNumero(anio, mes, dia);
  return FIESTAS.map((fiesta) => {
    let año = anio;
    let falta = numeroDe(fiesta, año) - hoy;
    if (falta < 0) {
      año += 1;
      falta = numeroDe(fiesta, año) - hoy;
    }
    return { fiesta, falta, fecha: fechaDe(fiesta, año) };
  })
    .sort((a, b) => a.falta - b.falta)
    .slice(0, cuantas);
}

/**
 * Entrega la pieza de temporada de la fiesta activa, una sola vez y sin
 * ponerla. Devuelve la pieza nueva o null.
 */
export function entregar(estado: Estado, fiesta: Fiesta) {
  if (estado.accesorios.includes(fiesta.pieza)) return null;
  estado.accesorios.push(fiesta.pieza);
  return fiesta.pieza;
}
