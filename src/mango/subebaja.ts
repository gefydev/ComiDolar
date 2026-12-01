/**
 * ¿Sube o baja? (economia-v3.md §2.2, reglas-feriados-dolar.md). Reglas puras.
 *
 * Se elige una cotización y se adivina si su próximo valor publicado será más
 * alto o más bajo que el último. Un día válido es el que la fuente publicó un
 * valor nuevo: los fines de semana y feriados la fuente repite el último y no
 * cuentan. Todo sale de la serie del servidor (ArgentinaDatos), nunca de la
 * fecha del equipo: se resuelve con la fecha de la cotización. No se arriesgan
 * monedas; acertar da +5, dentro del subtope de minijuegos, y no gasta ninguna
 * de las partidas pagas.
 */
import { cobrar, hoyDe } from "./economia";
import type { CasaMango, Estado } from "./guardado";
import { SUBTOPE, hayMinijuegos } from "./minijuegos";

export const PREMIO = 5;
/** Tiempo para decidir; con movimiento reducido no hay límite */
export const LIMITE_S = 15;
/** Pronósticos esperando su resultado, como mucho */
export const MAXIMO_PENDIENTES = 8;
/** Días de serie que se piden; más allá de eso un pronóstico viejo vence */
export const DIAS_DE_SERIE = 30;

export interface Dia {
  /** AAAA-MM-DD */
  fecha: string;
  venta: number;
}

export type Eleccion = "sube" | "baja";
export type Veredicto = "acerto" | "erro" | "igual";

export interface Pronostico {
  casa: CasaMango;
  /** Último valor publicado cuando se hizo el pronóstico */
  fecha: string;
  venta: number;
  eleccion: Eleccion;
}

/** AAAA-MM-DD que existe en el calendario (no el 31 de febrero) */
export const esFecha = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
};

/** Valida lo que llega del servidor: fechas crecientes y precios positivos */
export function leerSerie(json: unknown): Dia[] {
  const lista = Array.isArray(json) ? json : [];
  const dias: Dia[] = [];
  for (const d of lista) {
    const { fecha, venta } = Object(d) as Record<string, unknown>;
    if (!esFecha(fecha) || typeof venta !== "number") continue;
    if (!Number.isFinite(venta) || venta <= 0) continue;
    if (dias.length && fecha <= dias[dias.length - 1].fecha) continue;
    dias.push({ fecha, venta });
  }
  return dias.slice(-DIAS_DE_SERIE);
}

/**
 * Del historial completo deja solo los días con valor nuevo: la fuente repite
 * el último valor los fines de semana y feriados.
 */
export function diasConValorNuevo(json: unknown): Dia[] {
  const lista = (Array.isArray(json) ? json : [])
    .map((d) => Object(d) as Record<string, unknown>)
    .filter(
      (d) =>
        esFecha(d.fecha) &&
        typeof d.venta === "number" &&
        Number.isFinite(d.venta) &&
        d.venta > 0,
    )
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const nuevos: Dia[] = [];
  let previo: Record<string, unknown> | null = null;
  for (const d of lista) {
    if (
      !previo ||
      d.venta !== previo.venta ||
      (d.compra ?? null) !== (previo.compra ?? null)
    )
      if (!nuevos.length || d.fecha !== nuevos[nuevos.length - 1].fecha)
        nuevos.push({ fecha: d.fecha as string, venta: d.venta as number });
    previo = d;
  }
  return nuevos.slice(-DIAS_DE_SERIE);
}

/** Último valor publicado de una serie */
export const ultimoDia = (serie: Dia[]): Dia | null =>
  serie.length ? serie[serie.length - 1] : null;

/**
 * ¿Se puede hacer un pronóstico con esta serie? Una jugada por día válido,
 * entre todas las cotizaciones: la última fecha tiene que ser posterior a la
 * del último pronóstico. Una serie atrasada (más de 7 días sin valor nuevo
 * respecto de `hoy`, AAAA-MM-DD) no se ofrece.
 */
