import { describe, expect, test } from "bun:test";
import accesorios from "../src/mango/contenido/accesorios.json";
import {
  COLECCIONES,
  completa,
  completas,
  premiar,
} from "../src/mango/colecciones";
import { nuevo as estadoNuevo } from "../src/mango/guardado";

const ids = new Set(accesorios.map((a) => a.id));
const nuevo = () => ({ ...estadoNuevo(), accesorios: [] as string[] });

describe("colecciones", () => {
  test("cuatro de 6 piezas que existen, sin repetir entre ellas", () => {
    expect(COLECCIONES.length).toBe(4);
    const todas = COLECCIONES.flatMap((c) => c.piezas);
    expect(new Set(todas).size).toBe(24);
    for (const c of COLECCIONES) {
      expect(c.piezas.length).toBe(6);
      for (const id of [...c.piezas, c.legendario])
        expect(ids.has(id)).toBe(true);
      const l = accesorios.find((a) => a.id === c.legendario)!;
      expect(l.rareza).toBe("legendario");
      expect(l.vias).toContain("colección");
      // las piezas no son sensibles ni legendarias
      for (const id of c.piezas)
        expect(accesorios.find((a) => a.id === id)!.rareza).not.toBe(
          "legendario",
        );
    }
  });

  test("completa con las 6 piezas; El nido pide además el nivel 3", () => {
    const e = nuevo();
    const puerto = COLECCIONES[0];
    e.accesorios.push(...puerto.piezas.slice(0, 5));
    expect(completa(e, puerto)).toBe(false);
    e.accesorios.push(puerto.piezas[5]);
    expect(completa(e, puerto)).toBe(true);
    const nido = COLECCIONES[3];
    e.accesorios.push(...nido.piezas);
    expect(completa(e, nido)).toBe(false);
    e.nido = 3;
    expect(completa(e, nido)).toBe(true);
    expect(completas(e)).toBe(2);
  });

  test("premiar entrega el legendario una sola vez y sin monedas", () => {
    const e = nuevo();
    e.monedas = 50;
    e.accesorios.push(...COLECCIONES[1].piezas);
    expect(premiar(e).map((c) => c.id)).toEqual(["cabildo"]);
    expect(e.accesorios).toContain(COLECCIONES[1].legendario);
    expect(e.monedas).toBe(50);
    expect(premiar(e)).toEqual([]);
    expect(
      e.accesorios.filter((i) => i === COLECCIONES[1].legendario).length,
    ).toBe(1);
  });
});
