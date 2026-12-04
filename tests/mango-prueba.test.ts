import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  anioDeFicha,
  anioDeId,
  atajosHabilitados,
  fijarEvento,
  parametrosDePrueba,
  sostenerEvento,
} from "../src/mango/prueba";
import {
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";
import { pool } from "../src/mango/logica";
import { avanzar } from "../src/mango/logica";
import { nuevo } from "../src/mango/guardado";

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

describe("?evento= gana siempre", () => {
  const datos = datosPublicos();
  const eventos = datos.eventos;
  const T0 = Date.UTC(2027, 0, 5, 15);
  const CADA = 2000;
  const opciones = (azar: () => number) => ({
    eventos,
    zona: datos.manifiesto.zona,
    desde: 1650,
    hasta: 1650,
    cada: CADA,
    azar,
  });

  test("pisa a un evento pendiente de antes", () => {
    const e = { ...nuevo(), pendiente: { id: "C1", anio: 1650 } };
    expect(fijarEvento(e, "1650-A", 1650)).toBe(true);
    expect(e.pendiente).toEqual({ id: "1650-A", anio: 1650 });
    // Si ya es esa, no cambia nada
    expect(fijarEvento(e, "1650-A", 1650)).toBe(false);
  });

  test("el mismo id pendiente se guarda con el año de la nueva visita", () => {
    const e = {
      ...nuevo(),
      pendiente: { id: "AM-TAMBO", anio: 1480 },
      ultimo: T0,
    };
    expect(fijarEvento(e, "AM-TAMBO", 1490)).toBe(true);
    expect(e.pendiente).toEqual({ id: "AM-TAMBO", anio: 1490 });
    expect(sostenerEvento(e, "AM-TAMBO", 1480, T0 + CADA, CADA)).toBe(false);
    expect(e.ultimo).toBe(T0);
  });

  test("ningún turno nuevo la reemplaza hasta que se resuelve", () => {
    const e = { ...nuevo(), tutorial: true, ultimo: T0 };
    // Con el turno corto, sin sostenerla el sorteo la pisaría
    const sinSostener = structuredClone(e);
    fijarEvento(sinSostener, "1650-A", 1650);
    avanzar(
      sinSostener,
      T0 + CADA,
      opciones(() => 0.9),
    );
    expect(sinSostener.pendiente?.id).not.toBe("1650-A");

    fijarEvento(e, "1650-A", 1650);
    for (let i = 1; i <= 20; i++) {
      const ahora = T0 + i * CADA;
      if (!sostenerEvento(e, "1650-A", 1650, ahora, CADA))
        avanzar(
          e,
          ahora,
          opciones(() => 0.9),
        );
    }
    expect(e.pendiente).toEqual({ id: "1650-A", anio: 1650 });
    expect(e.acumulados).toBe(0);
    // Resuelta, los turnos siguen como siempre
    e.pendiente = null;
    const ahora = T0 + 21 * CADA;
    expect(sostenerEvento(e, "1650-A", 1650, ahora, CADA)).toBe(false);
    avanzar(
      e,
      ahora,
      opciones(() => 0.9),
    );
    expect(e.pendiente).not.toBeNull();
    expect(e.pendiente!.id).not.toBe("1650-A");
  });
});

describe("?evento= abre cualquier ficha", () => {
  const datos = datosPublicos();
  const zona = datos.manifiesto.zona;
  const fichas = [
    ...datos.eventos,
    ...idsDeTramos().flatMap((id) => contenidoDeTramo(id)!.eventos),
  ];

  test("todas las fichas (de la página y de los tramos) tienen un año en que salen", () => {
    expect(fichas.length).toBeGreaterThan(600);
    const sinAnio = fichas
      .filter((f) => {
        const anio = anioDeFicha(f, zona);
        return anio === null || !pool([f], anio, zona).includes(f);
      })
      .map((f) => f.id);
    expect(sinAnio).toEqual([]);
  });

  test("el año sale del id, del rango o de la década, y el id no pisa a un rango que no lo incluye", () => {
    const ficha = (id: string) => fichas.find((f) => f.id === id)!;
    expect(anioDeFicha(ficha("1813-01"), zona)).toBe(1813);
    expect(anioDeFicha(ficha("AM-FRED"), zona)).toBe(
      ficha("AM-FRED").rango![0],
    );
    // «1650-D» dice 1650 pero vale de 1661 a 1680
    expect(anioDeFicha(ficha("1650-D"), zona)).toBe(1661);
    // sin año en el id ni rango: la década
    expect(anioDeFicha(ficha("A-1"), zona)).toBe(1620);
  });

  test("las fichas con escena propia apuntan a un fondo que existe", () => {
    const fondos = new Set(datos.manifiesto.fondos.map((f) => f.id));
    const con = fichas.filter((f) => f.escena);
    expect(con.length).toBeGreaterThan(0);
    expect(con.filter((f) => !fondos.has(f.escena!)).map((f) => f.id)).toEqual(
      [],
    );
  });
});

describe("tutorial: el rango jugable sale de la zona", () => {
  test("el paso 6 dice la zona del manifiesto, sin marcas sin reemplazar", () => {
    const datos = datosPublicos();
    const [desde, hasta] = datos.manifiesto.zona;
    const texto = datos.tutorial[5].texto;
    expect(texto).toContain(`del año ${desde} al ${hasta}`);
    expect(JSON.stringify(datos.tutorial)).not.toMatch(/\{(desde|hasta)\}/);
    expect(texto).not.toContain("1580 a 1799");
  });
});
