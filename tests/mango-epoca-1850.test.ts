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
const ids1850 = idsDeTramos().filter(
  (id) => Number(id) >= 1850 && Number(id) < 1900,
);
const tramo = (d: string) => contenidoDeTramo(d)!;
const todos = ids1850.flatMap((d) => tramo(d).eventos);
const zona = datos.manifiesto.zona;
const BATALLAS = [
  "CASEROS-1852",
  "CEPEDA-1859",
  "PAVON-1861",
  "RIACH-1865",
  "CURUPAY-1866",
  "TUYUTI-1866",
  "LAVERDE-1874",
  "PARQUE-1890",
];
const SENSIBLES_SIN_AZAR = [
  "CHOL-1867",
  "CONQ-1879",
  "ESCUELA-1852-62",
  "FIEBRE-1871",
  "FIEBRE-1871-ABR",
  "PARAG-CONTEXTO-1865-70",
];

describe("1850-1899: historias por tramos", () => {
  test("50 fichas del catálogo, todas publicadas, por décadas 1850 a 1890, con fuente", () => {
    expect(ids1850).toEqual(["1850", "1860", "1870", "1880", "1890"]);
    expect(datos.eventos.every((e) => e.decada < 1800)).toBe(true);
    expect(todos).toHaveLength(50);
    expect(new Set(todos.map((e) => e.id)).size).toBe(50);
    expect(
      contenido.eventos.filter(
        (e) => e.decada >= 1850 && e.decada < 1900 && !e.publicable,
      ),
    ).toEqual([]);
    for (const e of contenido.eventos.filter(
      (x) => x.decada >= 1850 && x.decada < 1900,
    )) {
      expect([e.id, e.fuentes.length > 0]).toEqual([e.id, true]);
      expect(
        e.fuentes.every((f) => f.url === null || f.url.startsWith("https://")),
      ).toBe(true);
    }
    // Cada tramo trae las páginas de su libreta
    for (const d of ids1850) {
      const t = tramo(d);
      expect(t.paginas.map((p) => p.id).sort()).toEqual(
        t.eventos.map((e) => e.id).sort(),
      );
    }
  });

  test("hitos de año exacto en su década; las prácticas de tramo, solo en sus años", () => {
    const lejos = [...datos.eventos, ...todos];
    const salen = (anio: number) => pool(lejos, anio, zona).map((e) => e.id);
    expect(salen(1852)).toContain("CASEROS-1852");
    expect(salen(1859)).toContain("CASEROS-1852");
    expect(salen(1849)).not.toContain("CASEROS-1852");
    expect(salen(1860)).not.toContain("CASEROS-1852");
    // AGUAT-1850-69: de 1850 a 1869
    expect(salen(1850)).toContain("AGUAT-1850-69");
    expect(salen(1869)).toContain("AGUAT-1850-69");
    expect(salen(1870)).not.toContain("AGUAT-1850-69");
    // TRAN-ELEC-1897 es un hito; SAL-tasajo dura todo el tramo
    expect(salen(1897)).toContain("TRAN-ELEC-1897");
    expect(salen(1850)).toContain("SAL-tasajo");
    expect(salen(1899)).toContain("SAL-tasajo");
    // Los tramos de 1850 no llegan a 1900
    expect(salen(1900)).toEqual([]);
    // Cada año de 1850 a 1899 tiene al menos 8 historias, como pide el catálogo
    for (let a = 1850; a <= 1899; a++)
      expect([a, salen(a).length >= 8]).toEqual([a, true]);
  });

  test("batallas con azar de Mango sin monedas; lo sensible, sin azar", () => {
    const conAzar = todos.filter((e) => e.azar === "mango");
    expect(conAzar.map((e) => e.id).sort()).toEqual([...BATALLAS].sort());
    for (const e of conAzar) {
      expect([e.id, e.sensible, e.sinAzar]).toEqual([e.id, true, false]);
      for (const o of e.opciones) {
        expect(typeof o.sinSuerte).toBe("string");
        expect(`${o.desenlace} ${o.sinSuerte}`).not.toMatch(/moneda|premio/i);
      }
    }
    const sensibles = todos.filter((e) => e.sensible && e.azar !== "mango");
    expect(sensibles.map((e) => e.id).sort()).toEqual(
      [...SENSIBLES_SIN_AZAR].sort(),
    );
    for (const e of sensibles) {
      expect([e.id, e.sinAzar]).toEqual([e.id, true]);
      expect(e.opciones.every((o) => o.sinSuerte === null)).toBe(true);
    }
    // El resto tiene azar normal, con las dos ramas
    for (const e of todos.filter((x) => !x.sensible))
      expect(e.opciones.every((o) => typeof o.sinSuerte === "string")).toBe(
        true,
      );
  });

  test("el validador sigue rechazando una batalla que paga", () => {
    const e = JSON.parse(
      JSON.stringify(contenido.eventos.find((x) => x.id === "CASEROS-1852")),
    ) as Evento;
    const errores = (x: Evento) =>
      validar({
        ...contenido,
        eventos: contenido.eventos.map((y) => (y.id === x.id ? x : y)),
      }).join("\n");
    expect(errores(e)).toBe("");
    e.opciones[0].desenlace = "Mango ve el avance y gana monedas.";
    expect(errores(e)).toContain("una batalla no paga");
  });

  test("las fechas dudosas no inventan un año", () => {
    const sal = contenido.eventos.find((e) => e.id === "AGUAT-1850-69")!;
    // Sin fecha de cese: el tramo llega a las primeras aguas corrientes y no dice más
    expect(sal.rango).toEqual([1850, 1869]);
    expect(sal.anio).toBeNull();
    expect(sal.intro).not.toMatch(/ces[óo]/i);
    for (const e of contenido.eventos.filter(
      (x) => x.decada >= 1850 && x.decada < 1900 && x.tipo === "cotidiano",
    ))
      expect([e.id, e.anio]).toEqual([e.id, null]);
  });

  test("la libreta suma el destino 1850-1899 para los hitos", () => {
    expect(datos.libreta.destinos).toContain("1850-1899");
    expect(datos.libreta.destinos.at(-1)).toBe("Otras");
    const pag = (id: string) =>
      ids1850.flatMap((d) => tramo(d).paginas).find((p) => p.id === id)!;
    expect(pag("CASEROS-1852").destino).toBe("1850-1899");
    expect(pag("TRAN-ELEC-1897").destino).toBe("1850-1899");
    // Las prácticas de tramo van a «Otras», como las de antes de 1580
    expect(pag("SAL-tasajo").destino).toBe("Otras");
  });
});

