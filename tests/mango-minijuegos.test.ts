import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { datosPublicos } from "../src/mango/datos";
import { diaDe } from "../src/mango/economia";
import { interpretar, nuevo, type Estado } from "../src/mango/guardado";
import { jugar, type EventoPublico } from "../src/mango/logica";
import { revisarLogros } from "../src/mango/logros";
import {
  BONO_DEL_DIA,
  JUEGOS,
  MAXIMO_LLUVIA,
  PARTIDAS_POR_DIA,
  PIEZAS,
  SUBTOPE,
  empezar,
  hayMinijuegos,
  juegoDelDia,
  medallaDe,
  posible,
  quedan,
  terminar,
  type Final,
  type Juego,
} from "../src/mango/minijuegos";
import { asegurar, registrar } from "../src/mango/misiones";
import { huella, limpiar } from "../src/mango/respaldo/partida";
import { W } from "../src/mango/minijuegos/comun";
import { tocaMango } from "../src/mango/minijuegos/lluvia-contacto";
import {
  MARGEN_MANGO,
  nucleoLluvia,
} from "../src/mango/minijuegos/lluvia-nucleo";
import { PERFILES, medir } from "../src/mango/minijuegos/simulacion";

const datos = datosPublicos();
const todas = datos.accesorios;
const DIA = 86_400_000;
/** Lunes 4/1/2027, mediodía de Buenos Aires */
const LUNES = Date.UTC(2027, 0, 4, 15);
const con = (cambios: Partial<Estado> = {}): Estado => ({
  ...nuevo(),
  tutorial: true,
  ...cambios,
});
const oro = (juego: Juego): Final =>
  juego === "lluvia"
    ? { puntaje: 60, segundos: 45 }
    : juego === "nido"
      ? { puntaje: 40, segundos: 60 }
      : juego === "vuelto"
        ? { puntaje: 26, segundos: 60 }
        : juego === "vuelo"
          ? { puntaje: 30, segundos: 40 }
          : { puntaje: 7, completo: true, segundos: 40 };
const jugada = (e: Estado, juego: Juego, f: Final, ahora = LUNES) => {
  const g = empezar(e, ahora)!;
  return terminar(e, juego, f, g.paga, ahora, todas);
};

describe("campo de Lluvia", () => {
  test("los bordes mantienen a Mango adentro sin cambiar la orientación al llegar", () => {
    const { s, paso } = nucleoLluvia(false, 1);
    s.nc = s.nr = 60_000;
    s.meta = -100;
    for (let i = 0; i < 40; i++) paso(16);
    expect([s.x, s.dir, s.mov]).toEqual([MARGEN_MANGO, -1, false]);
    s.teclas.add("ArrowRight");
    for (let i = 0; i < 80; i++) paso(16);
    expect([s.x, s.dir, s.mov]).toEqual([W - MARGEN_MANGO, 1, false]);
    s.teclas.add("ArrowLeft");
    paso(16);
    expect(s.x).toBe(W - MARGEN_MANGO);
    s.teclas.clear();
    s.meta = s.x - 0.5;
    paso(16);
    expect(s.x).toBe(W - MARGEN_MANGO - 0.5);
  });

  test("monedas y cascotes tocan plumas visibles y dejan pasar las esquinas transparentes", () => {
    const { s, paso } = nucleoLluvia(false, 1);
    s.nc = s.nr = 60_000;
    expect(tocaMango(s, "moneda", 78, 133)).toBe(true);
    expect(tocaMango(s, "moneda", 78, 133, true)).toBe(false);
    expect(tocaMango(s, "moneda", 112, 169)).toBe(true);
    expect(tocaMango(s, "moneda", 112, 136)).toBe(false);
    expect(tocaMango(s, "cascote", 112, 169)).toBe(true);
    expect(tocaMango(s, "cascote", 112, 136)).toBe(false);
    expect(tocaMango({ ...s, dir: -1 }, "moneda", 112, 169)).toBe(false);
    expect(tocaMango({ ...s, dir: -1 }, "moneda", 48, 169)).toBe(true);
    s.monedas = [
      { x: 112, y: 169 },
      { x: 112, y: 136 },
    ];
    s.rocas = [
      { x: 112, y: 136 },
      { x: 112, y: 169 },
    ];
    paso(1);
    expect(s.pts).toBe(1);
    expect(s.monedas).toHaveLength(1);
    expect(s.rocas).toHaveLength(1);
    expect(s.aturdido).toBeGreaterThan(0);
  });

  test("los extremos de caída siguen alcanzables con la celda entera dentro", () => {
    const { s } = nucleoLluvia(false, 1);
    for (const [x, dir, moneda] of [
      [MARGEN_MANGO, -1, 12],
      [W - MARGEN_MANGO, 1, W - 12],
    ]) {
      expect(
        Array.from({ length: 64 }, (_, i) =>
          tocaMango({ ...s, x, dir }, "moneda", moneda, 130 + i),
        ).some(Boolean),
      ).toBe(true);
    }
  });
});

