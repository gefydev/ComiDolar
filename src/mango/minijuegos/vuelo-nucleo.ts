/**
 * Reglas del Vuelo del hornero, sin pantalla: sirve para el juego y para medir
 * los umbrales de medalla con jugadores simulados.
 * Un toque da un aletazo. Se pasan ramas por el hueco; chocar cuesta una de las
 * 3 plumas y tras la tercera se acaba. Como mucho dura 90 s.
 */
import { SUELO, W, rng } from "./comun";

export const DURACION_VUELO = 90_000;
export const PLUMAS = 3;
export const X_MANGO = 44;
export const RADIO = 5;
export const ANCHO_RAMA = 14;
export const SEPARACION = 68;
/** Con la velocidad máxima no se pasan más de estas ramas por segundo */
export const TOPE_POR_S = 1.25;

export interface Rama {
  x: number;
  /** Centro del hueco */
  y: number;
  contada?: boolean;
}

export function nucleoVuelo(reducido: boolean, semilla: number) {
  const R = rng(semilla);
  const V = reducido
    ? { avance: 46, gravedad: 430, aleteo: -130, hueco: 68, caida: 180 }
    : { avance: 58, gravedad: 460, aleteo: -135, hueco: 64, caida: 190 };
  const s = {
    t: 0,
    y: 100,
    vy: 0,
    ramas: [] as Rama[],
    /** Dónde va a salir la próxima */
    proxima: W + 24,
    pts: 0,
    plumas: PLUMAS,
    /** ms de invulnerabilidad tras un golpe */
    protegido: 0,
    /** Cuenta de golpes para que la pantalla lo muestre */
    golpes: 0,
    aleteos: 0,
    fin: false,
  };

  const avance = () => V.avance + (reducido ? 0 : Math.min(s.pts, 30) * 0.8);
  const nueva = () => {
    s.ramas.push({ x: s.proxima, y: 52 + R() * (SUELO - 52 - 52) });
    s.proxima += SEPARACION;
  };
  nueva();
  nueva();

  function aletear() {
    if (s.fin) return false;
    s.vy = V.aleteo;
    s.aleteos++;
    return true;
  }

  /** ¿Choca con la rama o con el techo y el suelo? */
  function choca(x: number, y: number) {
    if (y - RADIO <= 0 || y + RADIO >= SUELO) return true;
    for (const r of s.ramas) {
      if (x + RADIO <= r.x || x - RADIO >= r.x + ANCHO_RAMA) continue;
      if (y - RADIO < r.y - V.hueco / 2 || y + RADIO > r.y + V.hueco / 2)
        return true;
    }
    return false;
  }

  /** Avanza `dt` ms; devuelve true si en este paso terminó la partida */
  function paso(dt: number) {
    if (s.fin) return false;
    s.t += dt;
    const seg = dt / 1000;
    const v = avance();
    s.vy = Math.min(V.caida, s.vy + V.gravedad * seg);
    s.y += s.vy * seg;
    for (const r of s.ramas) r.x -= v * seg;
    s.proxima -= v * seg;
    while (s.proxima < W + 24 + SEPARACION) nueva();
    if (s.protegido > 0) s.protegido = Math.max(0, s.protegido - dt);
    else if (choca(X_MANGO, s.y)) {
      s.plumas--;
      s.golpes++;
      s.protegido = 1200;
      // Vuelve al hueco de la rama que viene, quieto
      const siguiente = s.ramas.find((r) => r.x + ANCHO_RAMA > X_MANGO - RADIO);
      s.y = siguiente ? siguiente.y : 100;
      s.vy = 0;
      if (s.plumas <= 0) {
        s.fin = true;
        return true;
      }
    }
    for (const r of s.ramas)
      if (!r.contada && r.x + ANCHO_RAMA < X_MANGO - RADIO) {
        r.contada = true;
        s.pts++;
      }
    s.ramas = s.ramas.filter((r) => r.x + ANCHO_RAMA > -4);
    if (s.t >= DURACION_VUELO) {
      s.fin = true;
      return true;
    }
    return false;
  }

  return { s, V, paso, aletear, avance };
}
