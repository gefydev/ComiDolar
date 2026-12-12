import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import {
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";
import { interpretar, nuevo, type Estado } from "../src/mango/guardado";
import { jugar, type EventoPublico } from "../src/mango/logica";
import { revisarLogros } from "../src/mango/logros";
import { limpiar } from "../src/mango/respaldo/partida";
import { cambiaEn, duracion } from "../src/mango/salto";
import {
  CHANCE,
  DESTINOS,
  PRECIO,
  anioEn,
  caducada,
  chances,
  disponibles,
  hechos,
  historiasDe,
  pagar,
  puedeViajar,
  redActiva,
  resolverPieza,
  sortear,
  terminar,
  tramo,
} from "../src/mango/travesia";

const base = datosPublicos();
/** Como en el juego tras bajar los tramos lejanos (desde 1800) */
const datos = {
  ...base,
  eventos: [
    ...base.eventos,
    ...idsDeTramos().flatMap((id) => contenidoDeTramo(id)!.eventos),
  ],
};
const logros = datos.logros;
const contexto = { accesorios: datos.accesorios, frases: {} };
const DIA = 86_400_000;
/** Lunes 4/1/2027, mediodía de Buenos Aires */
const LUNES = Date.UTC(2027, 0, 4, 15);

const con = (cambios: Partial<Estado> = {}): Estado => ({
  ...nuevo(),
  tutorial: true,
  monedas: 2000,
  ...cambios,
});

/** Azar repetible (mulberry32) */
function semilla(n: number) {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("contenido de los destinos", () => {
  test("diez tramos de 1580 a 2026, con piezas de época e historias", () => {
    expect(DESTINOS.map((_, i) => tramo(i))).toEqual([
      [1580, 1649],
      [1650, 1699],
      [1700, 1749],
      [1750, 1799],
      [1800, 1849],
      [1850, 1899],
      [1900, 1949],
      [1950, 1975],
      [1984, 2000],
      [2001, 2026],
    ]);
    for (const i of DESTINOS.keys()) {
      const quedan = disponibles(con(), i, datos.accesorios).length;
      // Los cuatro primeros tienen 10; los nuevos, al menos las que hacen falta
      // para que un viaje pueda volver con dos
      if (i < 4) expect(quedan).toBe(10);
      else expect(quedan).toBeGreaterThanOrEqual(8);
      expect(historiasDe(datos.eventos, i).length).toBeGreaterThanOrEqual(4);
    }
  });

  test("cada destino nuevo tiene miniatura y se puede pagar y viajar", () => {
    for (const i of DESTINOS.keys()) {
      const escena = datos.manifiesto.escenas.find(
        (s) => s.desde <= DESTINOS[i] && DESTINOS[i] <= s.hasta,
      )!;
      expect(existsSync(`public/mango/viaje/mini-${escena.id}.png`)).toBe(true);
      expect(puedeViajar(con(), i, LUNES, datos)).toBe("ok");
    }
  });

  test("una partida guardada acepta los diez destinos", () => {
    const e = con({ destinosViajados: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] });
    expect(interpretar(JSON.stringify(e)).destinosViajados).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(
      interpretar(JSON.stringify({ ...e, destinosViajados: [10, -1] }))
        .destinosViajados,
    ).toEqual([]);
    expect(limpiar(e)?.destinosViajados).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
  });

  test("el viaje a 1950 se conserva al recargar y queda dentro de la época", () => {
    const e = con();
    expect(disponibles(e, 7, datos.accesorios)).toHaveLength(10);
    expect(pagar(e, 7, LUNES, datos, semilla(1950))).toBe("ok");
    expect(e.travesia?.destino).toBe(7);
    expect(interpretar(JSON.stringify(e)).travesia).toEqual(e.travesia);
    for (const anio of e.travesia!.anios) {
      expect(anio).toBeGreaterThanOrEqual(1950);
      expect(anio).toBeLessThanOrEqual(1975);
    }
  });

  test("el viaje a 1984 se conserva al recargar y queda dentro de la época", () => {
    const e = con();
    expect(disponibles(e, 8, datos.accesorios)).toHaveLength(10);
    expect(pagar(e, 8, LUNES, datos, semilla(1984))).toBe("ok");
    expect(e.travesia?.destino).toBe(8);
    expect(interpretar(JSON.stringify(e)).travesia).toEqual(e.travesia);
    for (const anio of e.travesia!.anios) {
      expect(anio).toBeGreaterThanOrEqual(1984);
      expect(anio).toBeLessThanOrEqual(2000);
    }
  });

  test("ninguna historia del viaje es sensible ni de 1976-1983", () => {
    for (const i of DESTINOS.keys())
      for (const e of historiasDe(datos.eventos, i)) {
        expect([e.id, e.sensible, e.sinAzar]).toEqual([e.id, false, false]);
        const anio = anioEn(e, i)!;
        expect(anio).toBeGreaterThanOrEqual(tramo(i)[0]);
        expect(anio).toBeLessThanOrEqual(tramo(i)[1]);
      }
  });

  test("el haz de luz y sus imágenes están", () => {
    for (const f of ["haz", "haz-punta", "aro", "chispas", "trama"])
      expect(existsSync(`public/mango/viaje/${f}.png`)).toBe(true);
    expect([duracion(false), cambiaEn(false)]).toEqual([2250, 1125]);
    expect([duracion(true), cambiaEn(true)]).toEqual([400, 200]);
  });
});

describe("probabilidades y red de seguridad", () => {
  test("a la vista: 25 / 50 / 25, y con red o pocas piezas, lo que corresponde", () => {
    const cerca = (a: number[], b: number[]) =>
      a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 10));
    cerca(chances(10, false), [0.25, 0.5, 0.25]);
    cerca(chances(1, false), [0.25, 0.75, 0]);
    cerca(chances(0, false), [1, 0, 0]);
    cerca(chances(10, true), [0, 0.75, 0.25]);
    cerca(chances(1, true), [0, 1, 0]);
    expect(CHANCE).toBe(0.5);
  });

  test("simulación de 400.000 viajes con red: 23,7 / 51,2 / 25,1 %", () => {
    const azar = semilla(2027);
    const piezas = Array.from({ length: 10 }, (_, i) => `p${i}`);
    const cuenta = [0, 0, 0];
    let sinNadaSeguidos = 0;
    let red = 0;
    let total = 0;
    const N = 400_000;
    for (let i = 0; i < N; i++) {
      const { dan, red: actuo } = sortear(piezas, sinNadaSeguidos >= 2, azar);
      const traidas = dan.filter(Boolean);
      expect(new Set(traidas).size).toBe(traidas.length);
      cuenta[traidas.length] += 1;
      total += traidas.length;
      if (actuo) red += 1;
      sinNadaSeguidos = traidas.length ? 0 : sinNadaSeguidos + 1;
    }
    const pct = cuenta.map((n) => (100 * n) / N);
    expect(pct[0]).toBeGreaterThan(23.0);
    expect(pct[0]).toBeLessThan(24.4);
    expect(pct[1]).toBeGreaterThan(50.5);
    expect(pct[1]).toBeLessThan(51.9);
    expect(pct[2]).toBeGreaterThan(24.4);
    expect(pct[2]).toBeLessThan(25.8);
    expect(total / N).toBeGreaterThan(0.99);
    expect(total / N).toBeLessThan(1.03);
    // La red actúa en poco más del 1 % de los viajes
    expect((100 * red) / N).toBeGreaterThan(0.8);
    expect((100 * red) / N).toBeLessThan(1.7);
  });

  test("lo que se anuncia con la red es lo que sale", () => {
    const azar = semilla(11);
    const piezas = Array.from({ length: 10 }, (_, i) => `p${i}`);
    const N = 100_000;
    for (const [cuantas, red] of [
      [10, true],
      [10, false],
      [1, true],
      [1, false],
    ] as const) {
      const cuenta = [0, 0, 0];
      for (let i = 0; i < N; i++)
        cuenta[
          sortear(piezas.slice(0, cuantas), red, azar).dan.filter(
            Boolean,
          ).length
        ] += 1;
      chances(cuantas, red).forEach((p, i) =>
        expect(Math.abs(cuenta[i] / N - p)).toBeLessThan(0.01),
      );
    }
  });

  test("sin red, 25 / 50 / 25 y la red nunca da más de lo que hay", () => {
    const azar = semilla(7);
    const cuenta = [0, 0, 0];
    const N = 200_000;
    for (let i = 0; i < N; i++)
      cuenta[
        sortear(["a", "b", "c"], false, azar).dan.filter(Boolean).length
      ] += 1;
    expect(cuenta[0] / N).toBeCloseTo(0.25, 1);
    expect(cuenta[1] / N).toBeCloseTo(0.5, 1);
    // Con una sola pieza, nunca dos; con ninguna, ni la red da
    for (let i = 0; i < 2000; i++) {
      expect(sortear(["a"], true, azar).dan.filter(Boolean).length).toBe(1);
      expect(sortear([], true, azar).dan).toEqual([null, null]);
    }
  });
});