describe("medallas", () => {
  test("Lluvia: más monedas es mejor; Memoria: menos jugadas es mejor", () => {
    expect(
      [0, 43, 44, 50, 51, 58, 59, 80].map((n) => medallaDe("lluvia", n)),
    ).toEqual([
      "nada",
      "nada",
      "bronce",
      "bronce",
      "plata",
      "plata",
      "oro",
      "oro",
    ]);
    expect(
      [6, 9, 10, 13, 14, 17, 18].map((n) => medallaDe("memoria", n)),
    ).toEqual(["oro", "oro", "plata", "plata", "bronce", "bronce", "nada"]);
  });

  test("premios: bronce 4, plata 7, oro 10, y 1 de barro", () => {
    for (const [f, monedas] of [
      [{ puntaje: 44, segundos: 45 }, 4],
      [{ puntaje: 51, segundos: 45 }, 7],
      [{ puntaje: 60, segundos: 45 }, 10],
    ] as const) {
      // Un día en que lluvia no es el del día: sin el +5
      const dia = [LUNES, LUNES + DIA].find(
        (t) => juegoDelDia(t) !== "lluvia",
      )!;
      const e = con();
      const r = jugada(e, "lluvia", f, dia);
      expect([r.monedas, r.bono, r.barro]).toEqual([monedas, 0, 1]);
      expect(e.barro).toBe(1);
    }
    expect(jugada(con(), "lluvia", { puntaje: 3, segundos: 45 })).toMatchObject(
      {
        medalla: "nada",
        monedas: 0,
        barro: 1,
      },
    );
  });
});

