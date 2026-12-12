import { describe, expect, test } from "bun:test";
import {
  contenido,
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";
import { vigente } from "../src/mango/escena";
import { jugar, pool, sortear } from "../src/mango/logica";
import { nuevo } from "../src/mango/guardado";
import { crearTramos, tramosDe } from "../src/mango/tramos";
import type { ContenidoTramo, Datos, Evento } from "../src/mango/tipos";
import { validar } from "../src/mango/validar";

const datos = datosPublicos();
const antes = idsDeTramos().filter((id) => Number(id) <= 1500);
const tramo = (id: string) => contenidoDeTramo(id)!;
const todos = antes.flatMap((id) => tramo(id).eventos);
const zona = datos.manifiesto.zona;
const lejos = [
  ...datos.eventos,
  ...idsDeTramos().flatMap((i) => tramo(i).eventos),
];
const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const idsDe = (anio: number) => pool(lejos, anio, zona).map((e) => e.id);

describe("1–1579: la historia viene por tramos", () => {
  test("165 historias publicadas, ninguna en la página, y la zona arranca en el año 1", () => {
    expect(zona).toEqual([1, 2000]);
    expect(datos.eventos.every((e) => e.decada >= 1580)).toBe(true);
    expect(todos).toHaveLength(165);
    expect(new Set(todos.map((e) => e.id)).size).toBe(165);
    expect(
      contenido.eventos.filter(
        (e) => e.decada < 1580 && e.id !== "1517" && !e.publicable,
      ),
    ).toEqual([]);
    expect(JSON.stringify(todos)).not.toContain('fuentes":[]');
  });

  test("los tramos son por siglo, con el alcance de sus años", () => {
    expect(antes).toEqual([
      "0",
      "200",
      "300",
      "400",
      "500",
      "600",
      "700",
      "800",
      "900",
      "1000",
      "1100",
      "1200",
      "1300",
      "1400",
      "1500",
    ]);
    const alcance = (id: string) => datos.tramos.find((t) => t.id === id)!;
    // Roma dura cuatro siglos: el tramo "0" cubre del 1 al 400
    expect(alcance("0").alcance).toEqual([1, 400]);
    expect(alcance("1500").alcance).toEqual([1501, 1579]);
    for (const t of datos.tramos)
      expect(t.url).toMatch(new RegExp(`^/mango/tramos/${t.id}\\.json\\?v=`));
    // Cada tramo trae la página de libreta de cada una de sus historias
    for (const id of antes)
      expect(
        tramo(id)
          .paginas.map((p) => p.id)
          .sort(),
      ).toEqual(
        tramo(id)
          .eventos.map((e) => e.id)
          .sort(),
      );
  });

  test("todos los años de 1 a 1579 tienen al menos una historia", () => {
    for (let a = 1; a <= 1579; a++)
      expect([a, idsDe(a).length > 0]).toEqual([a, true]);
  });

  test("las fichas de tramo valen para todo su rango y los hitos solo para su año", () => {
    expect(idsDe(14)).toContain("ROM-14");
    expect(idsDe(14)).toContain("ROM-agua");
    expect(idsDe(15)).not.toContain("ROM-14");
    expect(idsDe(400)).toContain("ROM-agua");
    expect(idsDe(401)).not.toContain("ROM-agua");
    expect(idsDe(401)).toContain("RAV-almacen");
    // Una ficha que empieza en el siglo siguiente
    expect(idsDe(1262)).toContain("AM-FRED");
    expect(idsDe(1421)).toContain("AM-FRED");
    expect(idsDe(1422)).not.toContain("AM-FRED");
    // 1517–1579: Paraná y Asunción
    expect(idsDe(1527)).toContain("SANC-1527");
    expect(idsDe(1528)).not.toContain("SANC-1527");
    expect(idsDe(1537)).toContain("ASU-1537");
    // El hito con año exacto va con el rango [año, año] y su año
    const hito = todos.find((e) => e.id === "ROM-79")!;
    expect(hito.rango).toEqual([79, 79]);
    expect(hito.decada).toBe(70);
  });

  test("«Mientras tanto, en el Río de la Plata» abre las escenas arqueológicas", () => {
    const am = todos.filter(
      (e) => e.id.startsWith("AM-") && e.id !== "AM-1516",
    );
    expect(am.length).toBeGreaterThanOrEqual(6);
    for (const e of am)
      expect(e.intro).toMatch(
        /^Mientras tanto, en el (Río de la Plata|noroeste)\. /,
      );
    expect(idsDe(700)).toContain("AM-GUI1");
  });

  test("los sensibles son sin azar, sin batallas ni azar de Mango", () => {
    const sensibles = todos.filter((e) => e.sensible);
    expect(sensibles).toHaveLength(13);
    expect(sensibles.every((e) => e.sinAzar && !e.azar)).toBe(true);
    expect(todos.filter((e) => e.azar)).toEqual([]);
    expect(idsDe(1516)).toEqual(["AM-1516"]);
    const evento = todos.find((e) => e.id === "AM-1516")!;
    const hoy = Date.UTC(2027, 0, 5, 15);
    const e = {
      ...nuevo(),
      tutorial: true,
      ultimo: hoy,
      pendiente: { id: evento.id, anio: 1516 },
    };
    const j = jugar(e, evento, datos.accesorios, () => 0, hoy);
    expect(j!.monedas).toEqual({ evento: 0, bono: 0, racha: 0 });
    expect(e.monedas).toBe(0);
  });

  test("no repiten dentro de las 2 horas", () => {
    const candidatos = pool(lejos, 1520, zona);
    expect(candidatos.length).toBeGreaterThan(2);
    const t0 = Date.UTC(2027, 0, 5, 15);
    const vistos: { id: string; t: number }[] = [];
    // Un turno cada 15 minutos: salen todas distintas hasta agotarlas
    for (let i = 0; i < candidatos.length; i++) {
      const t = t0 + i * 15 * 60_000;
      const e = sortear(candidatos, vistos, t, () => 0)!;
      expect(vistos.some((v) => v.id === e.id)).toBe(false);
      vistos.push({ id: e.id, t });
    }
    expect(
      sortear(
        candidatos,
        vistos,
        t0 + candidatos.length * 15 * 60_000,
        () => 0,
      ),
    ).toBeNull();
    expect(
      sortear(candidatos, vistos, t0 + 2 * 60 * 60_000 + 1, () => 0),
    ).not.toBeNull();
  });
});

describe("1–1579: escenas y libreta", () => {
  test("hay una escena por año y cada ciudad cae donde la ficha la pone", () => {
    const de = (a: number) =>
      datos.manifiesto.escenas.find((s) => a >= s.desde && a <= s.hasta)!.id;
    expect(
      [
        1, 329, 330, 399, 400, 700, 701, 900, 901, 1000, 1001, 1100, 1101, 1200,
      ].map(de),
    ).toEqual([
      "roma-imperial",
      "roma-imperial",
      "constantinopla-330",
      "constantinopla-330",
      "ravena-425",
      "ravena-425",
      "aquisgran-800",
      "aquisgran-800",
      "cordoba-califal-950",
      "cordoba-califal-950",
      "toledo-1075",
      "toledo-1075",
      "paris-1163",
      "paris-1163",
    ]);
    expect(
      [
        1201, 1300, 1301, 1400, 1401, 1500, 1501, 1509, 1510, 1511, 1514, 1516,
        1517, 1579, 1580,
      ].map(de),
    ).toEqual([
      "ruan-1250",
      "ruan-1250",
      "paris-1348",
      "paris-1348",
      "florencia-1450",
      "florencia-1450",
      "sevilla-1503",
      "sevilla-1503",
      "sanlucar-1510",
      "sanlucar-1510",
      "sanlucar-1510",
      "sanlucar-1510",
      "rio-plata-antes-1580",
      "rio-plata-antes-1580",
      "pampa-1650",
    ]);
    for (const s of datos.manifiesto.escenas)
      expect(datos.escenas.some((x) => x.id === s.id)).toBe(true);
  });

  test("los objetos con año se ven en su época: Notre-Dame en obra y luego el coro", () => {
    const paris = datos.escenas.find((s) => s.id === "paris-1163")!;
    const visibles = (a: number) =>
      paris.objetos.filter((o) => vigente(o, a)).map((o) => o.id);
    expect(visibles(1110)).toEqual([]);
    expect(visibles(1140)).toEqual(["mercado-champeaux"]);
    expect(visibles(1170)).toEqual(["notre-dame-obra", "mercado-champeaux"]);
    expect(visibles(1182)).toEqual(["notre-dame-coro", "mercado-champeaux"]);
    const ravena = datos.escenas.find((s) => s.id === "ravena-425")!;
    expect(ravena.objetos.filter((o) => vigente(o, 450))).toHaveLength(1);
    expect(ravena.objetos.filter((o) => vigente(o, 600))).toHaveLength(3);
  });

  test("la libreta suma destinos antiguos y ubica cada página por su primer año", () => {
    expect(datos.libreta.destinos.slice(0, 8)).toEqual([
      "1-400",
      "401-700",
      "701-900",
      "901-1100",
      "1101-1400",
      "1401-1516",
      "1517-1579",
      "1580-1649",
    ]);
    const paginas = antes.flatMap((id) => tramo(id).paginas);
    const destino = (id: string) => paginas.find((p) => p.id === id)!.destino;
    expect(destino("ROM-agua")).toBe("1-400");
    expect(destino("RAV-almacen")).toBe("401-700");
    expect(destino("PAR-puente")).toBe("1101-1400");
    expect(destino("FLO-1471")).toBe("1401-1516");
    expect(destino("SANC-1527")).toBe("1517-1579");
    expect(paginas.some((p) => p.destino === "Otras")).toBe(false);
  });

  test("las páginas quedan en orden aunque los tramos lleguen al revés", async () => {
    const orden = async (ids: string[]) => {
      const d: Datos = copia(datos);
      const t = crearTramos(d, async (url) => {
        const id = /tramos\/(\d+)/.exec(url)![1];
        return copia(tramo(id)) as ContenidoTramo;
      });
      for (const id of ids)
        await t.cargar(...datos.tramos.find((x) => x.id === id)!.alcance);
      return d.libreta.paginas.map((p) => p.id);
    };
    const normal = await orden(["0", "1100", "1500"]);
    const alReves = await orden(["1500", "1100", "0"]);
    expect(alReves).toEqual(normal);
    expect(normal.indexOf("ROM-agua")).toBeLessThan(
      normal.indexOf("PAR-puente"),
    );
    expect(normal.indexOf("PAR-puente")).toBeLessThan(
      normal.indexOf("SANC-1527"),
    );
  });

  test("un tramo largo se baja desde cualquiera de sus años", () => {
    expect(tramosDe(datos.tramos, 350, 350).map((t) => t.id)).toEqual([
      "0",
      "300",
    ]);
    expect(tramosDe(datos.tramos, 1580, 1799)).toEqual([]);
    expect(tramosDe(datos.tramos, 1579, 1580).map((t) => t.id)).toEqual([
      "1500",
    ]);
  });
});

describe("1–1579: el validador", () => {
  const errores = (e: Evento) =>
    validar({
      ...contenido,
      eventos: contenido.eventos.map((x) => (x.id === e.id ? e : x)),
    }).join("\n");
  const ejemplo = () =>
    copia(contenido.eventos.find((e) => e.id === "ROM-79")) as Evento;

  test("el año tiene que caer en el rango y la década es la del inicio", () => {
    expect(errores(ejemplo())).toBe("");
    const fuera = ejemplo();
    fuera.rango = [80, 80];
    expect(errores(fuera)).toContain("el año queda fuera del rango");
    const decada = ejemplo();
    decada.decada = 80;
    expect(errores(decada)).toContain("la década no es la del inicio");
  });

  test("cada año tiene exactamente una escena", () => {
    const rota = copia(contenido);
    rota.manifiesto.escenas = rota.manifiesto.escenas.filter(
      (s) => s.id !== "toledo-1075",
    );
    expect(validar(rota).join("\n")).toContain(
      "año 1001: tiene que tener exactamente una escena",
    );
  });
});

describe("«Mientras tanto»: fondo propio", () => {
  test("las 6 fichas AM- llevan su escena y ninguna otra la lleva", () => {
    const con = todos.filter((e) => e.escena);
    expect(con.map((e) => e.id).sort()).toEqual([
      "AM-ARB",
      "AM-CERR",
      "AM-FRED",
      "AM-FRED-T",
      "AM-GUI1",
      "AM-TAMBO",
    ]);
    // El noroeste tiene su propio fondo: el valle Calchaquí
    expect(Object.fromEntries(con.map((e) => [e.id, e.escena]))).toMatchObject({
      "AM-TAMBO": "valle-calchaqui-tambo",
      "AM-GUI1": "rio-plata-antes-1580",
      "AM-FRED": "rio-plata-antes-1580",
    });
    expect(datos.manifiesto.fondos.map((f) => f.id)).toEqual([
      "rio-plata-antes-1580",
      "valle-calchaqui-tambo",
      "plaza-de-mayo-madres",
      "malvinas-homenaje",
      "juicio-a-las-juntas",
    ]);
    for (const f of datos.manifiesto.fondos)
      expect(datos.escenas.some((s) => s.id === f.id)).toBe(true);
    // El tambo, entre 1470 y 1515 (el dominio inca empieza entre 1470 y 1480)
    const tambo = todos.find((e) => e.id === "AM-TAMBO")!;
    expect(tambo.rango).toEqual([1470, 1515]);
    expect(tambo.intro).toContain("entre el año 1470 y el 1515");
    expect(idsDe(1469)).not.toContain("AM-TAMBO");
    expect(idsDe(1470)).toContain("AM-TAMBO");
    // El tramo lo publica en la ficha pública
    expect(tramo("1200").eventos.find((e) => e.id === "AM-FRED")!.escena).toBe(
      "rio-plata-antes-1580",
    );
  });

  test("el validador rechaza una escena que no existe", () => {
    const e = copia(
      contenido.eventos.find((x) => x.id === "AM-GUI1"),
    ) as Evento;
    expect(
      validar({
        ...contenido,
        eventos: contenido.eventos.map((x) => (x.id === e.id ? e : x)),
      }).join(""),
    ).toBe("");
    e.escena = "no-existe";
    expect(
      validar({
        ...contenido,
        eventos: contenido.eventos.map((x) => (x.id === e.id ? e : x)),
      }).join(""),
    ).toContain("la escena no-existe no existe");
  });
});
