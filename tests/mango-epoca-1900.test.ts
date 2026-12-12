import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import {
  contenido,
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";
import { tramoDe, vigente } from "../src/mango/escena";
import { pool } from "../src/mango/logica";
import type { Evento } from "../src/mango/tipos";
import { validar } from "../src/mango/validar";

const datos = datosPublicos();
const ids1900 = idsDeTramos().filter(
  (id) => Number(id) >= 1900 && Number(id) < 1950,
);
const tramo = (d: string) => contenidoDeTramo(d)!;
const todos = ids1900.flatMap((d) => tramo(d).eventos);
const zona = datos.manifiesto.zona;

describe("1900-1949: las fichas por tramos", () => {
  test("cinco tramos, 65 fichas, con sus páginas", () => {
    expect(ids1900).toEqual(["1900", "1910", "1920", "1930", "1940"]);
    expect(todos).toHaveLength(65);
    expect(new Set(todos.map((e) => e.id)).size).toBe(65);
    for (const d of ids1900) {
      const t = tramo(d);
      expect(t.paginas.map((p) => p.id).sort()).toEqual(
        t.eventos.map((e) => e.id).sort(),
      );
      expect(t.eventos.every((e) => e.decada === Number(d))).toBe(true);
    }
  });

  test("cada año de 1900 a 1949 tiene al menos 8 historias; sus fichas no pasan de 1949", () => {
    const lejos = [...datos.eventos, ...todos];
    const salen = (anio: number) => pool(lejos, anio, zona).map((e) => e.id);
    for (let a = 1900; a <= 1949; a++)
      expect([a, salen(a).length >= 8]).toEqual([a, true]);
    expect(salen(1950)).toEqual([]);
    expect(salen(1905)).toContain("REV-1905");
    // Los hitos de año exacto salen en toda su década
    expect(salen(1910)).not.toContain("REV-1905");
    expect(salen(1943)).toContain("GOLPE-1943");
    expect(salen(1948)).not.toContain("CINE-mudo");
  });

  test("la batalla lleva azar de Mango; lo sensible y el fútbol van sin azar", () => {
    const conAzar = todos.filter((e) => e.azar === "mango");
    expect(conAzar.map((e) => e.id)).toEqual(["REV-1905"]);
    const rev = conAzar[0];
    expect([rev.sensible, rev.sinAzar]).toEqual([true, false]);
    for (const o of rev.opciones) {
      expect(typeof o.sinSuerte).toBe("string");
      expect(`${o.desenlace} ${o.sinSuerte}`).not.toMatch(/moneda|premio/i);
    }
    // Lo sensible, sin azar (salvo la batalla)
    for (const e of todos.filter((x) => x.sensible && x.azar !== "mango"))
      expect([e.id, e.sinAzar]).toEqual([e.id, true]);
    // Las fichas de fútbol y otras sin azar no tienen por qué ser sensibles
    const futbol = todos.filter((e) => e.id.startsWith("FUT-"));
    expect(futbol.length).toBeGreaterThanOrEqual(10);
    for (const e of todos.filter((x) => x.sinAzar)) {
      expect(e.opciones.every((o) => o.sinSuerte === null)).toBe(true);
    }
    for (const e of futbol)
      expect([e.id, e.sensible, e.sinAzar]).toEqual([e.id, false, true]);
    // El resto tiene azar normal, con las dos ramas
    for (const e of todos.filter((x) => !x.sinAzar && x.azar !== "mango"))
      expect(e.opciones.every((o) => typeof o.sinSuerte === "string")).toBe(
        true,
      );
  });

  test("el validador acepta sin azar sin sensible, y sigue rechazando un sensible con azar", () => {
    const errores = (x: Evento) =>
      validar({
        ...contenido,
        eventos: contenido.eventos.map((y) => (y.id === x.id ? x : y)),
      }).join("\n");
    const copia = (id: string) =>
      JSON.parse(
        JSON.stringify(contenido.eventos.find((x) => x.id === id)),
      ) as Evento;
    const fut = copia("FUT-1903-RACING");
    expect(errores(fut)).toBe("");
    const conv = copia("CONV-vida-1900");
    conv.sinAzar = false;
    conv.opciones.forEach((o) => (o.sinSuerte = "No pasa nada."));
    expect(errores(conv)).toContain("sensible no puede tener azar");
  });
});

describe("escena de Buenos Aires 1900-1949 y sus uniones", () => {
  const escena = datos.escenas.find((s) => s.id === "buenos-aires-1900")!;

  test("la escena de 1900 llega a 1949, entre las de 1850 y 1950", () => {
    expect(zona).toEqual([1, 1975]);
    expect(tramoDe(datos, 1899)!.id).toBe("buenos-aires-1850");
    expect(tramoDe(datos, 1900)!.id).toBe("buenos-aires-1900");
    expect(tramoDe(datos, 1949)!.id).toBe("buenos-aires-1900");
    expect(tramoDe(datos, 1950)!.id).toBe("buenos-aires-1950");
    expect(
      datos.manifiesto.escenas.find((s) => s.id === escena.id),
    ).toMatchObject({
      desde: 1900,
      hasta: 1949,
    });
    expect(datos.manifiesto.escenas).toHaveLength(19);
  });

  test("el tutorial y el logro «Todos los tramos» toman el rango nuevo", () => {
    expect(JSON.stringify(datos.tutorial)).toContain("1975");
    const logro = datos.logros.find((l) => l.tipo === "tramos")!;
    expect(logro.meta).toBe(datos.manifiesto.escenas.length);
    expect(logro.condicion).toContain("del año 1 al 1975");
  });

  test("los objetos aparecen y se van según el año (hasta, del diseño, es exclusivo)", () => {
    const en = (id: string, anio: number) =>
      vigente(
        escena.objetos.find((o) => o.id === id)!,
        anio,
      );
    expect([en("subte-boca", 1912), en("subte-boca", 1913)]).toEqual([
      false,
      true,
    ]);
    expect([en("auto-de-epoca", 1909), en("auto-de-epoca", 1910)]).toEqual([
      false,
      true,
    ]);
    expect([en("auto-de-epoca", 1934), en("auto-de-epoca", 1935)]).toEqual([
      true,
      false,
    ]);
    expect([en("obelisco", 1935), en("obelisco", 1936)]).toEqual([false, true]);
    expect([en("puerto-madero", 1925), en("puerto-madero", 1926)]).toEqual([
      true,
      false,
    ]);
    expect([en("conventillo", 1929), en("conventillo", 1930)]).toEqual([
      true,
      false,
    ]);
  });

  test("todas las capas y objetos de la escena existen en public/", () => {
    for (const c of escena.capas)
      expect([c.png, existsSync(`public/mango/escenas/${c.png}`)]).toEqual([
        c.png,
        true,
      ]);
    for (const o of escena.objetos) {
      expect([o.png, existsSync(`public/mango/escenas/${o.png}`)]).toEqual([
        o.png,
        true,
      ]);
      expect(["campo", "lejos"]).toContain(o.capa);
    }
  });
});

describe("piezas de 1900-1949", () => {
  const nuevas = contenido.accesorios.filter(
    (a) => a.destino && a.destino[0] >= 1900 && a.destino[0] < 1950,
  );

  test("30 piezas por canje, con su fecha y sus dibujos", () => {
    expect(nuevas).toHaveLength(30);
    for (const a of nuevas) {
      // Las de época también se consiguen viajando
      expect(a.vias.filter((v) => v !== "viaje")).toEqual(["canje"]);
      expect(a.evento).toBeNull();
      expect(a.precio).toBe(a.rareza === "epoca" ? 450 : 150);
      expect(a.destino![0]).toBeLessThanOrEqual(a.destino![1]);
      expect(existsSync(`public/mango/accesorios/${a.id}-icono.png`)).toBe(
        true,
      );
      expect(
        existsSync(`public/mango/accesorios/${a.id}-frente.png`) ||
          existsSync(`public/mango/accesorios/${a.id}-frente-1.png`),
      ).toBe(true);
    }
    const fecha = (id: string) => nuevas.find((a) => a.id === id)!.destino;
    expect(fecha("a141")).toEqual([1920, 1929]); // vestido charlestón
    expect(fecha("a190")).toEqual([1908, 1949]); // celeste y blanca
    expect(fecha("a192")).toEqual([1905, 2000]); // camiseta de club
    expect(fecha("a206")).toEqual([1910, 1931]); // tricolor a bastones
    expect(fecha("a207")).toEqual([1905, 1909]); // banda roja, primera vez
    expect(fecha("a208")).toEqual([1932, 2000]); // banda roja, de regreso
    expect(fecha("a199")).toEqual([1931, 1969]); // pelota de costura invisible
  });

  test("los nombres de las piezas nuevas no repiten los de otras épocas", () => {
    const ids = new Set(nuevas.map((a) => a.id));
    const viejos = new Set(
      contenido.accesorios.filter((a) => !ids.has(a.id)).map((a) => a.nombre),
    );
    for (const a of nuevas)
      expect([a.nombre, viejos.has(a.nombre)]).toEqual([a.nombre, false]);
  });
});