describe("partidas y subtope", () => {
  test("3 pagas por día entre todos los juegos; después, práctica sin premio", () => {
    const e = con();
    expect(quedan(e, LUNES)).toBe(PARTIDAS_POR_DIA);
    const resultados = [
      jugada(e, "lluvia", oro("lluvia")),
      jugada(e, "memoria", oro("memoria")),
      jugada(e, "lluvia", oro("lluvia")),
      jugada(e, "memoria", oro("memoria")),
    ];
    expect(resultados.map((r) => r.paga)).toEqual([true, true, true, false]);
    expect(quedan(e, LUNES)).toBe(0);
    expect(resultados[3]).toMatchObject({ monedas: 0, bono: 0, barro: 0 });
    expect(e.barro).toBe(3);
    // Al día siguiente se renuevan
    expect(quedan(e, LUNES + DIA)).toBe(3);
  });

  test("la paga se descuenta al empezar: salir o recargar no la devuelve", () => {
    const e = con();
    empezar(e, LUNES);
    // Nunca se llama a terminar (se cerró la página)
    expect(quedan(e, LUNES)).toBe(2);
    expect(e.monedas).toBe(0);
  });

  test("juego del día: +5 una vez, dentro del subtope de 40 y del tope diario", () => {
    const e = con();
    const dia = juegoDelDia(LUNES);
    const otro = JUEGOS.find((j) => j !== dia)!;
    const a = jugada(e, otro, oro(otro));
    expect(a.bono).toBe(0);
    const b = jugada(e, dia, oro(dia));
    expect([b.monedas, b.bono]).toEqual([10, BONO_DEL_DIA]);
    const c = jugada(e, dia, oro(dia));
    expect(c.bono).toBe(0);
    expect(e.hoy!.minijuego).toBe(35);
    expect(e.monedas).toBe(35);
    expect(e.hoy!.ganado).toBe(35);
    expect(SUBTOPE).toBe(40);
  });

  test("subtope de 40: nunca entra más, y el tope diario manda sobre todo", () => {
    const e = con();
    e.hoy = {
      dia: diaDe(LUNES),
      ganado: 0,
      jugados: 0,
      acumulados: 0,
      partidas: 0,
      minijuego: 36,
      bonoJuego: true,
      fuentes: {},
    };
    const r = jugada(e, "lluvia", oro("lluvia"));
    expect(r.monedas).toBe(4);
    expect(e.hoy.minijuego).toBe(40);
    expect(jugada(e, "lluvia", oro("lluvia")).monedas).toBe(0);
    // Con el tope del día casi lleno, entra lo que quede
    const f = con({ monedas: 0 });
    f.hoy = {
      dia: diaDe(LUNES),
      ganado: 178,
      jugados: 0,
      acumulados: 0,
      partidas: 0,
      minijuego: 0,
      bonoJuego: true,
      fuentes: {},
    };
    expect(jugada(f, "lluvia", oro("lluvia")).monedas).toBe(2);
    expect(f.hoy.ganado).toBe(180);
  });

  test("tras un evento sensible no hay minijuegos ese día, y mañana sí", () => {
    const e = con({ pendiente: { id: "A-3", anio: 1630 } });
    const evento = datos.eventos.find((x) => x.id === "A-3") as EventoPublico;
    expect(hayMinijuegos(e, LUNES)).toBe(true);
    jugar(e, evento, todas, () => 0, LUNES);
    expect(hayMinijuegos(e, LUNES)).toBe(false);
    expect(empezar(e, LUNES)).toBeNull();
    expect(quedan(e, LUNES)).toBe(3);
    expect(hayMinijuegos(e, LUNES + DIA)).toBe(true);
  });

  test("antes del tutorial no hay minijuegos", () => {
    expect(empezar(con({ tutorial: false }), LUNES)).toBeNull();
  });
});

describe("antitrampa", () => {
  test("puntajes imposibles y partidas cortadas no pagan, pero gastan la paga", () => {
    const e = con();
    expect(
      posible("lluvia", { puntaje: MAXIMO_LLUVIA + 1, segundos: 45 }),
    ).toBe(false);
    expect(
      posible("memoria", { puntaje: 4, completo: true, segundos: 40 }),
    ).toBe(false);
    // Sin mínimo de tiempo: con las cartas conocidas se puede ir muy rápido
    expect(
      posible("memoria", { puntaje: 6, completo: true, segundos: 2 }),
    ).toBe(true);
    // Los puntajes son enteros
    expect(posible("lluvia", { puntaje: 28.5, segundos: 45 })).toBe(false);
    expect(
      posible("memoria", { puntaje: 6.5, completo: true, segundos: 20 }),
    ).toBe(false);
    expect(
      posible("memoria", { puntaje: 6, completo: true, segundos: 4 }),
    ).toBe(true);
    // Los tiempos tienen que ser los del juego
    expect(posible("lluvia", { puntaje: 28, segundos: 1 })).toBe(false);
    expect(posible("lluvia", { puntaje: 28, segundos: 45 })).toBe(true);
    expect(
      posible("memoria", { puntaje: 8, completo: true, segundos: 121 }),
    ).toBe(false);
    expect(
      posible("memoria", { puntaje: 5, completo: false, segundos: 60 }),
    ).toBe(true);
    expect(
      posible("memoria", { puntaje: 5, completo: false, segundos: 20 }),
    ).toBe(false);
    const imposible = jugada(e, "lluvia", { puntaje: 500, segundos: 45 });
    expect(imposible).toMatchObject({
      anulada: true,
      medalla: "nada",
      monedas: 0,
    });
    const cortada = jugada(e, "lluvia", {
      puntaje: 60,
      segundos: 20,
      oculta: true,
    });
    expect(cortada).toMatchObject({
      anulada: true,
      medalla: "nada",
      monedas: 0,
    });
    expect(e.monedas).toBe(0);
    expect(e.oroTotal).toBe(0);
    expect(quedan(e, LUNES)).toBe(1);
  });

  test("Memoria incompleta no da medalla", () => {
    const r = jugada(con(), "memoria", {
      puntaje: 5,
      completo: false,
      segundos: 60,
    });
    expect(r.medalla).toBe("nada");
  });
});