describe("pagar, límites y terminar", () => {
  const viajar = (
    e: Estado,
    destino: number,
    ahora: number,
    azar = semilla(3),
  ) => pagar(e, destino, ahora, datos, azar);

  test("cobra 500 una vez y deja todo sorteado y guardado", () => {
    const e = con();
    expect(viajar(e, 3, LUNES)).toBe("ok");
    expect(e.monedas).toBe(2000 - PRECIO);
    const t = e.travesia!;
    expect(t).toMatchObject({ destino: 3, paso: 0, saldo: 2000, ganado: 0 });
    expect(new Set(t.eventos).size).toBe(2);
    expect(t.piezas).toHaveLength(2);
    // Los eventos cuentan como vistos para la regla de las 2 horas
    expect(e.vistos.map((v) => v.id)).toEqual(t.eventos);
    // Se guarda y se relee igual: recargar no permite volver a tirar
    expect(interpretar(JSON.stringify(e)).travesia).toEqual(t);
    expect(viajar(e, 3, LUNES)).toBe("activo");
    expect(e.monedas).toBe(2000 - PRECIO);
  });

  test("gastar no devuelve lugar en el tope del día", () => {
    const e = con({ monedas: 500 });
    e.hoy = { dia: 1, ganado: 180, jugados: 0, acumulados: 0, fuentes: {} };
    viajar(e, 0, LUNES);
    expect(e.monedas).toBe(0);
    expect(e.hoy.ganado).toBe(180);
  });

  test("sin tutorial, sin saldo, sin piezas o sin historias no se viaja", () => {
    expect(viajar(con({ tutorial: false }), 0, LUNES)).toBe("tutorial");
    expect(viajar(con({ monedas: 499 }), 0, LUNES)).toBe("monedas");
    expect(viajar(con(), 10, LUNES)).toBe("destino");
    const todas = con({
      accesorios: disponibles(con(), 0, datos.accesorios).map((a) => a.id),
    });
    expect(viajar(todas, 0, LUNES)).toBe("sin-piezas");
    expect(puedeViajar(con(), 0, LUNES, { ...datos, eventos: [] })).toBe(
      "sin-historias",
    );
  });

  test("uno por día y dos por semana, de lunes a domingo", () => {
    const e = con();
    expect(viajar(e, 0, LUNES)).toBe("ok");
    e.travesia = null;
    expect(viajar(e, 1, LUNES + 3_600_000)).toBe("hoy");
    expect(viajar(e, 1, LUNES + DIA)).toBe("ok");
    e.travesia = null;
    expect(viajar(e, 2, LUNES + 2 * DIA)).toBe("semana");
    // El domingo sigue siendo la misma semana; el lunes siguiente, otra
    expect(viajar(e, 2, LUNES + 6 * DIA)).toBe("semana");
    expect(viajar(e, 2, LUNES + 7 * DIA)).toBe("ok");
    expect(hechos(e, LUNES + 7 * DIA)).toEqual({ hoy: 1, semana: 1 });
  });

  test("terminar: solo un viaje completo cuenta para la red y los logros", () => {
    const e = con();
    const completo = (piezas: (string | null)[]) => {
      viajar(e, 0, LUNES, () => 0.99);
      Object.assign(e.travesia!, { piezas, paso: 2 });
      return terminar(e)!;
    };
    expect(completo([null, null])).toMatchObject({ piezas: [], antes: false });
    expect([e.viajesSinNada, e.sinNadaSeguidos]).toEqual([1, 1]);
    e.diasDeViaje = [];
    completo([null, null]);
    expect([e.viajesSinNada, e.sinNadaSeguidos, redActiva(e)]).toEqual([
      2,
      2,
      true,
    ]);
    expect(e.hitos).toContain("mala-racha");
    // Volver antes: no suma ni resta
    e.diasDeViaje = [];
    viajar(e, 0, LUNES, () => 0.99);
    e.travesia!.piezas = ["a001", null];
    e.travesia!.paso = 1;
    expect(terminar(e)).toMatchObject({ piezas: ["a001"], antes: true });
    expect([e.viajesSinNada, e.sinNadaSeguidos]).toEqual([2, 2]);
    // Un viaje con piezas corta la mala racha; con dos, doble suerte
    e.diasDeViaje = [];
    completo(["a001", "a002"]);
    expect(e.sinNadaSeguidos).toBe(0);
    expect(e.hitos).toContain("doble-suerte");
    expect(terminar(e)).toBeNull();
  });

  test("un canje durante el viaje: se entrega otra pieza o nada, y el resultado coincide", () => {
    const e = con();
    viajar(e, 1, LUNES, () => 0.99);
    const disp = disponibles(e, 1, datos.accesorios).map((a) => a.id);
    e.travesia!.piezas = [disp[0], disp[1]];
    // Se canjea la primera sorteada antes de jugar el evento
    e.accesorios.push(disp[0]);
    const entrega = resolverPieza(e, 0, datos.accesorios);
    expect(entrega).not.toBe(disp[0]);
    expect(entrega).not.toBe(disp[1]);
    expect(e.accesorios).not.toContain(entrega!);
    expect(e.travesia!.piezas[0]).toBe(entrega);
    // Sin otra disponible, ese evento no da nada
    const f = con();
    viajar(f, 1, LUNES, () => 0.99);
    f.accesorios = disp.slice(1);
    f.travesia!.piezas = [disp[1], null];
    expect(resolverPieza(f, 0, datos.accesorios)).toBe(disp[0]);
    f.accesorios = [...disp];
    f.travesia!.piezas = [disp[0], null];
    expect(resolverPieza(f, 0, datos.accesorios)).toBeNull();
    expect(f.travesia!.piezas).toEqual([null, null]);
    f.travesia!.paso = 2;
    expect(terminar(f)).toMatchObject({ piezas: [], antes: false });
    expect(f.sinNadaSeguidos).toBe(1);
  });

  test("el viaje se retoma 24 horas", () => {
    const e = con();
    viajar(e, 0, LUNES);
    expect(caducada(e.travesia!, LUNES + 23 * 3_600_000)).toBe(false);
    expect(caducada(e.travesia!, LUNES + 25 * 3_600_000)).toBe(true);
  });
});

