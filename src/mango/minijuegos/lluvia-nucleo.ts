/**
 * Reglas de Lluvia de monedas, sin pantalla: sirve para el juego y para medir
 * los umbrales de medalla con jugadores simulados (scripts/mango-umbrales.ts).
 */
import { H, SUELO, W, rng } from "./comun";
import { CELDA_VESTIDA, tocaMango } from "./lluvia-contacto";

export const DURACION = 45_000;
export const MARGEN_MANGO = CELDA_VESTIDA / 2;

export const limitarMango = (x: number) =>
  Math.max(MARGEN_MANGO, Math.min(W - MARGEN_MANGO, x));

export interface Cosa {
  x: number;
  y: number;
  cogida?: boolean;
  rota?: boolean;
  t?: number;
}

export function nucleoLluvia(
  reducido: boolean,
  semilla: number,
  sinCopete = false,
) {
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
    s.mov = false;
    if (s.aturdido > 0) s.aturdido = Math.max(0, s.aturdido - dt);
    else {
      const flechas =
        Number(s.teclas.has("ArrowRight")) - Number(s.teclas.has("ArrowLeft"));
      const meta = limitarMango(
        flechas ? (flechas < 0 ? 0 : W) : s.teclas.size ? s.x : s.meta,
      );
      const distancia = meta - s.x;
      const paso = (V.mango * dt) / 1000;
      if (distancia && paso > 0) {
        s.dir = Math.sign(distancia);
        s.mov = true;
        s.x = Math.abs(distancia) <= paso ? meta : s.x + s.dir * paso;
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
    const puntosAntes = s.pts;
    for (const m of s.monedas) {
      m.y += (v * dt) / 1000;
      if (!m.cogida && tocaMango(s, "moneda", m.x, m.y, sinCopete)) {
        m.cogida = true;
        s.pts++;
        if (!reducido) s.chispas.push({ x: m.x, y: m.y, t: 0 });
      }
    }
    let golpe = false;
    for (const r of s.rocas) {
      r.y += (V.cascote * dt) / 1000;
      if (!r.rota && tocaMango(s, "cascote", r.x, r.y, sinCopete)) {
        r.rota = true;
        golpe = true;
      }
      if (!r.rota && Math.round(r.y) + 7 >= SUELO) {
        r.rota = true;
        s.polvo.push({ x: r.x, y: SUELO, t: 0 });
      }
    }
    // Todos los objetos de este cuadro chocan con la misma pose.
    if (s.pts > puntosAntes) s.alegre = 300;
    if (golpe) {
      if (s.aturdido <= 0) s.aturdido = V.stun;
      s.mov = false;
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