describe("oros, piezas y logros", () => {
  test("5 oros en días distintos dan la pieza; varios el mismo día cuentan uno", () => {
    const e = con();
    for (let d = 0; d < 3; d++)
      jugada(e, "lluvia", oro("lluvia"), LUNES + d * DIA);
    expect(e.oros.lluvia).toHaveLength(3);
    // El mismo día, otros oros no suman días
    jugada(e, "lluvia", oro("lluvia"), LUNES + 2 * DIA);
    expect(e.oros.lluvia).toHaveLength(3);
    expect(e.oroTotal).toBe(4);
    expect(e.accesorios).not.toContain(PIEZAS.lluvia);
    jugada(e, "lluvia", oro("lluvia"), LUNES + 3 * DIA);
    const quinto = jugada(e, "lluvia", oro("lluvia"), LUNES + 4 * DIA);
    expect(quinto.pieza).toBe(PIEZAS.lluvia);
    expect(e.accesorios).toContain(PIEZAS.lluvia);
    // Entra al ropero sin ponerse, y no se repite
    expect(e.ropa).toEqual({});
    expect(
      jugada(e, "lluvia", oro("lluvia"), LUNES + 5 * DIA).pieza,
    ).toBeNull();
    // Cada juego tiene su pieza, de las marcadas "minijuego"
    for (const j of JUEGOS)
      expect(todas.find((a) => a.id === PIEZAS[j])?.vias).toContain(
        "minijuego",
      );
  });

  test("logros: primer oro, diez oros, Lluvia de plata y Memoria de elefante", () => {
    const e = con();
    const ctx = { accesorios: todas, frases: {} };
    const ids = () =>
      revisarLogros(e, datos.logros, LUNES, ctx).map((l) => l.id);
    expect(ids()).toEqual([]);
    jugada(e, "memoria", {
      puntaje: 6,
      completo: true,
      perfecta: true,
      segundos: 30,
    });
    expect(ids().sort()).toEqual(["memoria-de-elefante", "primer-oro"]);
    e.oroTotal = 10;
    e.oros.lluvia = [1, 2, 3, 4, 5];
    expect(ids().sort()).toEqual(["diez-oros", "lluvia-de-plata"]);
  });

  test("misiones: jugar uno vale cualquiera; las medallas, solo las pagas", () => {
    const hace = (id: string, hecho: Parameters<typeof registrar>[1]) => {
      const e = con();
      asegurar(e, LUNES);
      e.misiones.diarias = [{ id, hecha: false, n: 0, base: "turro" }];
      return (
        registrar(e, hecho, LUNES).filter((c) => c.tipo === "diaria").length ===
        1
      );
    };
    const m = (paga: boolean, medalla: "oro" | "plata" | "bronce" | "nada") =>
      ({ tipo: "minijuego", paga, medalla }) as const;
    expect(hace("d03", m(false, "nada"))).toBe(true);
    expect(hace("d15", m(true, "bronce"))).toBe(true);
    expect(hace("d15", m(true, "nada"))).toBe(false);
    expect(hace("d15", m(false, "oro"))).toBe(false);
    expect(hace("d16", m(true, "bronce"))).toBe(false);
    expect(hace("d16", m(true, "plata"))).toBe(true);
    const e = con();
    asegurar(e, LUNES);
    e.misiones.semanal = { id: "s3", hecha: false, marcas: [] };
    expect(
      registrar(e, m(true, "plata"), LUNES).some((c) => c.tipo === "semanal"),
    ).toBe(false);
    expect(
      registrar(e, m(true, "oro"), LUNES).some((c) => c.tipo === "semanal"),
    ).toBe(true);
  });
});