describe("eventos del viaje", () => {
  const evento = (id: string) =>
    datos.eventos.find((e) => e.id === id) as EventoPublico;

  test("la pieza sorteada llega en su evento, sin importar el azar de monedas", () => {
    for (const azar of [0, 0.99]) {
      const e = con();
      const j = jugar(e, evento("A-2"), datos.accesorios, () => azar, LUNES, {
        anio: 1625,
        pieza: "a002",
      })!;
      expect(j.accesorio).toBe("a002");
      expect(e.accesorios).toContain("a002");
      expect(e.pendiente).toBeNull();
      expect(e.jugados).toBe(1);
    }
  });

  test("sin pieza o con una que ya tenés, nada; no toca el evento pendiente", () => {
    const e = con({ accesorios: ["a002"] });
    e.pendiente = { id: "A-5", anio: 1630 };
    expect(
      jugar(e, evento("A-2"), datos.accesorios, () => 0, LUNES, {
        anio: 1625,
        pieza: "a002",
      })!.accesorio,
    ).toBeNull();
    expect(
      jugar(e, evento("A-2"), datos.accesorios, () => 0, LUNES, {
        anio: 1625,
        pieza: null,
      })!.accesorio,
    ).toBeNull();
    expect(e.pendiente).toEqual({ id: "A-5", anio: 1630 });
  });

  test("las monedas del evento siguen las reglas de siempre", () => {
    const e = con({ monedas: 0 });
    const j = jugar(e, evento("A-2"), datos.accesorios, () => 0, LUNES, {
      anio: 1625,
      pieza: null,
    })!;
    expect(j.suerte).toBe(true);
    // Evento 15 + bono del día 20 + racha del primer día 0
    expect(e.monedas).toBe(35);
  });
});

