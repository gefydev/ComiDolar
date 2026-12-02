/**
 * Colecciones por época (economia-v3.md §3.2): cuatro, de 6 piezas. El premio
 * es el legendario de cada una y una insignia: nunca monedas. Se calcula de lo
 * que ya hay guardado (no hay campo nuevo): una colección está completa si
 * tenés sus piezas (y el nido, si lo pide). Funciones puras.
 */
import colecciones from "./contenido/colecciones.json";
import type { Estado } from "./guardado";

export interface Coleccion {
  id: string;
  nombre: string;
  descripcion: string;
  piezas: string[];
  legendario: string;
  nido?: number;
}

export const COLECCIONES: Coleccion[] = colecciones;

/** Cuántas piezas de la colección tenés */
export const tenidas = (estado: Pick<Estado, "accesorios">, c: Coleccion) =>
  c.piezas.filter((id) => estado.accesorios.includes(id)).length;

export const completa = (
  estado: Pick<Estado, "accesorios" | "nido">,
  c: Coleccion,
) => tenidas(estado, c) === c.piezas.length && estado.nido >= (c.nido ?? 0);

export const completas = (estado: Pick<Estado, "accesorios" | "nido">) =>
  COLECCIONES.filter((c) => completa(estado, c)).length;

/**
 * Entrega el legendario de cada colección completa. No repite ni se pone solo
 * (ponerlo cumpliría otros logros). Devuelve las colecciones recién premiadas.
 */
export function premiar(estado: Estado) {
  const nuevas: Coleccion[] = [];
  for (const c of COLECCIONES) {
    if (!completa(estado, c) || estado.accesorios.includes(c.legendario))
      continue;
    estado.accesorios.push(c.legendario);
    nuevas.push(c);
  }
  return nuevas;
}