describe("guardado, respaldo y arte", () => {
  test("partidas anteriores y datos rotos", () => {
    const e = interpretar(JSON.stringify({ v: 1 }));
    expect(e).toMatchObject({ oros: {}, oroTotal: 0, sensibleDia: -1 });
    const roto = interpretar(
      JSON.stringify({
        v: 1,
        oros: { lluvia: [3, "x", 4.5, 9], otro: [1], memoria: "hola" },
        oroTotal: -2,
        hoy: { dia: 5, partidas: 2, minijuego: 12, bonoJuego: true },
      }),
    );
    expect(roto.oros).toEqual({ lluvia: [3, 9] });
    expect(roto.oroTotal).toBe(0);
    expect(roto.hoy).toMatchObject({
      partidas: 2,
      minijuego: 12,
      bonoJuego: true,
    });
  });

  test("a la copia van los oros y el día sensible, y cuentan como cambios", () => {
    const e = con({ oros: { lluvia: [1, 2] }, oroTotal: 3, sensibleDia: 7 });
    const antes = huella(e);
    const copia = limpiar(e)!;
    expect(copia).toMatchObject({
      oros: { lluvia: [1, 2] },
      oroTotal: 3,
      sensibleDia: 7,
    });
    expect(huella(copia)).toBe(antes);
    e.oroTotal = 4;
    expect(huella(e)).not.toBe(antes);
  });

  test("el arte está", () => {
    for (const f of [
      "fondo-lluvia",
      "cascote",
      "estallido",
      "moneda",
      "brillo",
      "mini-lluvia",
      "mini-memoria",
      "mini-nido",
      "mini-vuelto",
      "mini-vuelo",
      "carta-dorso",
      "carta-b100",
      "carta-b500",
      "carta-b1000",
      "carta-m1",
      "carta-m5",
      "carta-m10",
      "medalla-oro",
      "medalla-plata",
      "medalla-bronce",
      "medalla-nada",
      "barro",
    ])
      expect(existsSync(`public/mango/minijuegos/${f}.png`)).toBe(true);
  });
});

describe("umbrales medidos con jugadores simulados", () => {
  test("oro en menos del 60 % del bueno; plata al alcance del promedio", () => {
    const N = 600;
    const tasa = (
      perfil: (typeof PERFILES)[number],
      juego: Juego,
      reducido: boolean,
    ) => {
      const { valores, incompletas } = medir(perfil, juego, N, reducido);
      const c = { oro: 0, plata: 0, bronce: 0, nada: incompletas };
      for (const v of valores) c[medallaDe(juego, v, reducido)]++;
      return {
        oro: c.oro / N,
        platayMas: (c.oro + c.plata) / N,
        bronceyMas: (c.oro + c.plata + c.bronce) / N,
      };
    };
    const [principiante, promedio, bueno] = PERFILES;
    const casos: [Juego, boolean][] = [
      ["lluvia", false],
      ["lluvia", true],
      ["memoria", false],
      ["nido", false],
      ["nido", true],
      ["vuelto", false],
      ["vuelto", true],
      ["vuelo", false],
      ["vuelo", true],
    ];
    for (const [juego, reducido] of casos) {
      const b = tasa(bueno, juego, reducido);
      const p = tasa(promedio, juego, reducido);
      const n = tasa(principiante, juego, reducido);
      expect(b.oro).toBeLessThan(0.6);
      // Que el oro se gane: el bueno lo logra en una de cada cuatro o más
      expect(b.oro).toBeGreaterThan(0.2);
      // La plata es alcanzable para el promedio, y el oro le cuesta
      expect(p.platayMas).toBeGreaterThan(0.4);
      expect(p.oro).toBeLessThan(0.25);
      // El principiante a veces saca bronce, y no todo es oro
      expect(n.bronceyMas).toBeGreaterThan(0.2);
      expect(n.oro).toBeLessThan(0.05);
    }
  }, 30_000);
});