describe("logros del viaje", () => {
  const ganados = (e: Estado) =>
    revisarLogros(e, logros, LUNES, contexto).map((l) => l.id);

  test("ya no figuran como pronto", () => {
    for (const id of [
      "al-otro-tiempo",
      "doble-suerte",
      "cuatro-destinos",
      "viajero-frecuente",
      "viaje-en-vano",
      "mala-racha",
      "herradura",
      "contra-viento-y-marea",
    ])
      expect(logros.find((l) => l.id === id)!.tipo).not.toBe("pronto");
  });

  test("se consiguen viajando, sin dar monedas", () => {
    const e = con({ monedas: 0 });
    e.viajes = 1;
    expect(ganados(e)).toEqual(["al-otro-tiempo"]);
    e.viajes = 10;
    e.destinosViajados = [0, 1, 2, 3];
    e.viajesSinNada = 5;
    expect(ganados(e).sort()).toEqual([
      "cuatro-destinos",
      "herradura",
      "viaje-en-vano",
      "viajero-frecuente",
    ]);
    // Herradura da su pieza, que no se pone sola; ninguno da monedas
    expect(e.accesorios).toContain("a098");
    expect(e.ropa).toEqual({});
    expect(e.monedas).toBe(40 + 40);
    e.viajesSinNada = 10;
    expect(ganados(e)).toEqual(["contra-viento-y-marea"]);
    expect(e.accesorios).toContain("a099");
  });
});

