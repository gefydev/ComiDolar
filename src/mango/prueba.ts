/**
 * Atajos para revisar el juego (`?anio=1652&turno=20&evento=1813-01&monedas=2000`): solo en
 * local y en las vistas previas. Los decide el build, no el host: el deploy de
 * Production también responde en alias `*.vercel.app`, y ahí no existen.
 */
import { pool, type EventoPublico } from "./logica";

const HOSTS_DE_PRUEBA =
  /^(localhost|127\.0\.0\.1)$|\.(trycloudflare\.com|vercel\.app)$/;

/** ¿Este build lleva los atajos? Nunca el de Production ni el de lanzamiento */
export const atajosHabilitados = (env: Record<string, string | undefined>) =>
  env.VERCEL_ENV !== "production" && env.MANGO_HABILITADO !== "lanzamiento";

export function parametrosDePrueba(
  hostname: string,
  busqueda: string,
  /** Lo que decidió el build (`atajosHabilitados`); sin esto, nada */
  habilitado: boolean | undefined,
) {
  return habilitado && HOSTS_DE_PRUEBA.test(hostname)
    ? new URLSearchParams(busqueda)
    : new URLSearchParams();
}

/** Año de una historia por su id («1813-01» → 1813); null si no lo trae */
export function anioDeId(id: string) {
  const anio = /^(\d{4})-/.exec(id)?.[1];
  return anio ? Number(anio) : null;
}

/**
 * El año en que sale una historia pedida con `?evento=`: el del id si cabe,
 * si no el primero de su rango y si no su década. Solo cuenta el que de verdad
 * la deja salir: así se abre cualquier ficha, con id con año o sin él.
 */
export function anioDeFicha(
  ficha: Pick<EventoPublico, "id" | "decada" | "rango">,
  zona: [number, number],
) {
  const candidatos = [anioDeId(ficha.id), ficha.rango?.[0], ficha.decada];
  return (
    candidatos.find(
      (a): a is number =>
        typeof a === "number" &&
        pool([ficha as EventoPublico], a, zona).length > 0,
    ) ?? null
  );
}

type Pendiente = { id: string; anio: number } | null;

/**
 * La historia de `?evento=`, ya validada para el año, queda pendiente aunque haya
 * otra (de una visita anterior o sorteada antes). Devuelve si cambió algo.
 */
export function fijarEvento(
  estado: { pendiente: Pendiente },
  id: string,
  anio: number,
) {
  if (estado.pendiente?.id === id && estado.pendiente.anio === anio)
    return false;
  estado.pendiente = { id, anio };
  return true;
}

/**
 * Mientras la historia pedida siga sin resolverse, ningún turno nuevo la pisa
 * (el sorteo reemplaza al evento que nunca se abrió): se corre la cuenta de
 * turnos. Devuelve si la historia sigue pendiente.
 */
export function sostenerEvento(
  estado: { pendiente: Pendiente; ultimo: number },
  id: string,
  anio: number,
  ahora: number,
  cada: number,
) {
  if (estado.pendiente?.id !== id || estado.pendiente.anio !== anio)
    return false;
  if (ahora - estado.ultimo >= cada) estado.ultimo = ahora;
  return true;
}
