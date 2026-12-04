/**
 * Cinemáticas de eventos: qué versión toca, qué placa lleva, cómo se parte el
 * texto y cuándo pasa cada cosa. Sin DOM: lo dibuja `cine-ui.ts`.
 */
import type { Evento } from "./tipos";

export type TipoDeCine = "completa" | "sobria" | "corta";

/** Lo que se reproduce esta vez */
export interface Version {
  /** completa: ~10 s con paneo; corta: ~3 s, sin paneo */
  largo: "completa" | "corta";
  /** Sin tramado, sin paneo y con fundidos lineales lentos (temas sensibles) */
  sobrio: boolean;
}

type FichaDeCine = Pick<Evento, "id" | "cine" | "sensible">;

/**
 * Qué versión toca, o null si la historia sigue con el botón. La completa
 * (y la sobria) se ve la primera vez que aparece cada ficha; después, la corta.
 */
export function versionDe(
  ficha: FichaDeCine,
  vistas: readonly string[],
): Version | null {
  if (!ficha.cine) return null;
  const sobrio = ficha.cine === "sobria" || ficha.sensible;
  if (ficha.cine === "corta") return { largo: "corta", sobrio };
  return { largo: vistas.includes(ficha.id) ? "corta" : "completa", sobrio };
}

export interface Placa {
  /** «Mientras tanto», solo en esas historias */
  kicker?: string;
  lugar: string;
  /** El año del jugador */
  anio: number;
}

export interface Guion {
  placa: Placa;
  /** «Mientras tanto · Río de la Plata · 1300» */
  cabecera: string;
  titulo: string;
  /** El texto, por partes (el de la ficha, sin repetir lo que dice la placa) */
  partes: string[];
}

const MIENTRAS = /^Mientras tanto, en (?:el|la|los|las) [^.]+\.\s+/;
const LUGAR = /^([^,.]{2,60}),\s+[^.]*\d{4}\./;

const palabras = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** Frases: se corta después de un punto seguido de mayúscula, comilla o número */
const frases = (t: string) =>
  t
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑÜ¿¡"«“0-9])/u)
    .map((s) => s.trim())
    .filter(Boolean);

/** Reparte las frases en 1 a 3 partes de largo parecido */
export function partirTexto(texto: string, max = 3): string[] {
  const f = frases(texto);
  if (f.length <= 1) return f;
  const cuantas = Math.min(max, f.length);
  const meta = palabras(texto) / cuantas;
  const partes: string[] = [];
  let actual: string[] = [];
  let largo = 0;
  for (const [i, frase] of f.entries()) {
    actual.push(frase);
    largo += palabras(frase);
    // Se abre otra parte cuando la actual llegó a su cuota y todavía queda texto
    if (partes.length < cuantas - 1 && largo >= meta && i < f.length - 1) {
      partes.push(actual.join(" "));
      actual = [];
      largo = 0;
    }
  }
  partes.push(actual.join(" "));
  return partes;
}

/**
 * @param lugarDeEscena nombre del lugar de la escena propia (del manifiesto)
 * @param anio año del jugador cuando llegó la historia
 */
export function guionDe(
  ficha: Pick<Evento, "titulo" | "intro" | "escena">,
  lugarDeEscena: string | undefined,
  anio: number,
  lugarDelTramo = "",
): Guion {
  const mientras = MIENTRAS.exec(ficha.intro);
  if (mientras || ficha.escena) {
    const lugar =
      lugarDeEscena ||
      /^Mientras tanto, en ((?:el|la|los|las) [^.]+)\./.exec(
        ficha.intro,
      )?.[1] ||
      lugarDelTramo;
    const resto = mientras
      ? ficha.intro.slice(mientras[0].length)
      : ficha.intro;
    return {
      placa: { kicker: "Mientras tanto", lugar, anio },
      cabecera: `Mientras tanto · ${lugar} · ${anio}`,
      titulo: ficha.titulo,
      partes: partirTexto(resto),
    };
  }
  const lugar = LUGAR.exec(ficha.intro)?.[1] || lugarDelTramo;
  return {
    placa: { lugar, anio },
    cabecera: `${lugar} · ${anio}`,
    titulo: ficha.titulo,
    partes: partirTexto(ficha.intro),
  };
}

/** Lo que tarda en leerse una parte (s) */
export const lectura = (texto: string) => 1.2 + 0.14 * palabras(texto);

export interface Tiempos {
  /** Cuánto tardan las barras en entrar */
  barras: number;
  /** Disolución (tramada) o fundido lineal desde negro */
  fundido: number;
  placa: [number, number];
  /** Entra la tarjeta del texto */
  tarjeta: number;
  /** Cuándo aparece cada parte */
  partes: number[];
  /** Cuándo salen las barras y entran las opciones; hasta ahí dura el paneo */
  opciones: number;
  /** Hay paneo de cámara */
  paneo: boolean;
  /** Aparición por pasos (pixel art) en vez de fundido lineal */
  pasos: boolean;
}

export function tiempos(version: Version, partes: string[]): Tiempos {
  const { largo, sobrio } = version;
  if (largo === "corta")
    return {
      barras: 0.5,
      fundido: 0.5,
      placa: [0.3, 1.9],
      tarjeta: 1.7,
      // La corta muestra el texto entero junto
      partes: [1.9],
      opciones: 2.9,
      paneo: false,
      pasos: !sobrio,
    };
  const t0 = sobrio ? 4.0 : 3.5;
  const empieza: number[] = [];
  let t = t0;
  for (const p of partes) {
    empieza.push(t);
    t += lectura(p);
  }
  if (!empieza.length) empieza.push(t0);
  return {
    barras: sobrio ? 1 : 0.7,
    fundido: sobrio ? 1.6 : 1.4,
    placa: sobrio ? [1.0, 3.4] : [0.8, 3.0],
    tarjeta: sobrio ? 3.8 : 3.2,
    partes: empieza,
    opciones: t + (sobrio ? 1.2 : 0.9),
    paneo: !sobrio,
    pasos: !sobrio,
  };
}