describe("guardado y respaldo", () => {
  test("un viaje roto se descarta; uno entero se conserva", () => {
    const entero = {
      destino: 1,
      anios: [1660, 1680],
      eventos: ["B-1", "B-2"],
      piezas: ["a019", null],
      paso: 1,
      red: false,
      inicio: LUNES,
      saldo: 900,
      ganado: 15,
    };
    const leer = (t: unknown) =>
      interpretar(JSON.stringify({ v: 1, travesia: t })).travesia;
    expect(leer(entero)).toEqual(entero);
    expect(leer({ ...entero, destino: 10 })).toBeNull();
    expect(leer({ ...entero, eventos: ["B-1"] })).toBeNull();
    expect(leer({ ...entero, piezas: [1, null] })).toBeNull();
    expect(leer("hola")).toBeNull();
    expect(leer({ ...entero, paso: 99 })!.paso).toBe(2);
  });

  test("el viaje en curso no viaja en la copia; los contadores sí", () => {
    const e = con({
      viajes: 3,
      viajesSinNada: 2,
      sinNadaSeguidos: 2,
      destinosViajados: [0, 3],
      diasDeViaje: [20000, 20001],
    });
    viajar(e);
    function viajar(x: Estado) {
      pagar(x, 0, LUNES, datos, semilla(1));
    }
    const copia = limpiar(e)!;
    expect(copia.travesia).toBeNull();
    expect(copia).toMatchObject({
      viajes: 4,
      viajesSinNada: 2,
      sinNadaSeguidos: 2,
      destinosViajados: [0, 3, 0].slice(0, 2),
    });
  });
});
