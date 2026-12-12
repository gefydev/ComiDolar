import { describe, expect, test } from "bun:test";
import {
  contenido,
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";
import { vigente } from "../src/mango/escena";
import { jugar } from "../src/mango/logica";
import { nuevo } from "../src/mango/guardado";
import { crearTramos, decadaDeId, tramosDe } from "../src/mango/tramos";
import type { ContenidoTramo, Datos, Evento } from "../src/mango/tipos";
import { validar } from "../src/mango/validar";

const datos = datosPublicos();
const tramo = (d: number | string) => contenidoDeTramo(String(d))!;
// Solo las décadas de 1800 a 1849 (las anteriores a 1580 y las de 1850 en adelante van en otros tests)
const ids1800 = idsDeTramos().filter(
  (id) => Number(id) >= 1800 && Number(id) < 1850,
);
const todos = ids1800.flatMap((d) => tramo(d).eventos);
const BATALLAS = (
  "1810-08 1810-09 1811-03 1811-04 1813-01 1813-06 1814-03 1814-04 1814-05 1819-08 " +
  "1820-01 1820-02 1820-06 1826-03 1827-02 1836-06 1838-05 1839-08 1841-09 " +
  "1842-06 1842-07 1845-05 1845-08 1846-02 1846-07"
).split(" ");

const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const batalla = () =>
  copia(contenido.eventos.find((e) => e.azar === "mango")) as Evento;
const errores = (e: Evento) =>
  validar({
    ...contenido,
    eventos: contenido.eventos.map((x) => (x.id === e.id ? e : x)),
  }).join("\n");

describe("1800-1849 en la página y por tramos", () => {
  test("la página no trae las épocas lejanas; los tramos sí, sin lo no publicable", () => {
    expect(
      datos.eventos.every((e) => e.decada >= 1580 && e.decada < 1800),
    ).toBe(true);
    expect(datos.manifiesto.zona).toEqual([1, 2026]);
    const de1800 = datos.tramos.filter(
      (t) => Number(t.id) >= 1800 && Number(t.id) < 1850,
    );
    expect(de1800.map((t) => t.id)).toEqual([
      "1800",
      "1810",
      "1820",
      "1830",
      "1840",
    ]);
    for (const t of de1800) {
      expect(t.url).toMatch(new RegExp(`^/mango/tramos/${t.id}\\.json\\?v=`));
      expect(t.alcance).toEqual([Number(t.id), Number(t.id) + 9]);
    }
    // Las 401 fichas del catálogo, todas publicadas
    expect(todos).toHaveLength(401);
    expect(
      contenido.eventos.filter(
        (e) => /^18\d\d-\d\d$/.test(e.id) && !e.publicable,
      ),
    ).toEqual([]);
    const json = JSON.stringify([datos, ...idsDeTramos().map(tramo)]);
    expect(json).not.toContain('fuentes":[]');
    // Cada tramo trae las páginas de su libreta, en el destino nuevo
    for (const d of ids1800) {
      const t = tramo(d);
      expect(t.paginas.map((p) => p.id).sort()).toEqual(
        t.eventos.map((e) => e.id).sort(),
      );
      expect(t.paginas.every((p) => p.destino === "1800-1849")).toBe(true);
    }
    expect(datos.libreta.paginas.some((p) => p.destino === "1800-1849")).toBe(
      false,
    );
    expect(datos.libreta.destinos).toContain("1800-1849");
  });

  test("las batallas con azar son las 25 del catálogo y nada más", () => {
    const conAzar = todos.filter((e) => e.azar === "mango");
    expect(conAzar.map((e) => e.id).sort()).toEqual([...BATALLAS].sort());
    for (const e of conAzar) {
      expect([e.id, e.sensible, e.sinAzar]).toEqual([e.id, true, false]);
      for (const o of e.opciones) expect(typeof o.sinSuerte).toBe("string");
    }
    // El resto de lo sensible no tiene azar ni variantes
    const sensibles = todos.filter((e) => e.sensible && e.azar !== "mango");
    expect(sensibles.length).toBeGreaterThan(70);
    for (const e of sensibles) {
      expect([e.id, e.sinAzar]).toEqual([e.id, true]);
      expect(e.opciones.every((o) => o.sinSuerte === null)).toBe(true);
    }
    for (const id of ["1800-05", "1840-04", "1847-02"])
      expect(todos.find((e) => e.id === id)).toMatchObject({
        sensible: true,
        sinAzar: true,
      });
  });

  test("el validador de batallas exige el mismo hecho en todas las ramas", () => {
    expect(errores(batalla())).toBe("");
    const sin = batalla();
    sin.sensible = false;
    expect(errores(sin)).toContain('"azar" de Mango es solo');
    const igual = batalla();
    igual.opciones[0].sinSuerte = igual.opciones[0].desenlace;
    expect(errores(igual)).toContain("las dos ramas son iguales");
    const fecha = batalla();
    fecha.opciones[1].sinSuerte = "Mango llega en 1813 y no gana nada.";
    expect(errores(fecha)).toContain("repite el hecho histórico");
    const resultado = batalla();
    resultado.opciones[2].desenlace = "Gana la batalla y Mango gana monedas.";
    expect(errores(resultado)).toContain("repite el hecho histórico");
    const paga = batalla();
    paga.opciones[0].desenlace = "Mango llega a tiempo y gana monedas.";
    expect(errores(paga)).toContain("una batalla no paga");
    const premio = batalla();
    premio.opciones[1].sinSuerte = "Mango vuelve sin premio.";
    expect(errores(premio)).toContain("una batalla no paga");
    const falta = batalla();
    falta.opciones[0].sinSuerte = null;
    expect(errores(falta)).toContain("faltan las dos ramas");
    // Sin la marca, un sensible sigue sin poder tener azar
    const suelto = batalla();
    delete suelto.azar;
    expect(errores(suelto)).toContain("un evento sensible no puede tener azar");
  });

  test("jugar una batalla: el azar decide solo lo de Mango y nada paga", () => {
    const evento = todos.find((e) => e.id === "1813-01")!;
    const hoy = Date.UTC(2027, 0, 5, 15);
    const jugada = (azar: number) => {
      const e = {
        ...nuevo(),
        tutorial: true,
        ultimo: hoy,
        pendiente: { id: evento.id, anio: 1813 },
      };
      return [jugar(e, evento, datos.accesorios, () => azar, hoy), e] as const;
    };
    const [con, a] = jugada(0);
    const [sin, b] = jugada(0.99);
    // La suerte sigue decidiendo qué rama se cuenta; ninguna paga ni da pieza
    expect(con).toMatchObject({ suerte: true, accesorio: null });
    expect(sin).toMatchObject({ suerte: false, accesorio: null });
    for (const [j, e] of [
      [con, a],
      [sin, b],
    ] as const) {
      expect(j!.monedas).toEqual({ evento: 0, bono: 0, racha: 0 });
      expect([e.monedas, e.racha, e.hoy]).toEqual([0, null, null]);
      expect(e.historias).toContain("1813-01");
      // Tras una batalla no hay minijuegos ese día
      expect(e.sensibleDia).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("carga por tramos", () => {
  const fabricar = () => {
    const d: Datos = copia(datos);
    const pedidos: string[] = [];
    let fallar = 0;
    const tramos = crearTramos(d, async (url) => {
      pedidos.push(url);
      if (fallar-- > 0) throw new Error("sin red");
      const id = /tramos\/(\d+)/.exec(url)![1];
      return copia(tramo(id)) as ContenidoTramo;
    });
    return {
      d,
      tramos,
      pedidos,
      fallar: (n: number) => (fallar = n),
    };
  };

  test("qué tramos hacen falta para unos años", () => {
    expect(tramosDe(datos.tramos, 1580, 1799)).toEqual([]);
    expect(tramosDe(datos.tramos, 1799, 1800).map((t) => t.id)).toEqual([
      "1800",
    ]);
    expect(tramosDe(datos.tramos, 1845, 1805).map((t) => t.id)).toEqual([
      "1800",
      "1810",
      "1820",
      "1830",
      "1840",
    ]);
    expect([
      decadaDeId("1812-03"),
      decadaDeId("C1"),
      decadaDeId("1810-A"),
    ]).toEqual([1810, null, 1810]);
  });

  test("antes de bajar no hay eventos de 1800; después sí, sin repetir", async () => {
    const { d, tramos, pedidos } = fabricar();
    expect(tramos.listo(1650)).toBe(true);
    expect(tramos.listo(1812)).toBe(false);
    expect(d.eventos.some((e) => e.decada === 1810)).toBe(false);
    const dos = await Promise.all([tramos.cargar(1812), tramos.cargar(1815)]);
    expect(dos).toEqual([true, true]);
    expect(pedidos).toHaveLength(1);
    expect(tramos.listo(1812)).toBe(true);
    expect(d.eventos.filter((e) => e.decada === 1810)).toHaveLength(
      tramo(1810).eventos.length,
    );
    expect(d.libreta.paginas).toHaveLength(
      datos.libreta.paginas.length + tramo(1810).paginas.length,
    );
    await tramos.cargar(1812);
    expect(pedidos).toHaveLength(1);
  });

  test("un rango baja solo lo que cruza; la libreta baja todo", async () => {
    const { d, tramos, pedidos } = fabricar();
    await tramos.cargar(1650, 1822);
    expect(tramos.bajados().sort()).toEqual(["1800", "1810", "1820"]);
    expect(await tramos.cargarDe("1840-02")).toBe(true);
    expect(tramos.bajados().sort()).toEqual(["1800", "1810", "1820", "1840"]);
    expect(await tramos.cargarDe("C1")).toBe(true);
    expect(await tramos.cargarTodo()).toBe(true);
    expect(pedidos).toHaveLength(datos.tramos.length);
    // 401 de 1800–1849, 50 de 1850–1899, 65 de 1900–1949, 81 de 1950–1975, 38 de 1976–1983, 41 de 1984–2000 y 153 de 2001–hoy
    expect(d.eventos.filter((e) => e.decada >= 1800)).toHaveLength(829);
  });

  test("sin conexión no se pierde nada: se reintenta", async () => {
    const { d, tramos, fallar } = fabricar();
    fallar(1);
    expect(await tramos.cargar(1805)).toBe(false);
    expect(tramos.listo(1805)).toBe(false);
    expect(d.eventos.some((e) => e.decada === 1800)).toBe(false);
    expect(await tramos.cargar(1805)).toBe(true);
    expect(tramos.listo(1805)).toBe(true);
  });

  test("precargar baja el vecino sin esperar", async () => {
    const { tramos, pedidos } = fabricar();
    tramos.precargar(1797, 1803);
    await new Promise((r) => setTimeout(r));
    expect(pedidos).toHaveLength(1);
    expect(tramos.listo(1801)).toBe(true);
  });
});

describe("escena de Buenos Aires: objetos por año", () => {
  const escena = datos.escenas.find((s) => s.id === "buenos-aires-1810")!;

  test("vigente: sin desde ni hasta, siempre; con ellos, entre medio", () => {
    expect(vigente({}, 1650)).toBe(true);
    expect(vigente({ desde: 1811 }, 1810)).toBe(false);
    expect(vigente({ desde: 1811 }, 1811)).toBe(true);
    expect(vigente({ desde: 1800, hasta: 1802 }, 1802)).toBe(true);
    expect(vigente({ desde: 1800, hasta: 1802 }, 1803)).toBe(false);
  });

  test("la escena cubre 1800-1849; la pirámide desde 1811 y el arco desde 1804", () => {
    expect(
      datos.manifiesto.escenas.find((s) => s.id === escena.id),
    ).toMatchObject({ desde: 1800, hasta: 1849 });
    const desde = Object.fromEntries(
      escena.objetos.map((o) => [o.id, o.desde]),
    );
    expect(desde).toEqual({ piramide: 1811, "arco-recova": 1804 });
    const antes = escena.objetos.filter((o) => vigente(o, 1803));
    expect(antes).toEqual([]);
    expect(escena.objetos.filter((o) => vigente(o, 1850 - 1))).toHaveLength(2);
  });
});
