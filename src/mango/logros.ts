/** Logros: una vez cada uno, sin azar. Nunca se pierden. */
import { cobrarPendiente } from "./economia";
import type { Estado } from "./guardado";
import type { Logro } from "./tipos";

export function progreso(logro: Logro, estado: Estado) {
  const cuanto = {
    jugados: estado.jugados,
    racha: estado.racha?.mejor ?? 0,
    siglos: estado.siglos.filter((s) => s === 16 || s === 17).length,
    historias: estado.historias.length,
    acarette: estado.historias.filter((id) => id.startsWith("B-")).length,
    casas: estado.casas.length,
  }[logro.tipo];
  return Math.min(cuanto, logro.meta);
}

/** Anota los recién cumplidos, cobra lo que entre y devuelve los nuevos. */
export function revisarLogros(estado: Estado, logros: Logro[], ahora: number) {
  const nuevos = logros.filter(
    (l) => !estado.logros.includes(l.id) && progreso(l, estado) >= l.meta,
  );
  estado.logros.push(...nuevos.map((l) => l.id));
  estado.porCobrar += nuevos.reduce((total, l) => total + l.monedas, 0);
  cobrarPendiente(estado, ahora);
  return nuevos;
}
