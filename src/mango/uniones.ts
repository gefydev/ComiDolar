/**
 * Uniones entre escenas (lógica pura, sin canvas).
 *
 * Cada escena es una tira de 960 columnas con su propio cielo, horizonte y
 * suelo en los bordes. Donde se tocan dos escenas distintas hay un fundido
 * tramado de 48 px (24 de cada lado) y fuera de la zona el borde de la escena
 * vecina se prolonga en espejo: nunca más un cacho de pasto de otro lugar.
 * Los píxeles se eligen enteros, con su alfa: nada se mezcla.
 */

/** Columnas de cada escena que entran en una unión (la mitad del fundido) */
export const MITAD = 24;
/** Ancho del fundido */
export const FUNDIDO = MITAD * 2;
/** Ancho de las columnas que se prolongan fuera de la zona (y su período es el doble) */
export const BORDE = FUNDIDO;

export const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Copia un píxel RGBA de un bloque de `ancho` columnas a otro */
function pixel(
  destino: Uint8ClampedArray,
  xd: number,
  anchoD: number,
  origen: Uint8ClampedArray,
  xo: number,
  anchoO: number,
  y: number,
) {
  const d = (y * anchoD + xd) * 4;
  const o = (y * anchoO + xo) * 4;
  destino[d] = origen[o];
  destino[d + 1] = origen[o + 1];
  destino[d + 2] = origen[o + 2];
  destino[d + 3] = origen[o + 3];
}

/**
 * La franja de 48 columnas de la unión A|B.
 * @param aFin las últimas 24 columnas de A (RGBA, 24 de ancho)
 * @param bIni las primeras 24 columnas de B (RGBA, 24 de ancho)
 * Cada escena se prolonga en espejo del otro lado del corte (s = 0).
 */
export function fundirUnion(
  aFin: Uint8ClampedArray,
  bIni: Uint8ClampedArray,
  alto: number,
) {
  const salida = new Uint8ClampedArray(FUNDIDO * alto * 4);
  for (let j = 0; j < FUNDIDO; j++) {
    // Columna de A: antes del corte la suya, después su espejo
    const ka = j < MITAD ? j : FUNDIDO - 1 - j;
    // Columna de B: antes del corte su espejo, después la suya
    const kb = j < MITAD ? MITAD - 1 - j : j - MITAD;
    const wB = j / FUNDIDO;
    for (let y = 0; y < alto; y++) {
      const usaB = wB > BAYER[y % 4][j % 4] / 16 + 1 / 32;
      if (usaB) pixel(salida, j, FUNDIDO, bIni, kb, MITAD, y);
      else pixel(salida, j, FUNDIDO, aFin, ka, MITAD, y);
    }
  }
  return salida;
}

export type Lado = "izquierda" | "derecha";

/**
 * Una tira completa de fuera de la zona: el borde de la escena vecina
 * prolongado en espejo cada 48 columnas, sin fundido.
 * @param borde 48 columnas: las primeras de la primera escena (izquierda) o las
 *   últimas de la última (derecha)
 */
export function tiraFuera(
  borde: Uint8ClampedArray,
  alto: number,
  de: Lado,
  ancho = 960,
) {
  const salida = new Uint8ClampedArray(ancho * alto * 4);
  for (let x = 0; x < ancho; x++) {
    // Distancia al borde de la zona: la tira de la izquierda termina en él
    const d = de === "derecha" ? x : ancho - 1 - x;
    const r = d % (BORDE * 2);
    const idx = r < BORDE ? r : BORDE * 2 - 1 - r;
    // A la izquierda la escena empieza en su columna 0; a la derecha acaba en la última
    const k = de === "derecha" ? BORDE - 1 - idx : idx;
    for (let y = 0; y < alto; y++) pixel(salida, x, ancho, borde, k, BORDE, y);
  }
  return salida;
}
