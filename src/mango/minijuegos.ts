/**
 * Minijuegos (economia-v3.md §2). Reglas puras; los juegos en sí están en
 * `minijuegos/`. 3 partidas pagas por día entre todos los juegos, que se
 * descuentan al empezar; medalla por puntaje; subtope de 40 monedas por día
 * dentro del tope diario; 1 de barro por partida paga; una pieza por 5 oros en
 * días distintos. Sin azar en el premio: habilidad y constancia.
 */
import { cobrar, diaDe, hoyDe } from "./economia";
import type { Estado } from "./guardado";
import { TOPE_NIDO } from "./minijuegos/nido-nucleo";
import { DURACION_VUELO, TOPE_POR_S } from "./minijuegos/vuelo-nucleo";
import { TOPE_VUELTO } from "./minijuegos/vuelto-nucleo";
import type { Accesorio } from "./tipos";

export const JUEGOS = ["lluvia", "memoria", "nido", "vuelto", "vuelo"] as const;
export type Juego = (typeof JUEGOS)[number];
export type Medalla = "oro" | "plata" | "bronce" | "nada";

export const PARTIDAS_POR_DIA = 3;
export const SUBTOPE = 40;
export const BONO_DEL_DIA = 5;
export const BARRO_POR_PARTIDA = 1;
export const OROS_PARA_PIEZA = 5;
export const MEDALLAS: Record<Exclude<Medalla, "nada">, number> = {
  bronce: 4,
  plata: 7,
  oro: 10,
};
export const NOMBRES: Record<Juego, string> = {
  lluvia: "Lluvia de monedas",
  memoria: "Memoria de billetes",
  nido: "El nido del hornero",
  vuelto: "El vuelto",
  vuelo: "Vuelo del hornero",
};
/** Pieza que da cada juego con 5 oros (a confirmar con Gena) */
export const PIEZAS: Record<Juego, string> = {
  lluvia: "a083",
  memoria: "a086",
  nido: "a085",
  vuelto: "a084",
  vuelo: "a087",
};

/**
 * Lluvia: monedas atrapadas (más es mejor). Memoria: jugadas (menos es
 * mejor). Medidos con jugadores simulados (`bun scripts/mango-umbrales.ts`):
 * el oro sale en menos del 60 % de las partidas del jugador bueno y la plata
 * está al alcance del promedio. Hay que cotejarlos con PostHog.
 */
export const UMBRALES = {
  lluvia: { bronce: 44, plata: 51, oro: 59 },
  /** Con movimiento reducido (todo cae más lento): se mide aparte */
  lluviaReducido: { bronce: 40, plata: 48, oro: 59 },
  memoria: { oro: 9, plata: 13, bronce: 17 },
  /** Nido: capas puestas en 60 s */
  nido: { bronce: 16, plata: 25, oro: 38 },
  /** Con la bolita más lenta y sin que se apure */
  nidoReducido: { bronce: 14, plata: 21, oro: 27 },
  /** Vuelto: vueltos justos en 60 s */
  vuelto: { bronce: 9, plata: 15, oro: 25 },
  /** Vuelo: ramas pasadas antes de perder las 3 plumas o de los 90 s */
  vuelo: { bronce: 7, plata: 11, oro: 28 },
  vueloReducido: { bronce: 7, plata: 11, oro: 35 },
};
/**
 * Lluvia: nunca caen más de ~100 monedas y la partida dura 45 s; Memoria: el
 * reloj corta a los 60 s (sin mínimo: con las cartas conocidas se puede ir muy rápido).
 */
export const MAXIMO_LLUVIA = 100;
export const DURACION_LLUVIA_S = 45;
export const DURACION_MEMORIA_S = 60;
export const MAXIMO_NIDO = TOPE_NIDO;
export const DURACION_NIDO_S = 60;
export const MAXIMO_VUELTO = TOPE_VUELTO;
export const DURACION_VUELTO_S = 60;
export const MAXIMO_VUELO_S = DURACION_VUELO / 1000;
const MARGEN_S = 2;

/** Los juegos donde más puntaje es mejor, con sus umbrales (y los de movimiento reducido) */
const SUBEN = {
  lluvia: [UMBRALES.lluvia, UMBRALES.lluviaReducido],
  nido: [UMBRALES.nido, UMBRALES.nidoReducido],
  vuelto: [UMBRALES.vuelto, UMBRALES.vuelto],
  vuelo: [UMBRALES.vuelo, UMBRALES.vueloReducido],
} as const;

export function medallaDe(
  juego: Juego,
  valor: number,
  reducido = false,
): Medalla {
  if (juego !== "memoria") {
    const u = SUBEN[juego][reducido ? 1 : 0];
    return valor >= u.oro
      ? "oro"
      : valor >= u.plata
        ? "plata"
        : valor >= u.bronce
          ? "bronce"
          : "nada";
  }
  const u = UMBRALES.memoria;
  return valor <= u.oro
    ? "oro"
    : valor <= u.plata
      ? "plata"
      : valor <= u.bronce
        ? "bronce"
        : "nada";
}

/** El juego rotativo del día: da +5 una vez */
export const juegoDelDia = (ahora: number): Juego =>
  JUEGOS[diaDe(ahora) % JUEGOS.length];

/** Partidas pagas que quedan hoy */
export function quedan(estado: Estado, ahora: number) {
  const hoy = hoyDe(estado, ahora);
  return Math.max(0, PARTIDAS_POR_DIA - hoy.partidas);
}

/** La dictadura también bloquea el juego mientras espera la historia. */
export function hayMinijuegos(estado: Estado, ahora: number) {
  const anio = estado.pendiente?.anio;
  if (anio !== undefined && anio >= 1976 && anio <= 1983) return false;
  return estado.sensibleDia !== diaDe(ahora);
}

