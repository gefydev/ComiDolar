import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { contenido, contenidoDeTramo, datosPublicos } from "../src/mango/datos";
import { tramoDe, vigente } from "../src/mango/escena";
import { nuevo } from "../src/mango/guardado";
import { jugar, pool } from "../src/mango/logica";
import { historiasDe } from "../src/mango/travesia";
import { PIEZAS } from "../src/mango/vestir";

const datos = datosPublicos();
const tramos = ["1950", "1960", "1970"].map((id) => {
  const t = contenidoDeTramo(id)!;
  const eventos = t.eventos.filter((e) => !e.rango || e.rango[0] <= 1975);
  return {
    eventos,
    paginas: t.paginas.filter((p) => eventos.some((e) => e.id === p.id)),
  };
});
const historias = tramos.flatMap((t) => t.eventos);
const zona = datos.manifiesto.zona;
const escena = datos.escenas.find((s) => s.id === "buenos-aires-1950")!;

describe("Buenos Aires 1950–1975", () => {
  test("81 fichas diferidas, con tres opciones, fuentes y páginas de libreta", () => {
    expect(tramos.map((t) => t.eventos.length)).toEqual([33, 29, 19]);
    expect(new Set(historias.map((e) => e.id)).size).toBe(81);
    for (const t of tramos) {
      expect(t.paginas.map((p) => p.id).sort()).toEqual(
        t.eventos.map((e) => e.id).sort(),
      );
      for (const p of t.paginas) {
        const e = contenido.eventos.find((e) => e.id === p.id)!;
        expect(e.opciones).toHaveLength(3);
        expect(p.fuentes.length).toBeGreaterThan(0);
        expect(p.destino).toBe(e.anio === null ? "Otras" : "1950-1975");
        expect(p.fecha).toBe(
          e.anio === null ? e.rango!.join("–") : String(e.anio),
        );
        expect(JSON.stringify(e.opciones)).not.toMatch(
          /(una|1) moneda\b|propuesta creativa/i,
        );
      }
    }
    expect(
      tramos.flatMap((t) => t.paginas).filter((p) => p.destino === "Otras"),
    ).toHaveLength(17);
  });

  test("cubre los 26 años sin extender los hitos de 1970 a la época siguiente", () => {
    const en = (a: number) => pool(historias, a, [1, 2000]).map((e) => e.id);
    expect(en(1949)).toEqual([]);
    expect(en(1976)).toEqual([]);
    for (let a = 1950; a <= 1975; a++) {
      const ids = en(a);
      expect(ids.length).toBeGreaterThanOrEqual(8);
      expect(ids.includes("TV-principios")).toBe(a >= 1951 && a <= 1959);
      expect(ids.includes("MAF-tira")).toBe(a >= 1964 && a <= 1973);
      expect(ids.includes("FIAT-600")).toBe(a >= 1960);
    }
  });

  test("24 sensibles y 11 deportivas sin azar no pagan ni entran en el viaje", () => {
    const sin = historias.filter((e) => e.sinAzar);
    expect(historias.filter((e) => e.sensible)).toHaveLength(24);
    expect(sin.filter((e) => !e.sensible)).toHaveLength(11);
    expect(historiasDe(historias, 7)).toHaveLength(46);
    for (const e of historias) {
      expect(e.azar).toBeUndefined();
      if (!e.sinAzar) {
        expect(e.sensible).toBe(false);
        expect(e.opciones.every((o) => !!o.sinSuerte)).toBe(true);
        continue;
      }
      if (!e.sensible) expect(e.id).toMatch(/^(FUT-|MUND-196[26]$)/);
      expect(e.opciones.every((o) => o.sinSuerte === null)).toBe(true);
      expect(JSON.stringify(e.opciones)).not.toMatch(/monedas?|premios?/i);
      const estado = { ...nuevo(), pendiente: { id: e.id, anio: e.decada } };
      const resultado = jugar(
        estado,
        e,
        datos.accesorios,
        () => {
          throw Error(e.id);
        },
        Date.UTC(2026, 11, 12),
      );
      expect(resultado).toMatchObject({
        suerte: null,
        accesorio: null,
        monedas: { evento: 0, bono: 0, racha: 0 },
      });
      expect(estado.sensibleDia !== -1).toBe(e.sensible);
      expect(estado.paginasJugadas).toContain(e.id);
    }
  });

  test("la escena y sus siete objetos respetan los límites inclusivos", () => {
    expect(zona).toEqual([1, 1983]);
    expect(tramoDe(datos, 1949)?.id).toBe("buenos-aires-1900");
    for (const a of [1950, 1975]) expect(tramoDe(datos, a)?.id).toBe(escena.id);
    expect(tramoDe(datos, 1976)?.id).toBe("buenos-aires-1976");
    const fechas: Record<string, number[]> = {
      "tranvia-electrico": [1950, 1963],
      "fiat-600": [1960, 1975],
      "auto-de-los-cincuenta": [1950, 1961],
      "auto-de-los-sesenta": [1962, 1975],
      "hotel-de-inmigrantes": [1950, 1953],
      "antenas-de-television": [1951, 1975],
      "instituto-di-tella": [1958, 1970],
    };
    expect(escena.objetos).toHaveLength(7);
    for (const o of escena.objetos) {
      const [desde, hasta] = fechas[o.id];
      for (let a = 1950; a <= 1975; a++)
        expect(vigente(o, a)).toBe(desde <= a && a <= hasta);
    }
    for (const item of [...escena.capas, ...escena.objetos])
      expect(existsSync("public/mango/escenas/" + item.png)).toBe(true);
  });

  test("22 piezas, sin duplicar el guardapolvo, con ambas vistas y un solo precio por rareza", () => {
    const piezas = datos.accesorios.filter(
      (a) => a.destino && a.destino[0] >= 1950 && a.destino[0] <= 1975,
    );
    expect(piezas).toHaveLength(22);
    const fecha = (id: string) =>
      datos.accesorios.find((a) => a.id === id)?.destino;
    expect(fecha("a137")).toEqual([1905, 1975]);
    expect(fecha("a160")).toBeUndefined();
    expect(fecha("a182")).toEqual([1962, 1973]);
    expect(fecha("a184")).toEqual([1966, 1975]);
    expect(fecha("a200")).toEqual([1950, 1965]);
    expect(fecha("a201")).toEqual([1958, 1961]);
    expect(fecha("a202")).toEqual([1962, 2000]);
    expect(fecha("a205")).toEqual([1950, 1986]);
    expect(fecha("a211")).toEqual([1970, 1977]);
    for (const a of piezas) {
      expect(
        datos.accesorios.filter((x) => x.nombre === a.nombre),
      ).toHaveLength(1);
      expect(a.evento).toBeNull();
      expect([a.rareza, a.precio, a.vias]).toEqual(
        a.rareza === "epoca"
          ? ["epoca", 450, ["canje", "viaje"]]
          : ["comun", 150, ["canje"]],
      );
      const pieza = PIEZAS[a.id];
      for (const f of [
        pieza.icono,
        ...pieza.vistas!.frente.archivos,
        ...pieza.vistas!.perfil.archivos,
      ])
        expect(existsSync("public/mango/accesorios/" + f)).toBe(true);
    }
  });
});
