import { describe, expect, test } from "bun:test";
import {
  BAYER,
  BORDE,
  FUNDIDO,
  MITAD,
  fundirUnion,
  tiraFuera,
} from "../src/mango/uniones";

const ALTO = 8;
/** Un bloque de `ancho` columnas donde el rojo es el número de columna y el verde la serie */
function bloque(ancho: number, serie: number, alfa = 255) {
  const b = new Uint8ClampedArray(ancho * ALTO * 4);
  for (let y = 0; y < ALTO; y++)
    for (let x = 0; x < ancho; x++)
      b.set([x, serie, y, alfa], (y * ancho + x) * 4);
  return b;
}
const px = (b: Uint8ClampedArray, ancho: number, x: number, y: number) =>
  Array.from(b.slice((y * ancho + x) * 4, (y * ancho + x) * 4 + 4));

describe("fundido tramado entre dos escenas", () => {
  const A = bloque(MITAD, 1);
  const B = bloque(MITAD, 2);
  const f = fundirUnion(A, B, ALTO);

  test("mide 48 columnas y no inventa colores: cada píxel es de A o de B", () => {
    expect(f.length).toBe(FUNDIDO * ALTO * 4);
    for (let y = 0; y < ALTO; y++)
      for (let x = 0; x < FUNDIDO; x++)
        expect([1, 2]).toContain(px(f, FUNDIDO, x, y)[1]);
  });

  test("a la izquierda es A (su espejo pasando el corte) y a la derecha es B", () => {
    for (let y = 0; y < ALTO; y++) {
      expect(px(f, FUNDIDO, 0, y).slice(0, 2)).toEqual([0, 1]);
      expect(px(f, FUNDIDO, FUNDIDO - 1, y).slice(0, 2)).toEqual([
        MITAD - 1,
        2,
      ]);
    }
  });

  test("las columnas de cada escena siguen su orden, con el espejo del otro lado del corte", () => {
    // en el corte, la columna de A es la última (23) y se espeja; la de B es la primera (0)
    const col = (x: number, serie: number) =>
      Array.from({ length: ALTO }, (_, y) => px(f, FUNDIDO, x, y)).filter(
        (p) => p[1] === serie,
      );
    for (const p of col(MITAD - 1, 1)) expect(p[0]).toBe(MITAD - 1);
    for (const p of col(MITAD, 1)) expect(p[0]).toBe(MITAD - 1);
    for (const p of col(MITAD - 1, 2)) expect(p[0]).toBe(0);
    for (const p of col(MITAD, 2)) expect(p[0]).toBe(0);
  });

  test("el tramado es el de Bayer: más B a medida que se avanza", () => {
    const deB = (x: number) =>
      Array.from({ length: ALTO }, (_, y) => px(f, FUNDIDO, x, y)[1]).filter(
        (s) => s === 2,
      ).length;
    const porColumna = Array.from({ length: FUNDIDO }, (_, x) => deB(x));
    expect(porColumna[2]).toBeLessThan(porColumna[FUNDIDO - 3]);
    // misma regla que en el diseño: B si j/48 > bayer/16 + 1/32
    for (let y = 0; y < ALTO; y++)
      for (let j = 0; j < FUNDIDO; j++)
        expect(px(f, FUNDIDO, j, y)[1]).toBe(
          j / FUNDIDO > BAYER[y % 4][j % 4] / 16 + 1 / 32 ? 2 : 1,
        );
  });

  test("el alfa viaja con el píxel y el resultado es siempre el mismo", () => {
    const g = fundirUnion(bloque(MITAD, 1, 0), bloque(MITAD, 2, 200), ALTO);
    const alfas = new Set<number>();
    for (let y = 0; y < ALTO; y++)
      for (let x = 0; x < FUNDIDO; x++) {
        const p = px(g, FUNDIDO, x, y);
        expect(p[3]).toBe(p[1] === 1 ? 0 : 200);
        alfas.add(p[3]);
      }
    expect(alfas.size).toBe(2);
    expect(fundirUnion(A, B, ALTO)).toEqual(f);
  });
});

describe("fuera de la zona, el borde de la escena vecina en espejo", () => {
  const borde = bloque(BORDE, 3);
  const ancho = 960;

  test("a la derecha arranca en la última columna y se espeja cada 48", () => {
    const t = tiraFuera(borde, ALTO, "derecha", ancho);
    expect(t.length).toBe(ancho * ALTO * 4);
    const rojo = (x: number) => px(t, ancho, x, 0)[0];
    expect(rojo(0)).toBe(BORDE - 1);
    expect(rojo(BORDE - 1)).toBe(0);
    // vuelve sobre sus pasos: no hay corte en el espejo
    expect(rojo(BORDE)).toBe(0);
    expect(rojo(2 * BORDE - 1)).toBe(BORDE - 1);
    expect(rojo(2 * BORDE)).toBe(BORDE - 1);
    for (let x = 1; x < ancho; x++)
      expect(Math.abs(rojo(x) - rojo(x - 1))).toBeLessThanOrEqual(1);
  });

  test("a la izquierda termina en la primera columna y la tira siguiente empalma", () => {
    const t = tiraFuera(borde, ALTO, "izquierda", ancho);
    const rojo = (x: number) => px(t, ancho, x, 0)[0];
    expect(rojo(ancho - 1)).toBe(0);
    expect(rojo(ancho - BORDE)).toBe(BORDE - 1);
    // dos tiras seguidas: el último píxel de una y el primero de la otra son iguales
    expect(rojo(0)).toBe(rojo(ancho - 1 - ((ancho - 1) % (2 * BORDE))));
    for (let x = 1; x < ancho; x++)
      expect(Math.abs(rojo(x) - rojo(x - 1))).toBeLessThanOrEqual(1);
  });

  test("solo usa píxeles del borde", () => {
    for (const de of ["izquierda", "derecha"] as const) {
      const t = tiraFuera(borde, ALTO, de, ancho);
      for (let x = 0; x < ancho; x++) expect(px(t, ancho, x, 3)[1]).toBe(3);
    }
  });
});
