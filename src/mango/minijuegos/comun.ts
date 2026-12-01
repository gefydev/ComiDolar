/** Piezas comunes de los dos minijuegos (arte y base de Diseño: diseno/minijuegos). */
export const W = 160;
export const H = 200;
export const SUELO = 190;
const BASE = "/mango/minijuegos/";

/** Generador repetible, para probar con una semilla */
export const rng = (s: number) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const imagen = (ruta: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error(`No cargó ${ruta}`));
    i.src = ruta;
  });
export const del = (nombre: string) => imagen(`${BASE}${nombre}.png`);
export const sprite = (nombre: string) =>
  imagen(`/mango/sprites/${nombre}.png`);

/** Cuántas veces se agranda el campo (siempre un entero) */
export function escala(ancho: number, alto: number) {
  return Math.max(1, Math.min(4, Math.floor(Math.min(ancho / W, alto / H))));
}

export interface Opciones {
  reducido: boolean;
  semilla: number;
  /** Cuando termina la partida, con lo que se jugó */
  alFin: (final: {
    puntaje: number;
    completo?: boolean;
    perfecta?: boolean;
    segundos: number;
    oculta?: boolean;
    espera?: number;
    reducido?: boolean;
  }) => void;
}

export interface Partida {
  /** Empieza a correr el tiempo */
  empezar?: () => void;
  /** Termina sin premio y limpia todo */
  salir: () => void;
}