export function puedePronosticar(
  estado: Estado,
  casa: CasaMango,
  serie: Dia[],
  hoy: string,
): boolean {
  const ultimo = ultimoDia(serie);
  if (!ultimo || !estado.tutorial) return false;
  if (ultimo.fecha <= estado.ultimoPronostico) return false;
  if (
    estado.pronosticos.some((p) => p.casa === casa && p.fecha === ultimo.fecha)
  )
    return false;
  return diasEntre(ultimo.fecha, hoy) <= 7;
}

export function diasEntre(desde: string, hasta: string) {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) /
      86_400_000,
  );
}

/** AAAA-MM-DD de Buenos Aires para una hora en ms */
export function fechaDe(ahora: number) {
  return new Date(ahora - 3 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Registra el pronóstico sobre el último valor de `serie`. Devuelve null si
 * hoy no hay minijuegos o ya no se puede (otra pestaña, otro pronóstico).
 */
export function pronosticar(
  estado: Estado,
  casa: CasaMango,
  serie: Dia[],
  eleccion: Eleccion,
  ahora: number,
): Pronostico | null {
  if (!hayMinijuegos(estado, ahora)) return null;
  const hoy = fechaDe(ahora);
  if (!puedePronosticar(estado, casa, serie, hoy)) return null;
  const base = ultimoDia(serie)!;
  // El cierre que habilita la jugada ya tiene que poder existir
  if (base.fecha > hoy) return null;
  const pronostico: Pronostico = {
    casa,
    fecha: base.fecha,
    venta: base.venta,
    eleccion,
  };
  estado.pronosticos = [...estado.pronosticos, pronostico].slice(
    -MAXIMO_PENDIENTES,
  );
  estado.ultimoPronostico = base.fecha;
  return pronostico;
}

/** Cómo salió un pronóstico, o null si todavía no hay valor nuevo */
export function veredictoDe(
  p: Pronostico,
  serie: Dia[],
): { siguiente: Dia; veredicto: Veredicto } | null {
  const siguiente = serie.find((d) => d.fecha > p.fecha);
  if (!siguiente) return null;
  if (siguiente.venta === p.venta) return { siguiente, veredicto: "igual" };
  const subio = siguiente.venta > p.venta;
  return {
    siguiente,
    veredicto: subio === (p.eleccion === "sube") ? "acerto" : "erro",
  };
}

export interface Resuelto {
  pronostico: Pronostico;
  siguiente: Dia;
  veredicto: Veredicto;
  /** Lo que efectivamente entró */
  monedas: number;
}

/**
 * Resuelve los pronósticos que ya tienen valor nuevo y paga los aciertos:
 * +5 dentro del subtope de minijuegos. Cada uno se resuelve una sola vez
 * (se quita de la lista en el mismo paso que se paga). Un pronóstico más viejo
 * que la serie vence sin resultado. Sin minijuegos hoy (evento sensible), no
 * se toca nada.
 */
export function resolver(
  estado: Estado,
  series: Partial<Record<CasaMango, Dia[]>>,
  ahora: number,
): Resuelto[] {
  if (!hayMinijuegos(estado, ahora)) return [];
  const hoy = hoyDe(estado, ahora);
  const resueltos: Resuelto[] = [];
  const quedan: Pronostico[] = [];
  // Un pronóstico por fecha publicada: si hay repetidos (una copia mal
  // armada), solo el primero cuenta
  const vistas = new Set<string>();
  for (const p of estado.pronosticos) {
    if (vistas.has(p.fecha)) continue;
    vistas.add(p.fecha);
    const serie = series[p.casa];
    if (!serie?.length) {
      quedan.push(p);
      continue;
    }
    // Más viejo que la serie: el valor que le seguía quedó afuera y no se
    // puede saber cuál fue. Vence sin resultado (nunca se resuelve contra otro).
    if (p.fecha < serie[0].fecha) continue;
    const r = veredictoDe(p, serie);
    if (!r) {
      quedan.push(p);
      continue;
    }
    let monedas = 0;
    if (r.veredicto === "acerto") {
      const lugar = Math.max(0, SUBTOPE - hoy.minijuego);
      monedas = cobrar(estado, Math.min(PREMIO, lugar), ahora, "minijuego");
      hoy.minijuego += monedas;
      estado.aciertos += 1;
    }
    resueltos.push({ pronostico: p, ...r, monedas });
  }
  estado.pronosticos = quedan;
  return resueltos;
}
