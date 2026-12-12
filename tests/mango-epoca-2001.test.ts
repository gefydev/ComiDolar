import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import {
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";
import { encuadre, tramoDe, vigente, xDeAnio } from "../src/mango/escena";
import { nuevo } from "../src/mango/guardado";
import { avanzar, jugar, pool } from "../src/mango/logica";
import { empezar, hayMinijuegos } from "../src/mango/minijuegos";
import { historiasDe } from "../src/mango/travesia";
import { MAXIMO_BYTES, limpiar } from "../src/mango/respaldo/partida";
import { atender } from "../src/mango/respaldo/servidor";
import { almacenEnMemoria } from "../src/mango/respaldo/almacen";
import { PIEZAS } from "../src/mango/vestir";

const datos = datosPublicos();
const partes = ["2000", "2010", "2020"].map((id) => contenidoDeTramo(id)!);
const fichas = partes
  .flatMap((t) => t.eventos)
  .filter((e) => e.rango && e.rango[0] >= 2001);
const AHORA = Date.UTC(2026, 11, 12);
const SUAVES = [
  "APLAUSOS-2020",
  "ASPO-2020",
  "BARBIJO-2020",
  "COVIDCUID-2020-00",
  "REMOTO-2020-00",
  "TRUEQUE-2001-00",
];

describe("2001–hoy", () => {
  test("153 fichas con tres opciones, sin notas de redacción a la vista", () => {
    expect(fichas).toHaveLength(153);
    const paginas = partes
      .flatMap((t) => t.paginas)
      .filter((p) => fichas.some((e) => e.id === p.id));
    expect(paginas).toHaveLength(153);
    expect(paginas.filter((p) => p.destino === "2001-2026")).toHaveLength(124);
    for (let a = 2001; a <= 2026; a++)
      expect(pool(fichas, a, [1, 2026]).length).toBeGreaterThan(0);
    for (const e of fichas) {
      expect(e.opciones).toHaveLength(3);
      expect(e.rango![0]).toBeGreaterThanOrEqual(2001);
      expect(e.rango![1]).toBeLessThanOrEqual(2026);
      expect(JSON.stringify([e.titulo, e.intro, e.opciones])).not.toMatch(
        /\*|la ficha propone|Nota de tono|Accesorio:|propuesta creativa/i,
      );
    }
  });

  test("38 sensibles sin azar y seis de azar suave: ninguna de las dos paga ni viaja", () => {
    expect(fichas.filter((e) => e.sensible)).toHaveLength(38);
    expect(
      fichas
        .filter((e) => e.azar === "suave")
        .map((e) => e.id)
        .sort(),
    ).toEqual(SUAVES);
    const viajan = historiasDe(fichas, 9);
    expect(viajan).toHaveLength(109);
    for (const e of fichas.filter((e) => e.sensible || e.azar)) {
      expect(viajan).not.toContain(e);
      expect(e.sinAzar).toBe(e.sensible);
      for (const suerte of [0, 0.99]) {
        const estado = {
          ...nuevo(),
          monedas: 100,
          pendiente: { id: e.id, anio: e.rango![0] },
        };
        const jugada = jugar(estado, e, datos.accesorios, () => suerte, AHORA)!;
        expect(jugada.accesorio).toBeNull();
        expect(jugada.monedas).toEqual({ evento: 0, bono: 0, racha: 0 });
        expect(estado.monedas).toBe(100);
        expect(jugada.suerte).toBe(e.sinAzar ? null : suerte === 0);
      }
    }
  });

  test("lo que se junta al volver no paga por las de azar suave", () => {
    const suave = fichas.find((e) => e.id === "ASPO-2020")!;
    const comun = fichas.find((e) => e.id === "MATE-2001-00")!;
    const volver = (e: typeof suave) => {
      const estado = {
        ...nuevo(),
        tutorial: true,
        ultimo: AHORA - 2 * 900_000,
        pendiente: { id: e.id, anio: 2020 },
      };
      return avanzar(estado, AHORA, {
        eventos: [e],
        zona: [1, 2026],
        desde: 2020,
        hasta: 2020,
      })!.monedas;
    };
    expect(volver(comun)).toBeGreaterThan(0);
    expect(volver(suave)).toBe(0);
  });

  test("después de la pandemia o el trueque no hay minijuegos ese día", () => {
    const despues = (id: string) => {
      const e = fichas.find((x) => x.id === id)!;
      const estado = {
        ...nuevo(),
        tutorial: true,
        pendiente: { id, anio: e.rango![0] },
      };
      jugar(estado, e, datos.accesorios, () => 0.99, AHORA);
      return estado;
    };
    for (const id of SUAVES) {
      const estado = despues(id);
      expect(hayMinijuegos(estado, AHORA)).toBe(false);
      expect(empezar(estado, AHORA)).toBeNull();
      expect(hayMinijuegos(estado, AHORA + 86_400_000)).toBe(true);
    }
    expect(hayMinijuegos(despues("MATE-2001-00"), AHORA)).toBe(true);
  });

  test("31 objetos fechados con los años corregidos", () => {
    const escena = datos.escenas.find((e) => e.id === "buenos-aires-2001")!;
    expect(escena.objetos).toHaveLength(31);
    for (const o of [...escena.capas, ...escena.objetos])
      expect(existsSync("public/mango/escenas/" + o.png)).toBe(true);
    const en = (a: number) =>
      escena.objetos.filter((o) => vigente(o, a)).map((o) => o.id);
    for (const [id, desde] of [
      ["bicisenda", 2009],
      ["contenedor-de-residuos", 2006],
      ["gente-smartphone", 2012],
      ["metrobus", 2017],
    ] as const) {
      expect(en(desde - 1)).not.toContain(id);
      expect(en(desde)).toContain(id);
    }
    expect(en(2011)).toContain("gente-celular-de-tapita");
    expect(en(2012)).not.toContain("gente-celular-de-tapita");
    expect(existsSync("public/mango/viaje/mini-buenos-aires-2001.png")).toBe(
      true,
    );
  });

  test("las cuatro capas cambian de escena en 2001 y llegan hasta 2026", () => {
    for (const ancho of [156, 195, 320, 683, 932, 1440, 1600])
      for (const p of [0.2, 0.5, 1, 1.2])
        for (let a = 1984; a <= 2026; a++) {
          const vista = encuadre(xDeAnio(a), ancho, p);
          const tira = Math.floor((vista.izquierda + ancho / 2) / 960);
          const fondo = Math.floor(vista.mundoDe(tira) / 96);
          expect([a, ancho, p, tramoDe(datos, fondo)?.id]).toEqual([
            a,
            ancho,
            p,
            a <= 2000 ? "buenos-aires-1984" : "buenos-aires-2001",
          ]);
        }
  });

  test("18 piezas: diez de época, siete comunes y la especial, con sus dibujos", () => {
    const piezas = datos.accesorios.filter(
      (a) => a.destino && a.destino[0] >= 2001,
    );
    expect(piezas.map((a) => a.id)).toEqual(
      Array.from({ length: 18 }, (_, i) => `a${214 + i}`),
    );
    const de = (rareza: string) => piezas.filter((a) => a.rareza === rareza);
    expect(de("epoca")).toHaveLength(10);
    for (const a of de("epoca"))
      expect([a.precio, a.vias]).toEqual([450, ["canje", "viaje"]]);
    expect(de("comun")).toHaveLength(7);
    for (const a of de("comun"))
      expect([a.precio, a.vias]).toEqual([150, ["canje"]]);
    expect(de("especial").map((a) => [a.id, a.precio])).toEqual([
      ["a217", 1200],
    ]);
    for (const a of piezas) {
      const { icono, vistas } = PIEZAS[a.id];
      for (const archivo of [
        icono!,
        ...Object.values(vistas!).flatMap((v) => v.archivos),
      ])
        expect(existsSync("public/mango/accesorios/" + archivo)).toBe(true);
    }
  });

  test("la copia admite la colección completa con todas las historias jugadas", async () => {
    const todos = [
      ...datos.eventos,
      ...idsDeTramos().flatMap((id) => contenidoDeTramo(id)!.eventos),
    ];
    const ids = todos.map((e) => e.id).sort((a, b) => b.length - a.length);
    const partida = {
      ...nuevo(),
      tutorial: true,
      accesorios: datos.accesorios.map((a) => a.id),
      vistos: ids.map((id) => ({ id, t: AHORA })),
      historias: ids,
      paginasJugadas: todos.filter((e) => e.sinAzar).map((e) => e.id),
      paginasLeidas: ids,
      paginasSinCobrar: ids,
      logros: datos.logros.map((l) => l.id),
      hitos: ids,
      cines: todos.filter((e) => e.cine).map((e) => e.id),
    };
    const sitio = "https://comidolar.com.ar";
    const respuesta = await atender(
      "crear",
      new Request(`${sitio}/api/mango/crear`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: sitio,
          host: "comidolar.com.ar",
        },
        // Lo que sube el juego: la copia ya limpia
        body: JSON.stringify({ partida: limpiar(partida) }),
      }),
      { almacen: almacenEnMemoria(), sal: "x", secreto: "y", prefijo: "m" },
      AHORA,
    );
    const bytes = JSON.stringify({ partida: limpiar(partida) }).length;
    expect(bytes).toBeGreaterThan(16 * 1024);
    expect(bytes).toBeLessThan(MAXIMO_BYTES);
    expect(respuesta.status).toBe(201);
  });
});
