/**
 * Jugadores simulados para medir los umbrales de medalla (economia-v3.md §5:
 * "más de 60 % de oro en un juego: está fácil"). Son modelos, no personas: sus
 * números salen de supuestos y hay que cotejarlos con PostHog cuando haya
 * partidas reales (`mango_minijuego`).
 */
import { rng, W } from "./comun";
import { DURACION, nucleoLluvia } from "./lluvia-nucleo";

export interface Perfil {
  nombre: "principiante" | "promedio" | "bueno";
  /** Lluvia: cada cuánto decide a dónde ir (ms) */
  reaccionMs: number;
  /** Lluvia: error al apuntar (px, desvío) */
  errorPx: number;
  /** Lluvia: chance de esquivar un cascote que viene hacia donde va */
  evita: number;
  /** Lluvia: chance de ir a la moneda más urgente en vez de la más cercana */
  planea: number;
  /** Memoria: chance de recordar cada carta vista, por turno */
  recuerda: number;
  /** Memoria: segundos por carta que da vuelta */
  segPorCarta: number;
}

export const PERFILES: Perfil[] = [
  {
    nombre: "principiante",
    reaccionMs: 520,
    errorPx: 11,
    evita: 0.3,
    planea: 0,
    recuerda: 0.35,
    segPorCarta: 1.1,
  },
  {
    nombre: "promedio",
    reaccionMs: 230,
    errorPx: 5,
    evita: 0.7,
    planea: 0.4,
    recuerda: 0.65,
    segPorCarta: 0.8,
  },
  {
    nombre: "bueno",
    reaccionMs: 110,
    errorPx: 2.5,
    evita: 0.92,
    planea: 1,
    recuerda: 0.9,
    segPorCarta: 0.55,
  },
];

const normal = (R: () => number) =>
  Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());

/** Una partida de Lluvia: devuelve las monedas atrapadas */
export function jugarLluvia(perfil: Perfil, semilla: number, reducido = false) {
  const { s, V, paso } = nucleoLluvia(reducido, semilla);
  const R = rng(semilla * 7 + 13);
  let espera = 0;
  const dt = 16;
  while (!s.fin) {
    espera -= dt;
    if (espera <= 0 && s.aturdido <= 0) {
      espera = perfil.reaccionMs * (0.7 + R() * 0.6);
      const v = reducido ? V.moneda : V.moneda + (s.t / 1000) * 0.6;
      // Monedas que todavía se pueden alcanzar antes de llegar a la zona de atrape
      const posibles = s.monedas
        .filter((m) => !m.cogida && m.y > -10 && m.y < 140)
        .map((m) => ({
          m,
          llega: (138 - m.y) / v,
          falta: Math.max(0, Math.abs(m.x - s.x) - 18) / V.mango,
        }))
        .filter((c) => c.falta <= c.llega + 0.1);
      let destino = s.x;
      if (posibles.length) {
        const urgente = [...posibles].sort((a, b) => a.llega - b.llega)[0];
        const cercana = [...posibles].sort(
          (a, b) => Math.abs(a.m.x - s.x) - Math.abs(b.m.x - s.x),
        )[0];
        destino = (R() < perfil.planea ? urgente : cercana).m.x;
      }
      destino += normal(R) * perfil.errorPx;
      // Un cascote que viene justo hacia donde va: se corre si lo ve
      for (const r of s.rocas)
        if (r.y > 40 && r.y < 135 && Math.abs(r.x - destino) < 17)
          if (R() < perfil.evita)
            destino = r.x + (r.x >= destino ? -1 : 1) * (19 + R() * 4);
      s.meta = Math.max(14, Math.min(W - 14, destino));
    }
    paso(dt);
  }
  return s.pts;
}

/** Una partida de Memoria: devuelve jugadas y si alcanzó el tiempo */
export function jugarMemoria(perfil: Perfil, semilla: number) {
  const R = rng(semilla * 11 + 5);
  const baraja = Array.from({ length: 6 }, (_, i) => [i, i]).flat();
  for (let i = baraja.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [baraja[i], baraja[j]] = [baraja[j], baraja[i]];
  }
  const hechas = new Set<number>();
  /** Posición → lo que cree recordar */
  let sabe = new Map<number, number>();
  let jugadas = 0;
  let t = 0;
  const olvida = () => {
    sabe = new Map([...sabe].filter(() => R() < perfil.recuerda));
  };
  const libres = () => baraja.map((_, i) => i).filter((i) => !hechas.has(i));
  while (hechas.size < 12 && t < 60) {
    jugadas++;
    olvida();
    const libre = libres();
    // ¿Hay una pareja que recuerda entera?
    const vistas = new Map<number, number[]>();
    for (const [pos, carta] of sabe)
      vistas.set(carta, [...(vistas.get(carta) ?? []), pos]);
    const pareja = [...vistas.values()].find((p) => p.length === 2);
    let a: number;
    let b: number;
    if (pareja) [a, b] = pareja;
    else {
      const desconocidas = libre.filter((i) => !sabe.has(i));
      a = desconocidas[Math.floor(R() * desconocidas.length)];
      sabe.set(a, baraja[a]);
      const amiga = [...sabe].find(([p, c]) => p !== a && c === baraja[a]);
      if (amiga) b = amiga[0];
      else {
        const otras = libre.filter((i) => i !== a && !sabe.has(i));
        // Si no queda ninguna desconocida, hay que repetir una conocida
        const lista = otras.length ? otras : libre.filter((i) => i !== a);
        b = lista[Math.floor(R() * lista.length)];
        sabe.set(b, baraja[b]);
      }
    }
    t += perfil.segPorCarta * 2 + (baraja[a] === baraja[b] ? 0.3 : 0.9);
    if (t > 60) break;
    if (baraja[a] === baraja[b]) {
      hechas.add(a);
      hechas.add(b);
      sabe.delete(a);
      sabe.delete(b);
    }
  }
  return { jugadas, completo: hechas.size === 12 };
}

export interface Distribucion {
  /** Valores ordenados */
  valores: number[];
  incompletas: number;
}

export function medir(
  perfil: Perfil,
  juego: "lluvia" | "memoria",
  partidas: number,
  reducido = false,
): Distribucion {
  const valores: number[] = [];
  let incompletas = 0;
  for (let i = 1; i <= partidas; i++) {
    if (juego === "lluvia") valores.push(jugarLluvia(perfil, i, reducido));
    else {
      const r = jugarMemoria(perfil, i);
      if (r.completo) valores.push(r.jugadas);
      else incompletas++;
    }
  }
  valores.sort((a, b) => a - b);
  return { valores, incompletas };
}

export const DURACION_LLUVIA = DURACION;
