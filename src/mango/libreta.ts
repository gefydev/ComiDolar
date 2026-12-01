import { diaDe } from "./economia";
import type { Estado } from "./guardado";

export interface PaginaLibreta {
  id: string;
  destino: string;
  fecha: string;
  titulo: string;
  dibujo: string;
  nota: string;
  fuentes: { titulo: string; url: string | null }[];
}

export function paginasJugadas(
  estado: Pick<Estado, "historias" | "paginasJugadas">,
) {
  return new Set([...estado.historias, ...estado.paginasJugadas]);
}

export function animoDe(estado: Estado, leidas: number, completo: boolean) {
  if (completo) return "orgulloso";
  if (leidas > 0) return "inspirado";
  if (estado.viajes > 0 || estado.jugados > 0) return "curioso";
  if (estado.toques > 0) return "contento";
  return "tranquilo";
}

export function cebarMate(estado: Estado, ahora: number) {
  const dia = diaDe(ahora);
  if (estado.sinMate || dia <= estado.mateDia) return false;
  estado.mateDia = dia;
  return true;
}