/**
 * Empieza una partida. La paga se descuenta ya: recargar o salir no permite
 * repetirla. Devuelve null si hoy no hay minijuegos.
 */
export function empezar(estado: Estado, ahora: number) {
  if (!estado.tutorial || !hayMinijuegos(estado, ahora)) return null;
  const hoy = hoyDe(estado, ahora);
  const paga = hoy.partidas < PARTIDAS_POR_DIA;
  if (paga) hoy.partidas += 1;
  return { paga };
}

export interface Final {
  puntaje: number;
  /** Memoria: parejas, y si terminó */
  completo?: boolean;
  segundos: number;
  /** La pestaña se ocultó: la partida se corta */
  oculta?: boolean;
  /** Cuánto esperar antes de mostrar el resultado (la pantalla, no el cobro) */
  espera?: number;
  /** Memoria sin ningún error */
  perfecta?: boolean;
  /** Con movimiento reducido: Lluvia, Nido y Vuelo miden distinto */
  reducido?: boolean;
}

export interface Resultado {
  medalla: Medalla;
  paga: boolean;
  monedas: number;
  bono: number;
  barro: number;
  /** Pieza nueva por 5 oros */
  pieza: string | null;
  /** Se descartó por imposible o por cortarse */
  anulada: boolean;
}

/** Puntajes y tiempos que no se pueden conseguir jugando */
export function posible(juego: Juego, f: Final) {
  if (!Number.isInteger(f.puntaje) || f.puntaje < 0) return false;
  if (juego === "lluvia")
    return (
      f.puntaje <= MAXIMO_LLUVIA &&
      Math.abs(f.segundos - DURACION_LLUVIA_S) <= MARGEN_S
    );
  if (juego === "nido")
    return (
      f.puntaje <= MAXIMO_NIDO &&
      Math.abs(f.segundos - DURACION_NIDO_S) <= MARGEN_S
    );
  if (juego === "vuelto")
    return (
      f.puntaje <= MAXIMO_VUELTO &&
      Math.abs(f.segundos - DURACION_VUELTO_S) <= MARGEN_S
    );
  // Vuelo: dura hasta que se pierden las 3 plumas, y a lo sumo 90 s. Las
  // ramas pasan a una velocidad máxima: no se pueden pasar más que eso.
  if (juego === "vuelo")
    return (
      f.segundos >= 0 &&
      f.segundos <= MAXIMO_VUELO_S + MARGEN_S &&
      f.puntaje <= Math.ceil(f.segundos * TOPE_POR_S) + 1
    );
  if (f.completo)
    return (
      f.puntaje >= 6 &&
      f.segundos >= 0 &&
      f.segundos <= DURACION_MEMORIA_S + MARGEN_S
    );
  // Sin terminar: se acabó el tiempo
  return Math.abs(f.segundos - DURACION_MEMORIA_S) <= MARGEN_S;
}

/** Cobra el premio con el subtope de 40 por día; no hay azar. */
export function terminar(
  estado: Estado,
  juego: Juego,
  f: Final,
  paga: boolean,
  ahora: number,
  accesorios: Accesorio[],
): Resultado {
  const vacio: Resultado = {
    medalla: "nada",
    paga,
    monedas: 0,
    bono: 0,
    barro: 0,
    pieza: null,
    anulada: false,
  };
  const valido = posible(juego, f);
  // Cortada (pestaña oculta) o imposible: sin medalla; la paga ya se gastó
  if (!valido || f.oculta) {
    if (paga) {
      estado.barro += BARRO_POR_PARTIDA;
      vacio.barro = BARRO_POR_PARTIDA;
    }
    return { ...vacio, anulada: true };
  }
  const medalla =
    juego === "memoria" && !f.completo
      ? "nada"
      : medallaDe(juego, f.puntaje, f.reducido);
  if (!paga) return { ...vacio, medalla };
  const hoy = hoyDe(estado, ahora);
  const resultado: Resultado = { ...vacio, medalla };
  resultado.barro = BARRO_POR_PARTIDA;
  estado.barro += BARRO_POR_PARTIDA;
  const entra = (monto: number) => {
    const lugar = Math.max(0, SUBTOPE - hoy.minijuego);
    const dado = cobrar(estado, Math.min(monto, lugar), ahora, "minijuego");
    hoy.minijuego += dado;
    return dado;
  };
  if (medalla !== "nada") {
    resultado.monedas = entra(MEDALLAS[medalla]);
    // El juego del día da +5 una vez, también dentro del subtope
    if (juego === juegoDelDia(ahora) && !hoy.bonoJuego) {
      hoy.bonoJuego = true;
      resultado.bono = entra(BONO_DEL_DIA);
    }
  }
  if (medalla === "oro") {
    estado.oroTotal += 1;
    const dia = diaDe(ahora);
    const dias = estado.oros[juego] ?? [];
    if (!dias.includes(dia)) estado.oros[juego] = [...dias, dia].slice(-30);
    // Habilidad y constancia: 5 oros en días distintos
    const pieza = PIEZAS[juego];
    if (
      (estado.oros[juego]?.length ?? 0) >= OROS_PARA_PIEZA &&
      !estado.accesorios.includes(pieza) &&
      accesorios.some((a) => a.id === pieza)
    ) {
      estado.accesorios.push(pieza);
      resultado.pieza = pieza;
    }
  }
  if (juego === "memoria" && f.perfecta && f.completo)
    if (!estado.hitos.includes("memoria-de-elefante"))
      estado.hitos.push("memoria-de-elefante");
  return resultado;
}
