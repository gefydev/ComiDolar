/**
 * Reglas de Lluvia de monedas, sin pantalla: sirve para el juego y para medir
 * los umbrales de medalla con jugadores simulados (scripts/mango-umbrales.ts).
 */
import { H, SUELO, W, rng } from "./comun";

export const DURACION = 45_000;

export interface Cosa {
  x: number;
  y: number;
  cogida?: boolean;
  rota?: boolean;
  t?: number;
}

export function nucleoLluvia(reducido: boolean, semilla: number) {
  const R = rng(semilla);
  const V = reducido
    ? { mango: 80, moneda: 38, cascote: 48, cMs: 650, rMs: 2700, stun: 700 }
    : { mango: 115, moneda: 55, cascote: 72, cMs: 650, rMs: 1500, stun: 900 };
  const s = {
    t: 0,
    x: W / 2,
    meta: W / 2,
    dir: 1,
    mov: false,
    aturdido: 0,
    alegre: 0,
    monedas: [] as Cosa[],
    rocas: [] as Cosa[],
    polvo: [] as Cosa[],
    chispas: [] as Cosa[],
    pts: 0,
    fin: false,
    nc: V.cMs / 2,
    nr: 3000,
    teclas: new Set<string>(),
  };

  /** Avanza `dt` ms; devuelve true si en este paso terminó el tiempo */
  function paso(dt: number) {
    if (s.fin) return false;
    s.t += dt;
    if (s.aturdido > 0) s.aturdido -= dt;
    else {
      if (s.teclas.has("ArrowLeft")) s.meta = Math.max(14, s.x - 40);
      if (s.teclas.has("ArrowRight")) s.meta = Math.min(W - 14, s.x + 40);
      const d = s.meta - s.x;
      const st = (V.mango * dt) / 1000;
      s.mov = Math.abs(d) > 1;
      if (s.mov) {
        s.dir = d > 0 ? 1 : -1;
        s.x += Math.sign(d) * Math.min(Math.abs(d), st);
      }
    }
    if (s.alegre > 0) s.alegre -= dt;
    s.nc -= dt;
    if (s.nc <= 0) {
      s.nc += V.cMs * (0.7 + R() * 0.6);
      s.monedas.push({ x: 12 + R() * (W - 24), y: -16 });
    }
    if (s.t >= s.nr) {
      s.nr += V.rMs * (0.7 + R() * 0.6);
      s.rocas.push({ x: 12 + R() * (W - 24), y: -14 });
    }
    const v = reducido ? V.moneda : V.moneda + (s.t / 1000) * 0.6;
    for (const m of s.monedas) {
      m.y += (v * dt) / 1000;
      if (Math.abs(m.x - s.x) <= 18 && m.y > 138 && m.y < 176 && !m.cogida) {
        m.cogida = true;
        s.pts++;
        s.alegre = 300;
        if (!reducido) s.chispas.push({ x: m.x, y: m.y, t: 0 });
      }
    }
    for (const r of s.rocas) {
      r.y += (V.cascote * dt) / 1000;
      if (
        !r.rota &&
        s.aturdido <= 0 &&
        Math.abs(r.x - s.x) <= 13 &&
        r.y > 135 &&
        r.y < 182
      ) {
        r.rota = true;
        s.aturdido = V.stun;
        s.meta = s.x;
      }
      if (!r.rota && r.y >= SUELO - 12) {
        r.rota = true;
        s.polvo.push({ x: r.x, y: SUELO, t: 0 });
      }
    }
    s.monedas = s.monedas.filter((m) => !m.cogida && m.y < SUELO + 6);
    s.rocas = s.rocas.filter((r) => !r.rota);
    for (const p of s.polvo) p.t = (p.t ?? 0) + dt;
    for (const c of s.chispas) c.t = (c.t ?? 0) + dt;
    s.polvo = s.polvo.filter((p) => (p.t ?? 0) < 360);
    s.chispas = s.chispas.filter((c) => (c.t ?? 0) < 360);
    if (s.t >= DURACION) {
      s.fin = true;
      return true;
    }
    return false;
  }

  return { s, V, paso, H };
}
