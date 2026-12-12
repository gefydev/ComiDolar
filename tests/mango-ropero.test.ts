import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { PIEZAS } from "../src/mango/vestir";
import {
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";
import { ECONOMIA, cobrar, corregirFechas } from "../src/mango/economia";
import { interpretar, nuevo, type Estado } from "../src/mango/guardado";
import { jugar, type EventoPublico } from "../src/mango/logica";
import { MAXIMO_BYTES, huella, limpiar } from "../src/mango/respaldo/partida";
import {
  ESPACIOS,
  canjear,
  cambiarPrincipal,
  enDestino,
  esperaPrincipal,
  guardarConjunto,
  semanaDe,
  sumar,
  usar,
  usarConjunto,
  vidriera,
} from "../src/mango/ropero";

const datos = datosPublicos();
const todas = datos.accesorios;
/** Las de la página y las que bajan por tramos */
const historias = [
  ...datos.eventos,
  ...idsDeTramos().flatMap((d) => contenidoDeTramo(d)!.eventos),
];
const pieza = (id: string) => todas.find((a) => a.id === id)!;
const DIA = 86_400_000;
/** Lunes 4/1/2027, mediodía de Buenos Aires */
const LUNES = Date.UTC(2027, 0, 4, 15);

const con = (cambios: Partial<Estado> = {}): Estado => ({
  ...nuevo(),
  tutorial: true,
  ...cambios,
});

describe("catálogo", () => {
  test("100 piezas de la lista, 17 de 1800-1849 (la galera ya estaba), 18 de 1850-1899, 30 de 1900-1949, 22 de 1950-1975, 24 de 1984-2000, 18 de 2001-hoy, galera y casco", () => {
    expect(todas).toHaveLength(231);
    expect(new Set(todas.map((a) => a.id)).size).toBe(231);
    expect(todas.filter((a) => ESPACIOS.includes(a.espacio))).toHaveLength(231);
    // El canje de 1580-1799: 12 comunes, 24 de época y 4 especiales
    const canje = todas.filter((a) => a.precio && a.destino);
    const cuantas = (r: string, lista = canje) =>
      lista.filter((a) => a.rareza === r).length;
    const viejas = canje.filter((a) => a.destino![0] < 1800);
    expect([
      cuantas("comun", viejas),
      cuantas("epoca", viejas),
      cuantas("especial", viejas),
    ]).toEqual([12, 24, 4]);
    // 1800-1849: 7 comunes, la galera y 5 más de época, y el marco
    const nuevas = canje.filter((a) => a.destino![0] === 1800);
    expect([
      cuantas("comun", nuevas),
      cuantas("epoca", nuevas),
      cuantas("especial", nuevas),
    ]).toEqual([7, 6, 1]);
    for (const a of todas)
      if (a.precio)
        expect(a.precio).toBe(ECONOMIA.precios[a.rareza as "comun"]);
  });

  test("cada historia que da una pieza puede salir en su destino", () => {
    for (const a of todas.filter((x) => x.evento)) {
      const e = historias.find((x) => x.id === a.evento);
      expect([a.id, e?.sensible]).toEqual([a.id, false]);
      const [desde, hasta] = e!.rango ?? [e!.decada, e!.decada + 9];
      expect([a.id, desde <= a.destino![1] && hasta >= a.destino![0]]).toEqual([
        a.id,
        true,
      ]);
    }
  });

  test("tope del día en 180", () => {
    const e = con();
    expect(cobrar(e, 500, LUNES, "evento")).toBe(180);
    expect(e.hoy!.fuentes).toEqual({ evento: 180 });
    cobrar(e, 20, LUNES + DIA, "bono");
    expect(e.ayer).toMatchObject({ ganado: 180 });
    expect(e.hoy!.ganado).toBe(20);
  });
});

describe("ropa y canje", () => {
  test("una pieza por espacio; usar de nuevo la saca", () => {
    const e = con();
    sumar(e, pieza("chambergo"));
    sumar(e, pieza("galera"));
    expect(e.ropa).toEqual({ cabeza: "chambergo" });
    usar(e, pieza("galera"));
    sumar(e, pieza("a002"));
    expect(e.ropa).toEqual({ cabeza: "galera", cuello: "a002" });
    usar(e, pieza("galera"));
    expect(e.ropa).toEqual({ cuello: "a002" });
    expect(usar(e, pieza("casco"))).toBe(false);
  });

  test("canjear descuenta una vez y no devuelve lugar en el tope", () => {
    const e = con({ monedas: 500 });
    cobrar(e, 180, LUNES, "evento");
    expect(canjear(e, pieza("a005"))).toBe("ok");
    expect(e.monedas).toBe(230);
    expect(e.ropa.cabeza).toBe("a005");
    expect(canjear(e, pieza("a005"))).toBe("ya-es-tuya");
    expect(canjear(e, pieza("a006"))).toBe("faltan-monedas");
    expect(canjear(e, pieza("a001"))).toBe("no-se-canjea");
    expect(canjear(e, pieza("a089"))).toBe("no-se-canjea");
    expect(cobrar(e, 10, LUNES, "evento")).toBe(0);
    expect(e.monedas).toBe(230);
  });

  test("conjuntos guardados", () => {
    const e = con();
    expect(guardarConjunto(e, 0)).toBe(false);
    sumar(e, pieza("chambergo"));
    sumar(e, pieza("a002"));
    expect(guardarConjunto(e, 0)).toBe(true);
    usar(e, pieza("a002"));
    expect(usarConjunto(e, 0)).toBe(true);
    expect(e.ropa).toEqual({ cabeza: "chambergo", cuello: "a002" });
    expect(usarConjunto(e, 1)).toBe(false);
    expect(guardarConjunto(e, 3)).toBe(false);
  });

  test("vidriera: 4 de otra época, fijas de lunes a domingo", () => {
    const ids = (t: number) => vidriera(todas, t, 1750).map((a) => a.id);
    expect(ids(LUNES)).toHaveLength(4);
    expect(ids(LUNES + 6 * DIA)).toEqual(ids(LUNES));
    expect(semanaDe(LUNES + 7 * DIA)).toBe(semanaDe(LUNES) + 1);
    expect(semanaDe(LUNES - DIA)).toBe(semanaDe(LUNES) - 1);
    const vistas = new Set<string>();
    for (let s = 0; s < 30; s++)
      for (const a of vidriera(todas, LUNES + s * 7 * DIA, 1750)) {
        expect(a.precio).not.toBeNull();
        expect(enDestino(a, 1750)).toBe(false);
        vistas.add(a.id);
      }
    // Con el tiempo pasa casi todo lo que se puede mostrar
    expect(vistas.size).toBeGreaterThan(25);
  });
});

describe("cotización principal", () => {
  test("se puede cambiar una vez cada 7 días", () => {
    const e = con();
    expect(cambiarPrincipal(e, "oficial", LUNES)).toBe(true);
    expect(cambiarPrincipal(e, "blue", LUNES + 6 * DIA)).toBe(false);
    expect(esperaPrincipal(e, LUNES + 6 * DIA)).toBe(1);
    // Atrasar el reloj no la destraba
    expect(esperaPrincipal(e, LUNES - 30 * DIA)).toBe(7);
    expect(cambiarPrincipal(e, "blue", LUNES + 7 * DIA)).toBe(true);
    expect(e.principal!.casa).toBe("blue");
    // Reloj que estuvo adelantado: con la hora real vuelve a hoy
    corregirFechas(e, LUNES);
    expect(esperaPrincipal(e, LUNES + 7 * DIA)).toBe(0);
  });

  const jugarUna = (e: Estado, id: string, anio: number) => {
    e.pendiente = { id, anio };
    const evento = datos.eventos.find((x) => x.id === id) as EventoPublico;
    return jugar(e, evento, todas, () => 0.99, LUNES)!.accesorio;
  };

  test("las historias dan piezas solo con la principal, con o sin suerte", () => {
    const e = con({
      casa: "blue",
      principal: { casa: "oficial", dia: 0 },
      accesorios: ["chambergo"],
    });
    expect(jugarUna(e, "A-2", 1625)).toBeNull();
    e.casa = "oficial";
    expect(jugarUna(e, "A-2", 1625)).toBe("a012");
    expect(e.ropa.espalda).toBe("a012");
    // Ya la tiene: no se repite
    expect(jugarUna(e, "A-2", 1625)).toBeNull();
    // Una historia con dos piezas da la otra la vez siguiente
    expect(jugarUna(e, "A-5", 1630)).toBe("a003");
    expect(jugarUna(e, "A-5", 1630)).toBe("a014");
  });

  test("una historia que cruza destinos solo da la pieza del suyo", () => {
    const e = con({
      principal: { casa: "oficial", dia: 0 },
      accesorios: ["chambergo"],
    });
    // C8 (1720-1760) da el poncho de 1700-1749
    expect(jugarUna(e, "C8", 1755)).toBeNull();
    expect(jugarUna(e, "C8", 1725)).toBe("a037");
  });
});

describe("guardado y respaldo", () => {
  test("una partida con sombrero puesto lo conserva", () => {
    const e = interpretar(
      JSON.stringify({ v: 1, accesorios: ["chambergo"], puesto: "chambergo" }),
    );
    expect(e.ropa).toEqual({ cabeza: "chambergo" });
    expect(e.conjuntos).toEqual([null, null, null]);
    expect(e.principal).toBeNull();
  });

  test("se descarta lo que no es propio o no es un espacio", () => {
    const e = interpretar(
      JSON.stringify({
        v: 1,
        accesorios: ["a002"],
        ropa: { cuello: "a002", cabeza: "casco", otro: "a002" },
        conjuntos: [{ cuello: "a002" }, { cabeza: "casco" }, "x", {}],
        principal: { casa: "inventada", dia: 5 },
      }),
    );
    expect(e.ropa).toEqual({ cuello: "a002" });
    expect(e.conjuntos).toEqual([{ cuello: "a002" }, null, null]);
    expect(e.principal).toEqual({ casa: "oficial", dia: 5 });
  });

  test("ropa, conjuntos y principal viajan y cuentan como cambios", () => {
    const e = con({ accesorios: ["a002"] });
    const antes = huella(e);
    e.ropa = { cuello: "a002" };
    const puesta = huella(e);
    expect(puesta).not.toBe(antes);
    guardarConjunto(e, 1);
    e.principal = { casa: "blue", dia: 3 };
    expect(huella(e)).not.toBe(puesta);
    const copia = limpiar(e)!;
    expect(copia).toMatchObject({
      ropa: { cuello: "a002" },
      conjuntos: [null, { cuello: "a002" }, null],
      principal: { casa: "blue", dia: 3 },
    });
    expect(huella(copia)).toBe(huella(e));
  });

  test("no se puede alojar texto libre en la ropa ni en las fuentes", () => {
    const texto = "esto es publicidad y no un id";
    const copia = limpiar({
      ...con({ accesorios: [texto], ropa: { cabeza: texto } }),
      conjuntos: [{ cuello: texto }, null, null],
      hoy: {
        dia: 1,
        ganado: 0,
        jugados: 0,
        acumulados: 0,
        fuentes: {
          [texto]: 1,
        },
      },
    })!;
    expect(JSON.stringify(copia)).not.toContain("publicidad");
  });

  test("una partida llena entra en el tamaño máximo de la copia", () => {
    const e = con({
      accesorios: todas.map((a) => a.id),
      ropa: Object.fromEntries(todas.map((a) => [a.espacio, a.id])),
      historias: datos.eventos.map((x) => x.id),
      vistos: datos.eventos.map((x) => ({ id: x.id, t: LUNES })),
    });
    for (const i of [0, 1, 2]) guardarConjunto(e, i);
    const bytes = JSON.stringify({ partida: limpiar(e) }).length;
    expect(bytes).toBeLessThan(MAXIMO_BYTES);
  });
});

describe("arte de las piezas", () => {
  test("cada archivo declarado existe y su pieza está en el catálogo", () => {
    for (const [id, p] of Object.entries(PIEZAS)) {
      const a = todas.find((x) => x.id === id);
      expect([id, a?.espacio]).toEqual([
        id,
        (p as { espacio?: string }).espacio,
      ]);
      const archivos = [
        ...(p.vistas?.frente.archivos ?? []),
        ...(p.vistas?.perfil.archivos ?? []),
        p.icono!,
        ...(p.archivo ? [p.archivo] : []),
      ];
      for (const f of archivos)
        expect([f, existsSync(`public/mango/accesorios/${f}`)]).toEqual([
          f,
          true,
        ]);
    }
  });

  test("hay un ala por cada hoja de Mango", () => {
    for (const hoja of [
      "base-frente",
      "base-perfil",
      "idle",
      "caminata",
      "expresiones",
    ])
      expect(existsSync(`public/mango/accesorios/${hoja}-ala.png`)).toBe(true);
  });
});