describe("escena de Buenos Aires 1850-1899 y sus uniones", () => {
  const escena = datos.escenas.find((s) => s.id === "buenos-aires-1850")!;

  test("la escena de 1850 va de 1850 a 1899, pegada a la de 1810 y a la de 1900", () => {
    expect(zona).toEqual([1, 1949]);
    expect(tramoDe(datos, 1849)!.id).toBe("buenos-aires-1810");
    expect(tramoDe(datos, 1850)!.id).toBe("buenos-aires-1850");
    expect(tramoDe(datos, 1899)!.id).toBe("buenos-aires-1850");
    expect(tramoDe(datos, 1900)!.id).toBe("buenos-aires-1900");
    expect(
      datos.manifiesto.escenas.find((s) => s.id === "buenos-aires-1850"),
    ).toMatchObject({ desde: 1850, hasta: 1899 });
    // Cada año de la zona, exactamente una escena (lo valida el build; acá, la cuenta)
    expect(datos.manifiesto.escenas).toHaveLength(18);
  });

  test("el tutorial y el logro «Todos los tramos» se actualizan con la zona", () => {
    const paso = JSON.stringify(datos.tutorial);
    expect(paso).toContain("1949");
    expect(paso).not.toContain("{hasta}");
    const logro = datos.logros.find((l) => l.tipo === "tramos")!;
    expect(logro.meta).toBe(datos.manifiesto.escenas.length);
    expect(logro.condicion).toContain("del año 1 al 1949");
    expect(logro.condicion).toContain(`${logro.meta} tramos`);
  });

  test("los objetos aparecen y se van según el año (hasta, del diseño, es exclusivo)", () => {
    const en = (id: string, anio: number) =>
      vigente(
        escena.objetos.find((o) => o.id === id)!,
        anio,
      );
    expect([en("recova-vieja", 1850), en("recova-vieja", 1883)]).toEqual([
      true,
      true,
    ]);
    expect(en("recova-vieja", 1884)).toBe(false);
    expect([en("farolas-gas", 1853), en("farolas-gas", 1854)]).toEqual([
      false,
      true,
    ]);
    expect([en("tren-del-oeste", 1856), en("tren-del-oeste", 1857)]).toEqual([
      false,
      true,
    ]);
    // El tranvía a caballo cede al eléctrico en 1897
    expect([
      en("tranvia-a-caballo", 1862),
      en("tranvia-a-caballo", 1863),
    ]).toEqual([false, true]);
    expect([
      en("tranvia-a-caballo", 1896),
      en("tranvia-a-caballo", 1897),
    ]).toEqual([true, false]);
    expect([
      en("tranvia-electrico", 1896),
      en("tranvia-electrico", 1897),
    ]).toEqual([false, true]);
    // Las obras del puerto, de 1887 a 1888; el puerto, desde 1889
    expect([en("puerto-obras", 1886), en("puerto-obras", 1887)]).toEqual([
      false,
      true,
    ]);
    expect([en("puerto-obras", 1888), en("puerto-obras", 1889)]).toEqual([
      true,
      false,
    ]);
    expect([en("puerto-madero", 1888), en("puerto-madero", 1899)]).toEqual([
      false,
      true,
    ]);
    expect(en("conventillo", 1870)).toBe(false);
    expect(en("conventillo", 1871)).toBe(true);
  });

  test("todas las capas y objetos de la escena existen en public/", () => {
    for (const c of escena.capas)
      expect([c.png, existsSync(`public/mango/escenas/${c.png}`)]).toEqual([
        c.png,
        true,
      ]);
    for (const o of escena.objetos)
      expect([o.png, existsSync(`public/mango/escenas/${o.png}`)]).toEqual([
        o.png,
        true,
      ]);
    for (const o of escena.objetos)
      expect(["campo", "lejos"]).toContain(o.capa);
  });
});

