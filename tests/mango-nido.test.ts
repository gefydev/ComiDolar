import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { datosPublicos } from "../src/mango/datos";
import { interpretar, nuevo, type Estado } from "../src/mango/guardado";
import { cuantasFrases } from "../src/mango/frases";
import { progreso, revisarLogros } from "../src/mango/logros";
import {
  MAXIMO,
  NIVELES,
  colgadas,
  mejorar,
  puedeMejorar,
  siguiente,
} from "../src/mango/nido";
import { huella, limpiar } from "../src/mango/respaldo/partida";

const datos = datosPublicos();
const T = Date.UTC(2027, 0, 15, 15);
const contexto = {
  accesorios: datos.accesorios,
  frases: Object.fromEntries(
    Object.entries(datos.frases).map(([v, f]) => [v, cuantasFrases(f)]),
  ),
};
const con = (cambios: Partial<Estado> = {}): Estado => ({
  ...nuevo(),
  tutorial: true,
  ...cambios,
});

describe("nido", () => {
  test("6 niveles con los montos de economia-v3 §3.1 y su dibujo", () => {
    expect(NIVELES.map((n) => [n.monedas, n.barro])).toEqual([
      [200, 5],
      [350, 10],
      [550, 15],
      [800, 20],
      [1100, 25],
      [1500, 30],
    ]);
    expect(NIVELES.reduce((t, n) => t + n.monedas, 0)).toBe(4500);
    expect(NIVELES.reduce((t, n) => t + n.barro, 0)).toBe(105);
    for (const n of NIVELES)
      expect(existsSync(`public/mango/nido/${n.archivo}`)).toBe(true);
    expect(existsSync("public/mango/nido/barro.png")).toBe(true);
  });

  test("mejorar gasta monedas y barro y exige las dos cosas", () => {
    const e = con({ monedas: 199, barro: 5 });
    expect(puedeMejorar(e)).toBe("faltan-monedas");
    e.monedas = 200;
    e.barro = 4;
    expect(mejorar(e)).toBe("faltan-barro");
    expect([e.nido, e.monedas, e.barro]).toEqual([0, 200, 4]);
    e.barro = 7;
    expect(mejorar(e)).toBe("ok");
    expect([e.nido, e.monedas, e.barro]).toEqual([1, 0, 2]);
    expect(siguiente(e)?.nivel).toBe(2);
  });

  test("no pasa del nivel 6 y gastar no toca el tope del día", () => {
    const e = con({ monedas: 10_000, barro: 200 });
    const hoy = { ganado: 0 };
    for (let i = 0; i < MAXIMO; i++) expect(mejorar(e)).toBe("ok");
    expect(e.nido).toBe(6);
    expect(e.monedas).toBe(10_000 - 4500);
    expect(e.barro).toBe(200 - 105);
    expect(mejorar(e)).toBe("completo");
    expect(siguiente(e)).toBeNull();
    expect(e.nido).toBe(6);
    expect(hoy.ganado).toBe(0);
  });

  test("los logros Nido propio (3) y Nido lleno (6) salen con el nivel", () => {
    const ids = (e: Estado) =>
      revisarLogros(e, datos.logros, T, contexto).map((l) => l.id);
    expect(ids(con({ nido: 2 }))).not.toContain("nido-propio");
    expect(ids(con({ nido: 3 }))).toContain("nido-propio");
    const e = con({ nido: 5 });
    expect(ids(e)).not.toContain("nido-lleno");
    e.nido = 6;
    expect(ids(e)).toContain("nido-lleno");
    const lleno = datos.logros.find((l) => l.id === "nido-lleno")!;
    expect(progreso(lleno, e, contexto)).toBe(6);
  });

  test("el perchero muestra las últimas 3 piezas, desde el nivel 4", () => {
    const todas = datos.accesorios.slice(0, 5).map((a) => a.id);
    const e = con({ accesorios: todas, nido: 3 });
    expect(colgadas(e, datos.accesorios)).toEqual([]);
    e.nido = 4;
    expect(colgadas(e, datos.accesorios)).toEqual(todas.slice(-3).reverse());
    expect(colgadas(e, datos.accesorios, (id) => id !== todas[4])).toEqual([
      todas[3],
      todas[2],
      todas[1],
    ]);
  });

  test("el nivel se guarda, se sanea y viaja en la copia", () => {
    const e = con({ nido: 4 });
    expect(interpretar(JSON.stringify(e)).nido).toBe(4);
    expect(interpretar('{"v":1,"nido":99}').nido).toBe(6);
    expect(interpretar('{"v":1,"nido":-3}').nido).toBe(0);
    expect(interpretar('{"v":1,"nido":2.5}').nido).toBe(0);
    expect(interpretar('{"v":1,"nido":"x"}').nido).toBe(0);
    expect(limpiar(e)?.nido).toBe(4);
    expect(huella(e)).not.toBe(huella(con({ nido: 3 })));
  });
});
