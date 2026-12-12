import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { datosPublicos } from "../src/mango/datos";
import { bitDeFrase, cuantasFrases } from "../src/mango/frases";
import { interpretar, nuevo, type Estado } from "../src/mango/guardado";
import { jugar, type EventoPublico } from "../src/mango/logica";
import {
  anotar,
  esCapicua,
  hitoDeEscena,
  tramosJugados,
  progreso,
  revisarLogros,
  sinCobrar,
} from "../src/mango/logros";
import { MAXIMO_BYTES, huella, limpiar } from "../src/mango/respaldo/partida";
import { canjear, sumar } from "../src/mango/ropero";
import { MOMENTOS } from "../src/mango/tipos";

const datos = datosPublicos();
const logros = datos.logros;
const todas = datos.accesorios;
const pieza = (id: string) => todas.find((a) => a.id === id)!;
const contexto = {
  accesorios: todas,
  frases: Object.fromEntries(
    Object.entries(datos.frases).map(([v, f]) => [v, cuantasFrases(f)]),
  ),
};
const DIA = 86_400_000;
/** 15/1/2027, mediodía de Buenos Aires */
const T = Date.UTC(2027, 0, 15, 15);

const con = (cambios: Partial<Estado> = {}): Estado => ({
  ...nuevo(),
  tutorial: true,
  ...cambios,
});
const ganados = (e: Estado, ahora = T) =>
  revisarLogros(e, logros, ahora, contexto).map((l) => l.id);

describe("catálogo de logros", () => {
  test("59, 12 secretos, 1510 monedas y todas las insignias", () => {
    expect(logros).toHaveLength(59);
    expect(new Set(logros.map((l) => l.id)).size).toBe(59);
    expect(logros.filter((l) => l.secreto)).toHaveLength(12);
    expect(logros.reduce((s, l) => s + l.monedas, 0)).toBe(1510);
    for (const l of logros)
      for (const f of [l.id, `${l.id}-bloqueada`])
        expect(existsSync(`public/mango/premios/insignias/${f}.png`)).toBe(
          true,
        );
  });

  test("las historias de cada lista se publican y no son sensibles", () => {
    for (const l of logros) {
      for (const id of l.eventos ?? []) {
        const e = datos.eventos.find((x) => x.id === id);
        expect([l.id, id, e?.sensible]).toEqual([l.id, id, false]);
      }
      if (l.tipo === "lista")
        expect(l.eventos!.length).toBeGreaterThanOrEqual(l.meta);
    }
  });

  test("partida nueva: ninguno; los que dependen de algo futuro, nunca", () => {
    expect(ganados(con())).toEqual([]);
    const lleno = con({
      accesorios: todas.map((a) => a.id),
      jugados: 999,
      dias: 999,
      canjes: 99,
      monedas: 0,
    });
    const nuevos = ganados(lleno);
    for (const l of logros.filter((x) => x.tipo === "pronto"))
      expect(nuevos).not.toContain(l.id);
  });
});

