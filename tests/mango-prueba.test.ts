import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { anioDeId, parametrosDePrueba } from "../src/mango/prueba";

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
      const p = parametrosDePrueba(host, URL_DE_PRUEBA);
      expect([host, p.get("evento"), p.get("anio"), p.get("turno")]).toEqual([
        host,
        null,
        null,
        null,
      ]);
    }
  });

  test("en local y en las vistas previas funcionan", () => {
    for (const host of [
      "localhost",
      "127.0.0.1",
      "comidolar-abc-gefydev.vercel.app",
      "algo.trycloudflare.com",
    ]) {
      const p = parametrosDePrueba(host, URL_DE_PRUEBA);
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
    expect(juego).toContain("parametrosDePrueba(location.hostname");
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
