/**
 * Jugadores simulados para medir los umbrales de medalla (economia-v3.md §5:
 * "más de 60 % de oro en un juego: está fácil"). Son modelos, no personas: sus
 * números salen de supuestos y hay que cotejarlos con PostHog cuando haya
 * partidas reales (`mango_minijuego`).
 */
import { rng } from "./comun";
import { DURACION, limitarMango, nucleoLluvia } from "./lluvia-nucleo";
import { CENTRO, nucleoNido } from "./nido-nucleo";
import { ANCHO_RAMA, X_MANGO, nucleoVuelo } from "./vuelo-nucleo";
import { MONEDAS, monedasMinimas, nucleoVuelto } from "./vuelto-nucleo";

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
  /** Nido: desvío del momento del toque (ms, desvío) */
  toqueMs: number;
  /** Nido: chance de dejar pasar el centro sin tocar */
  distrae: number;
  /** Vuelo: cada cuánto decide si aletear (ms) */
  vueloMs: number;
  /** Vuelo: error al apuntar al hueco (px, desvío) */
  vueloPx: number;
  /** Vuelto: lo que tarda en leer y pensar la cuenta (ms) */
  pensarMs: number;
  /** Vuelto: ms por moneda que toca */
  msPorToque: number;
  /** Vuelto: chance de pasarse con una cuenta */
  errorCuenta: number;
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
    toqueMs: 85,
    distrae: 0.25,
    vueloMs: 230,
    vueloPx: 17,
    pensarMs: 2200,
    msPorToque: 650,
    errorCuenta: 0.12,
  },
  {
    nombre: "promedio",
    reaccionMs: 230,
    errorPx: 5,
    evita: 0.7,
    planea: 0.4,
    recuerda: 0.65,
    segPorCarta: 0.8,
    toqueMs: 52,
    distrae: 0.1,
    vueloMs: 150,
    vueloPx: 11,
    pensarMs: 1300,
    msPorToque: 430,
    errorCuenta: 0.05,
  },
  {
    nombre: "bueno",
    reaccionMs: 110,
    errorPx: 2.5,
    evita: 0.92,
    planea: 1,
    recuerda: 0.9,
    segPorCarta: 0.55,
    toqueMs: 26,
    distrae: 0.02,
    vueloMs: 100,
    vueloPx: 8,
    pensarMs: 650,
    msPorToque: 290,
    errorCuenta: 0.01,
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
      s.meta = limitarMango(destino);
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

/** Una partida del Nido: devuelve los aciertos */
export function jugarNido(perfil: Perfil, semilla: number, reducido = false) {
  const { s, paso, soltar, rapidez } = nucleoNido(reducido, semilla);
  const R = rng(semilla * 17 + 3);
  const dt = 8;
  let toqueEn: number | null = null;
  while (!s.fin) {
    if (s.estado === "espera" && toqueEn === null) {
      const v = rapidez();
      const hacia = (CENTRO - s.x) * s.dir;
      // Va hacia el centro: calcula cuándo llegará y decide si lo agarra
      if (hacia > 0 && R() >= perfil.distrae)
        toqueEn = s.t + (hacia / v) * 1000 + normal(R) * perfil.toqueMs;
      else if (hacia > 0) toqueEn = Infinity;
    }
    if (toqueEn !== null && s.t >= toqueEn) {
      soltar();
      toqueEn = null;
    }
    // Si rebotó antes de llegar, vuelve a decidir
    if (toqueEn === Infinity && (CENTRO - s.x) * s.dir <= 0) toqueEn = null;
    paso(dt);
  }
  return s.pts;
}

/** Una partida del Vuelo: devuelve las ramas pasadas */
export function jugarVuelo(perfil: Perfil, semilla: number, reducido = false) {
  const { s, paso, aletear } = nucleoVuelo(reducido, semilla);
  const R = rng(semilla * 23 + 9);
  const dt = 8;
  let espera = 0;
  while (!s.fin) {
    espera -= dt;
    if (espera <= 0) {
      espera = perfil.vueloMs * (0.7 + R() * 0.6);
      const error = normal(R) * perfil.vueloPx;
      const rama = s.ramas.find((r) => r.x + ANCHO_RAMA > X_MANGO - 6);
      // Aletea cuando está un poco por debajo del centro: cada aleteo sube ~20 px
      const meta = (rama ? rama.y : 100) + 10 + error;
      if (s.y > meta && s.vy > -40) aletear();
    }
    paso(dt);
  }
  return s.pts;
}

/** Una partida del Vuelto: devuelve los vueltos justos */
export function jugarVuelto(perfil: Perfil, semilla: number, reducido = false) {
  const { s, paso, dar } = nucleoVuelto(reducido, semilla);
  const R = rng(semilla * 29 + 1);
  const dt = 10;
  let listoEn = -1;
  let cliente = s.cliente;
  while (!s.fin) {
    if (
      s.fase === "atiende" &&
      s.cliente &&
      (cliente !== s.cliente || listoEn < 0)
    ) {
      cliente = s.cliente;
      const toques = monedasMinimas(s.cliente.vuelto);
      const piensa = perfil.pensarMs * (0.75 + R() * 0.5);
      listoEn = s.t + piensa + toques * perfil.msPorToque * (0.85 + R() * 0.3);
    }
    if (s.fase === "atiende" && listoEn >= 0 && s.t >= listoEn) {
      let falta = s.cliente!.vuelto;
      // Se pasa con una moneda de más: pierde ese cliente
      if (R() < perfil.errorCuenta) falta += 1 + Math.floor(R() * 4);
      for (const m of [...MONEDAS].reverse())
        while (falta >= m && s.fase === "atiende") {
          dar(m);
          falta -= m;
        }
      listoEn = -1;
    }
    paso(dt);
  }
  return s.aciertos;
}

export interface Distribucion {
  /** Valores ordenados */
  valores: number[];
  incompletas: number;
}

export function medir(
  perfil: Perfil,
  juego: "lluvia" | "memoria" | "nido" | "vuelto" | "vuelo",
  partidas: number,
  reducido = false,
): Distribucion {
  const valores: number[] = [];
  let incompletas = 0;
  for (let i = 1; i <= partidas; i++) {
    if (juego === "lluvia") valores.push(jugarLluvia(perfil, i, reducido));
    else if (juego === "nido") valores.push(jugarNido(perfil, i, reducido));
    else if (juego === "vuelo") valores.push(jugarVuelo(perfil, i, reducido));
    else if (juego === "vuelto") valores.push(jugarVuelto(perfil, i, reducido));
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
