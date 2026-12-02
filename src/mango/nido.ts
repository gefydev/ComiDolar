/**
 * El nido del hornero (economia-v3.md §3.1): el sumidero principal de monedas y
 * barro. Es solo para mostrar: no da monedas ni sube topes. Funciones puras.
 */
import nido from "./contenido/nido.json";
import type { Estado } from "./guardado";
import type { Accesorio } from "./tipos";

export const NIVELES = nido.niveles;
export const MAXIMO = NIVELES.length;
export const PERCHERO = nido.perchero;
export const COLGADORES = nido.perchero.colgadores.length;

export type Mejora = "ok" | "completo" | "faltan-monedas" | "faltan-barro";

/** Lo que cuesta el próximo nivel; null si ya está completo */
export const siguiente = (estado: Estado) => NIVELES[estado.nido] ?? null;

export function puedeMejorar(estado: Estado): Mejora {
  const proximo = siguiente(estado);
  if (!proximo) return "completo";
  if (estado.monedas < proximo.monedas) return "faltan-monedas";
  return estado.barro < proximo.barro ? "faltan-barro" : "ok";
}

/** Gastar no devuelve lugar en el tope del día: solo baja el saldo. */
export function mejorar(estado: Estado): Mejora {
  const resultado = puedeMejorar(estado);
  if (resultado !== "ok") return resultado;
  const proximo = siguiente(estado)!;
  estado.monedas -= proximo.monedas;
  estado.barro -= proximo.barro;
  estado.nido += 1;
  return resultado;
}

/** Las últimas piezas conseguidas que cuelgan del perchero (desde el nivel 4) */
export function colgadas(
  estado: Estado,
  accesorios: Accesorio[],
  /** Solo cuelgan las que tienen dibujo para mostrar */
  tieneIcono: (id: string) => boolean = () => true,
) {
  if (estado.nido < PERCHERO.desde) return [];
  const ids = new Set(accesorios.map((a) => a.id));
  return estado.accesorios
    .filter((id) => ids.has(id) && tieneIcono(id))
    .slice(-COLGADORES)
    .reverse();
}
