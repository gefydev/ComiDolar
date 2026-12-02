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
  mes: number;
  dia: number;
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

/** Mensaje sobrio de hoy, si hoy es una fecha sensible */
export function sensibleDeHoy(ahora: number) {
  const { mes, dia } = fechaBA(ahora);
  return SENSIBLES.find((s) => s.mes === mes && s.dia === dia) ?? null;
}

/** La fiesta que está en sus 7 días (el día 0 es la fecha), si hay alguna */
export function fiestaActiva(ahora: number) {
  const { anio, mes, dia } = fechaBA(ahora);
  const hoy = diaNumero(anio, mes, dia);
  // Si hoy es una fecha sensible no hay fiesta, aunque una venga corriendo
  if (sensibleDeHoy(ahora)) return null;
  let elegida: { fiesta: Fiesta; dia: number } | null = null;
  for (const fiesta of FIESTAS) {
    const pasaron = hoy - diaNumero(anio, fiesta.mes, fiesta.dia);
    // La más reciente gana si dos se pisan
    if (
      pasaron >= 0 &&
      pasaron < DURACION &&
      (!elegida || pasaron < elegida.dia)
    )
      elegida = { fiesta, dia: pasaron };
  }
  return elegida;
}

/** Clave de «ya la vi este año»: id y año */
export const claveDe = (fiesta: Fiesta, ahora: number) =>
  `${fiesta.id}-${fechaBA(ahora).anio}`;

/** Las próximas fiestas, de hoy en adelante (da la vuelta al año) */
export function proximas(ahora: number, cuantas = 3) {
  const { anio, mes, dia } = fechaBA(ahora);
  const hoy = diaNumero(anio, mes, dia);
  return FIESTAS.map((fiesta) => {
    let falta = diaNumero(anio, fiesta.mes, fiesta.dia) - hoy;
    if (falta < 0) falta = diaNumero(anio + 1, fiesta.mes, fiesta.dia) - hoy;
    return { fiesta, falta };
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