describe("condiciones", () => {
  test("piezas, ropa, canje y destinos puestos", () => {
    const e = con({ monedas: 2000 });
    canjear(e, pieza("a005"));
    expect(ganados(e)).toEqual(["primer-canje"]);
    for (const id of ["a025", "a042", "a063"]) sumar(e, pieza(id));
    expect(ganados(e).sort()).toEqual(["bien-vestido", "gran-vestuario"]);
  });

  test("Gran vestuario cuenta destinos del menú, no años de inicio", () => {
    // Cuatro piezas de 1900–1949 con cuatro años de inicio distintos: un solo destino
    const e = con();
    for (const id of ["a137", "a139", "a140", "a196"]) sumar(e, pieza(id));
    expect(
      new Set(["a137", "a139", "a140", "a196"].map((i) => pieza(i).destino![0]))
        .size,
    ).toBe(4);
    expect(ganados(e)).not.toContain("gran-vestuario");
    // Cuatro destinos distintos del menú (dos nuevos), cada uno en su espacio
    const f = con();
    const usados = new Set<string>();
    for (const [desde, hasta] of [
      [1650, 1699],
      [1700, 1749],
      [1800, 1849],
      [1900, 1949],
    ]) {
      const p = todas.find(
        (a) =>
          a.rareza === "epoca" &&
          a.destino &&
          a.destino[0] >= desde &&
          a.destino[0] <= hasta &&
          !usados.has(a.espacio),
      )!;
      usados.add(p.espacio);
      sumar(f, p);
    }
    expect(ganados(f)).toContain("gran-vestuario");
  });

  test("destino completo: las 10 de época de un destino", () => {
    const epoca = todas.filter(
      (a) => a.rareza === "epoca" && a.destino?.[0] === 1750,
    );
    expect(epoca).toHaveLength(10);
    const e = con({ accesorios: epoca.slice(1).map((a) => a.id) });
    expect(ganados(e)).not.toContain("destino-completo");
    e.accesorios.push(epoca[0].id);
    expect(ganados(e)).toContain("destino-completo");
  });

  test("fechas de Buenos Aires, número redondo y principal fiel", () => {
    // 25/5 a las 23 de Buenos Aires ya es 26 en UTC
    expect(ganados(con(), Date.UTC(2027, 4, 26, 2))).toEqual(["dos-de-mayo"]);
    expect(ganados(con(), Date.UTC(2027, 6, 9, 15))).toEqual(["julio-patrio"]);
    expect(ganados(con({ monedas: 1000 }))).toEqual(["numero-redondo"]);
    const dia = Math.floor((T - 3 * 3_600_000) / DIA);
    const principal = (d: number) =>
      con({ principal: { casa: "oficial", dia: d } });
    const fiel = (d: number, real: number | null) =>
      revisarLogros(principal(d), logros, T + 30 * DIA, {
        ...contexto,
        real,
      }).map((l) => l.id);
    expect(fiel(dia - 6, T)).toEqual([]);
    expect(fiel(dia - 7, T)).toEqual(["fiel-a-una-cotizacion"]);
    // Reloj del equipo adelantado y sin hora del servidor: nada
    expect(fiel(dia - 6, null)).toEqual([]);
    // Partidas migradas (dia 0) no lo regalan
    expect(fiel(0, T)).toEqual([]);
  });

  test("antes del tutorial no se da nada", () => {
    const e = con({ tutorial: false, hitos: ["capicua"], jugados: 3 });
    expect(ganados(e)).toEqual([]);
    expect(e.monedas).toBe(0);
  });

  test("avisa pendiente solo en los que no se cobraron", () => {
    const tres = logros.filter((l) =>
      ["tres-seguidos", "semana-entera", "dos-siglos"].includes(l.id),
    );
    expect([...sinCobrar(tres, 0)]).toEqual([]);
    expect([...sinCobrar(tres, 10)]).toEqual([tres[2].id]);
    expect(sinCobrar(tres, 150).size).toBe(3);
  });

  test("volver entrega la valija, una sola vez", () => {
    const e = con();
    anotar(e, "volviste");
    expect(ganados(e)).toEqual(["volviste"]);
    expect(e.accesorios).toContain("a100");
    expect(ganados(e)).toEqual([]);
  });

  test("jugar cuenta voces, tramos, días, mala suerte y fundaciones", () => {
    const e = con({ personalidad: "turro" });
    const once = Date.UTC(2027, 5, 11, 15);
    for (let i = 0; i < 5; i++) {
      e.pendiente = { id: "1580", anio: 1585 };
      const evento = datos.eventos.find((x) => x.id === "1580");
      jugar(e, evento as EventoPublico, todas, () => 0.99, once);
    }
    expect(e).toMatchObject({
      voces: { turro: 5 },
      tramos: [0],
      dias: 1,
      sinSuerte: 5,
    });
    expect(ganados(e, once)).toEqual(
      expect.arrayContaining([
        "madrugador-del-cabildo",
        "sin-suerte-pero-con-estilo",
      ]),
    );
  });

  test("todas las frases de una personalidad", () => {
    const f = datos.frases.turro;
    const bits = MOMENTOS.flatMap((m) =>
      f[m].map((frase) => bitDeFrase(f, m, frase)!),
    );
    expect(new Set(bits).size).toBe(cuantasFrases(f));
    // Entran en un número de 32 bits
    for (const voz of Object.values(datos.frases))
      expect(cuantasFrases(voz)).toBeLessThanOrEqual(31);
    const e = con({
      leidas: { turro: bits.slice(1).reduce((n, b) => n | (1 << b), 0) },
    });
    const logro = logros.find((l) => l.id === "se-te-pego")!;
    expect(progreso(logro, e, contexto)).toBe(0);
    e.leidas.turro |= 1 << bits[0];
    expect(progreso(logro, e, contexto)).toBe(1);
  });
});

