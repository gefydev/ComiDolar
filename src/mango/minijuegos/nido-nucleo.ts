/**
 * Reglas de El nido del hornero, sin pantalla: sirve para el juego y para
 * medir los umbrales de medalla con jugadores simulados.
 * Una bolita de barro va de lado a lado; se suelta con un toque y cae derecha.
 * Si cae sobre el nido, se suma una capa. Gana quien acierta más veces en 60 s.
 */
import { W, rng } from "./comun";

export const DURACION_NIDO = 60_000;
/** Lo que tarda la bolita en caer; es fijo, así que cada toque se decide al soltar */
export const CAIDA_MS = 360;
/** Pausa tras caer, antes de que vuelva a poder soltarse otra */
export const PAUSA_MS = 300;
export const CENTRO = W / 2;
/** Cuánto se puede desviar la bolita del centro y que igual cuente (px) */
export const TOLERANCIA = 6;
export const BORDE = 16;
/** Con una sola bolita cada CAIDA + PAUSA, nadie puede pasar de este tope */
export const TOPE_NIDO =
  Math.floor((DURACION_NIDO - CAIDA_MS) / (CAIDA_MS + PAUSA_MS)) + 1;

export interface Aterrizaje {
  /** Dónde cayó, en px del campo */
  x: number;
  /** Capa lograda (1 en adelante) o 0 si erró */
  acierto: boolean;
  t: number;
}

export function nucleoNido(reducido: boolean, semilla: number) {
  const R = rng(semilla);
  const base = reducido ? 68 : 84;
  const s = {
    t: 0,
    x: BORDE + R() * (W - 2 * BORDE),
    dir: R() < 0.5 ? -1 : 1,
    estado: "espera" as "espera" | "cae" | "pausa",
    /** ms desde que se soltó o desde que cayó */
    desde: 0,
    suelta: 0,
    pts: 0,
    fallos: 0,
    /** Desvío de cada capa puesta, para dibujar el nido torcido a gusto */
    capas: [] as number[],
    ultimo: null as Aterrizaje | null,
    fin: false,
  };

  /** Rapidez actual (px/s): sube con los aciertos, salvo con movimiento reducido */
  const rapidez = () => base + (reducido ? 0 : Math.min(s.pts, 30) * 1.7);

  function soltar() {
    if (s.fin || s.estado !== "espera") return false;
    s.estado = "cae";
    s.desde = 0;
    s.suelta = s.x;
    return true;
  }

  /** Avanza `dt` ms; devuelve true si en este paso terminó el tiempo */
  function paso(dt: number) {
    if (s.fin) return false;
    s.t += dt;
    if (s.estado === "espera" || s.estado === "pausa") {
      s.x += (s.dir * (rapidez() * dt)) / 1000;
      if (s.x <= BORDE) {
        s.x = BORDE;
        s.dir = 1;
      } else if (s.x >= W - BORDE) {
        s.x = W - BORDE;
        s.dir = -1;
      }
    }
    s.desde += dt;
    if (s.estado === "cae" && s.desde >= CAIDA_MS) {
      const acierto = Math.abs(s.suelta - CENTRO) <= TOLERANCIA;
      if (acierto) {
        s.pts++;
        s.capas.push(Math.round((s.suelta - CENTRO) / 3));
      } else s.fallos++;
      s.ultimo = { x: s.suelta, acierto, t: s.t };
      s.estado = "pausa";
      s.desde = 0;
    } else if (s.estado === "pausa" && s.desde >= PAUSA_MS) {
      s.estado = "espera";
      s.desde = 0;
    }
    if (s.t >= DURACION_NIDO) {
      s.fin = true;
      return true;
    }
    return false;
  }

  return { s, paso, soltar, rapidez };
}
