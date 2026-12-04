import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  anioDeId,
  atajosHabilitados,
  parametrosDePrueba,
} from "../src/mango/prueba";

const URL_DE_PRUEBA = "?anio=1813&turno=1&evento=1813-01";

describe("atajos de revisión (?anio, ?turno, ?evento)", () => {
  test("en producción están apagados, también con dominios parecidos", () => {
    for (const host of [
      "comidolar.com.ar",
      "www.comidolar.com.ar",
      "comidolar.com.ar.vercel.app.evil.com",
      "evilvercel.app",
      "localhost.evil.com",
      "",
    ]) {
      const p = parametrosDePrueba(host, URL_DE_PRUEBA, true);
      expect([host, p.get("evento"), p.get("anio"), p.get("turno")]).toEqual([
        host,
        null,
        null,
        null,
      ]);
    }
  });

  test("el build de Production los apaga en cualquier host", () => {
    const produccion = {
      VERCEL_ENV: "production",
      MANGO_HABILITADO: "lanzamiento",
    };
    expect(atajosHabilitados(produccion)).toBe(false);
    expect(atajosHabilitados({ VERCEL_ENV: "production" })).toBe(false);
    expect(atajosHabilitados({ MANGO_HABILITADO: "lanzamiento" })).toBe(false);
    const habilitado = atajosHabilitados(produccion);
    for (const host of [
      "comidolar.com.ar",
      "comidolar.vercel.app",
      "comidolar-git-main-gefydev.vercel.app",
      "comidolar-abc123-gefydev.vercel.app",
      "localhost",
      "127.0.0.1",
      "algo.trycloudflare.com",
    ]) {
      const p = parametrosDePrueba(host, URL_DE_PRUEBA, habilitado);
      expect([host, p.get("evento"), p.get("anio"), p.get("turno")]).toEqual([
        host,
        null,
        null,
        null,
      ]);
    }
    // Sin lo que decidió el build, tampoco (página vieja o sin el dato)
    expect(
      parametrosDePrueba("localhost", URL_DE_PRUEBA, undefined).get("evento"),
    ).toBeNull();
  });

  test("las vistas previas y el build local sí los llevan", () => {
    expect(
      atajosHabilitados({ VERCEL_ENV: "preview", MANGO_HABILITADO: "1" }),
    ).toBe(true);
    expect(atajosHabilitados({ MANGO_HABILITADO: "1" })).toBe(true);
  });

  test("en local y en las vistas previas funcionan", () => {
    for (const host of [
      "localhost",
      "127.0.0.1",
      "comidolar-abc-gefydev.vercel.app",
      "algo.trycloudflare.com",
    ]) {
      const p = parametrosDePrueba(host, URL_DE_PRUEBA, true);
      expect([host, p.get("evento"), p.get("anio"), p.get("turno")]).toEqual([
        host,
        "1813-01",
        "1813",
        "1",
      ]);
    }
  });

  test("el juego solo lee los atajos por esta puerta", () => {
    const juego = readFileSync("src/mango/juego.ts", "utf8");
    expect(juego).toContain("datos.atajos");
    expect(juego).toContain("parametrosDePrueba(");
    const pagina = readFileSync("src/mango/paginas/juego.astro", "utf8");
    expect(pagina).toContain("atajosHabilitados(process.env)");
    expect(pagina).toContain("{ ...datos, atajos }");
    expect(juego).not.toMatch(/new URLSearchParams\(location\.search\)/);
    expect(juego.match(/location\.search/g)).toHaveLength(1);
  });

  test("el año de una historia sale de su id", () => {
    expect([anioDeId("1813-01"), anioDeId("1650-C"), anioDeId("C1")]).toEqual([
      1813,
      1650,
      null,
    ]);
  });
});