describe("piezas por logro", () => {
  const porLogro = todas.filter((a) => a.vias.includes("logro"));

  test("las 10, una por logro que ya se puede conseguir", () => {
    expect(porLogro).toHaveLength(10);
    for (const a of porLogro) {
      const de = logros.filter((l) => l.pieza === a.id);
      expect([a.id, de.length, de[0]?.tipo === "pronto"]).toEqual([
        a.id,
        1,
        false,
      ]);
    }
    // Ningún logro da dos, y ninguna se canjea
    const con = logros.filter((l) => l.pieza).map((l) => l.pieza);
    expect(new Set(con).size).toBe(con.length);
    expect(porLogro.filter((a) => a.precio !== null)).toEqual([]);
  });

  test("se entrega sin tocar monedas, también a quien ya tenía el logro", () => {
    const e = con({ logros: ["diez-historias"], monedas: 3000 });
    expect(ganados(e)).toEqual([]);
    expect(e.accesorios).toEqual(["a075"]);
    expect(e.ropa).toEqual({});
    expect(e.monedas).toBe(3000);
    // No se repite
    ganados(e);
    expect(e.ropa).toEqual({});
    expect(e.accesorios).toEqual(["a075"]);
  });
});

describe("guardado y respaldo", () => {
  test("partidas anteriores: contadores en cero y días desde la racha", () => {
    const e = interpretar(
      JSON.stringify({ v: 1, racha: { dia: 1, dias: 2, paso: 2, mejor: 5 } }),
    );
    expect(e).toMatchObject({ dias: 5, hitos: [], voces: {}, canjes: 0 });
  });

  test("viaja todo, con ids largos, sin texto libre y con lugar de sobra", () => {
    const e = con({
      accesorios: todas.map((a) => a.id),
      logros: logros.map((l) => l.id),
      hitos: logros.filter((l) => l.tipo === "hito").map((l) => l.id),
      // 300 historias: hoy hay bastante menos
      historias: Array.from({ length: 300 }, (_, i) => `HIST-${i}`),
      vistos: datos.eventos.map((x) => ({ id: x.id, t: T })),
      voces: Object.fromEntries(Object.keys(datos.frases).map((v) => [v, 999])),
      leidas: Object.fromEntries(
        Object.keys(datos.frases).map((v) => [v, 2 ** 31 - 1]),
      ),
      tramos: [0, 1, 2, 3],
    });
    const copia = limpiar(e)!;
    expect(copia.accesorios).toEqual(e.accesorios);
    expect(copia.logros).toEqual(e.logros);
    expect(copia.hitos).toEqual(e.hitos);
    expect(huella(copia)).toBe(huella(e));
    expect(JSON.stringify({ partida: copia }).length).toBeLessThan(
      MAXIMO_BYTES,
    );
    const mala = limpiar({
      ...e,
      hitos: ["texto libre largo"],
      voces: { "esto es publicidad": 1 },
    })!;
    expect(JSON.stringify(mala)).not.toMatch(/libre|publicidad/);
  });
});

describe("capicúa", () => {
  test("solo de cuatro cifras: no sale en 1, 11, 101 ni 999; sí en 1001 y 1661", () => {
    for (const anio of [1, 11, 101, 999, 9, 1000, 1662])
      expect([anio, esCapicua(anio)]).toEqual([anio, false]);
    for (const anio of [1001, 1661, 1991, 2002])
      expect([anio, esCapicua(anio)]).toEqual([anio, true]);
  });
});