describe("piezas de 1850-1899", () => {
  const nuevas = contenido.accesorios.filter(
    (a) => a.destino && a.destino[0] >= 1850 && a.destino[0] < 1900,
  );

  test("18 piezas a119 a a136, por canje, con su fecha y sus dibujos", () => {
    expect(nuevas.map((a) => a.id)).toEqual(
      Array.from({ length: 18 }, (_, i) => `a${119 + i}`),
    );
    for (const a of nuevas) {
      // Las de época también se consiguen viajando
      expect(a.vias.filter((v) => v !== "viaje")).toEqual(["canje"]);
      expect(a.evento).toBeNull();
      expect(a.precio).toBe(a.rareza === "epoca" ? 450 : 150);
      expect(a.destino![0]).toBeLessThanOrEqual(a.destino![1]);
      expect(a.destino![1]).toBeLessThanOrEqual(1899);
      expect(existsSync(`public/mango/accesorios/${a.id}-icono.png`)).toBe(
        true,
      );
      expect(
        existsSync(`public/mango/accesorios/${a.id}-frente.png`) ||
          existsSync(`public/mango/accesorios/${a.id}-frente-1.png`),
      ).toBe(true);
    }
    const fecha = (id: string) => nuevas.find((a) => a.id === id)!.destino;
    expect(fecha("a128")).toEqual([1860, 1879]); // miriñaque
    expect(fecha("a129")).toEqual([1870, 1899]); // polisón
    expect(fecha("a130")).toEqual([1857, 1899]); // reloj de bolsillo
    expect(fecha("a120")).toEqual([1880, 1899]); // bombacha (año propuesto)
  });
});
