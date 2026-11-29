/** Logros: solo insignias hasta que se apruebe la economía. */
import type { Estado } from "./guardado";
import type { Logro } from "./tipos";

/** Día calendario de Buenos Aires (UTC-3, sin horario de verano). */
export const diaDe = (ms: number) =>
  Math.floor((ms - 3 * 3_600_000) / 86_400_000);

/**
 * Racha amable: cada día salteado baja 2 escalones; con 3 o más, vuelve a
 * empezar. Una fecha ya contada o anterior (reloj atrasado) no cambia nada.
 */
export function contarDia(racha: Estado["racha"], ahora: number) {
  const dia = diaDe(ahora);
  if (racha && dia <= racha.dia) return racha;
  const salteados = racha ? dia - racha.dia - 1 : Infinity;
  const previos = salteados >= 3 ? 0 : Math.max(0, racha!.dias - 2 * salteados);
  return {
    dia,
    dias: previos + 1,
    mejor: Math.max(racha?.mejor ?? 0, previos + 1),
  };
}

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

/** Anota los logros recién cumplidos y los devuelve. Nunca se pierden. */
export function revisarLogros(estado: Estado, logros: Logro[]) {
  const nuevos = logros.filter(
    (l) => !estado.logros.includes(l.id) && progreso(l, estado) >= l.meta,
  );
  estado.logros.push(...nuevos.map((l) => l.id));
  return nuevos;
}