describe("logro de jugar en todos los tramos", () => {
  const { zona } = datos.manifiesto;
  const escenas = datos.manifiesto.escenas.filter(
    (s) => s.id !== "buenos-aires-1976",
  );
  const logro = logros.find((l) => l.id === "cuatro-tramos")!;
  const ctx = { ...contexto, escenas };
  const evento = datos.eventos.find((x) => x.id === "1580") as EventoPublico;
  const jugarEn = (e: Estado, anio: number, ev = evento) => {
    e.pendiente = { id: ev.id, anio };
    return jugar(e, ev, todas, () => 0.99, T, undefined, escenas);
  };

  test("la meta y el texto salen de la zona y de los tramos del manifiesto", () => {
    expect(escenas.length).toBeGreaterThan(4);
    expect(logro.tipo).toBe("tramos");
    expect(logro.meta).toBe(escenas.length);
    expect(logro.condicion).toBe(
      `Jugá en ${escenas.length} tramos, del año ${zona[0]} al ${zona[1]}. El período 1976–1983 queda fuera de este logro.`,
    );
    expect(logro.descripcion).toContain(`${escenas.length} tramos`);
    expect(JSON.stringify(logros)).not.toMatch(/\{(tramos|desde|hasta)\}/);
  });

  test("hay que jugar en todos los tramos de la zona, uno por uno", () => {
    const e = con();
    escenas.forEach((s, i) => {
      jugarEn(e, s.hasta);
      expect(e.hitos).toContain(hitoDeEscena(s.id));
      expect(tramosJugados(e, escenas)).toBe(i + 1);
      expect(progreso(logro, e, ctx)).toBe(i + 1);
      const nuevos = revisarLogros(e, logros, T, ctx).map((l) => l.id);
      expect(nuevos.includes("cuatro-tramos")).toBe(i === escenas.length - 1);
    });
    expect(e.logros).toContain("cuatro-tramos");
    // la pieza del logro llega con él
    expect(e.accesorios).toContain(logro.pieza!);
  });

  test("jugar dos veces en el mismo tramo no suma, y los sin azar no cuentan", () => {
    const e = con();
    jugarEn(e, escenas[0].desde);
    jugarEn(e, escenas[0].hasta);
    expect(tramosJugados(e, escenas)).toBe(1);
    const sensible = datos.eventos.find((x) => x.sinAzar);
    if (sensible) {
      jugarEn(e, escenas[3].desde, sensible);
      expect(tramosJugados(e, escenas)).toBe(1);
    }
  });

  test("quien ya lo había ganado lo conserva, también con más tramos", () => {
    const e = con({ logros: ["cuatro-tramos"], tramos: [0, 1, 2, 3] });
    expect(ganados(e)).not.toContain("cuatro-tramos");
    expect(revisarLogros(e, logros, T, ctx).map((l) => l.id)).toEqual([]);
    expect(e.logros).toContain("cuatro-tramos");
    // la pieza le llega aunque todavía le falten tramos
    expect(e.accesorios).toContain(logro.pieza!);
    expect(progreso(logro, e, ctx)).toBeLessThan(logro.meta);
  });

  test("los cuatro tramos viejos de 1580 a 1799 siguen contando, en su lugar", () => {
    const e = con({ tramos: [0, 1, 2, 3] });
    const de = (s: { desde: number; hasta: number }) =>
      s.desde <= 1799 && s.hasta >= 1580;
    // 1580–1799 son dos escenas: el campo y la estancia
    expect(escenas.filter(de)).toHaveLength(2);
    expect(tramosJugados(e, escenas)).toBe(2);
    expect(tramosJugados(con({ tramos: [0] }), escenas)).toBe(1);
  });

  test("al sumarse un tramo nuevo, la meta y el texto crecen solos", () => {
    const mas = [
      ...escenas,
      { id: "nueva-1900", lugar: "Nueva", desde: 1850, hasta: 1899 },
    ];
    const e = con();
    for (const s of escenas) jugarEn(e, s.desde);
    expect(tramosJugados(e, escenas)).toBe(escenas.length);
    expect(tramosJugados(e, mas)).toBe(escenas.length);
    expect(
      progreso({ ...logro, meta: mas.length }, e, { ...ctx, escenas: mas }),
    ).toBe(escenas.length);
  });

  test("la copia de respaldo conserva los hitos de todos los tramos", () => {
    const e = con({
      hitos: [
        ...logros.filter((l) => l.tipo === "hito").map((l) => l.id),
        ...escenas.map((s) => hitoDeEscena(s.id)),
      ],
    });
    const copia = limpiar(e)!;
    expect(copia.hitos).toEqual(e.hitos);
  });
});
