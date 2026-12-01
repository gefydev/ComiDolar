/**
 * Minijuegos (economia-v3.md §2). Reglas puras; los juegos en sí están en
 * `minijuegos/`. 3 partidas pagas por día entre todos los juegos, que se
 * descuentan al empezar; medalla por puntaje; subtope de 40 monedas por día
 * dentro del tope diario; 1 de barro por partida paga; una pieza por 5 oros en
 * días distintos. Sin azar en el premio: habilidad y constancia.
 */
import { cobrar, diaDe, hoyDe } from "./economia";
import type { Estado } from "./guardado";
import type { Accesorio } from "./tipos";

export const JUEGOS = ["lluvia", "memoria"] as const;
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
};
/** Pieza que da cada juego con 5 oros (a confirmar con Gena) */
export const PIEZAS: Record<Juego, string> = {
  lluvia: "a083",
  memoria: "a086",
};

/**
 * Lluvia: monedas atrapadas (más es mejor). Memoria: jugadas (menos es
 * mejor). De ejemplo: se ajustan jugando; el oro tiene que ser menos del 60 %.
 */
export const UMBRALES = {
  lluvia: { bronce: 12, plata: 20, oro: 28 },
  memoria: { oro: 8, plata: 11, bronce: 15 },
};
/** Lluvia: nunca caen más de ~100 monedas en 45 s; Memoria: no hay 6 parejas en menos de 6 s */
export const MAXIMO_LLUVIA = 100;
export const MINIMO_MEMORIA_S = 6;

export function medallaDe(juego: Juego, valor: number): Medalla {
  if (juego === "lluvia") {
    const u = UMBRALES.lluvia;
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

/** Tras un evento sensible no se ofrece ningún minijuego ese día */
export function hayMinijuegos(estado: Estado, ahora: number) {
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
  /** Memoria sin ningún error */
  perfecta?: boolean;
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

/** Puntajes que no se pueden conseguir jugando */
export function posible(juego: Juego, f: Final) {
  if (juego === "lluvia") return f.puntaje >= 0 && f.puntaje <= MAXIMO_LLUVIA;
  return (
    f.puntaje >= 0 &&
    (!f.completo || (f.puntaje >= 6 && f.segundos >= MINIMO_MEMORIA_S))
  );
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
    juego === "memoria" && !f.completo ? "nada" : medallaDe(juego, f.puntaje);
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
