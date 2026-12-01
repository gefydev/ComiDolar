import { describe, expect, test } from "bun:test";
import {
  interpretar,
  nuevo,
  sanearPronosticos,
  type Estado,
} from "../src/mango/guardado";
import { SUBTOPE } from "../src/mango/minijuegos";
import { asegurar, registrar } from "../src/mango/misiones";
import { revisarLogros } from "../src/mango/logros";
import { datosPublicos } from "../src/mango/datos";
import { huella, limpiar } from "../src/mango/respaldo/partida";
import { almacenEnMemoria } from "../src/mango/respaldo/almacen";
import { atender, atenderSerie } from "../src/mango/respaldo/servidor";
import { obtenerSerie } from "../src/mango/serie";
import {
  MAXIMO_PENDIENTES,
  PREMIO,
  diasConValorNuevo,
  fechaDe,
  leerSerie,
  pronosticar,
  puedePronosticar,
  resolver,
  veredictoDe,
  type Dia,
} from "../src/mango/subebaja";

/** Martes 1/12/2026 al mediodía de Buenos Aires */
const MARTES = Date.UTC(2026, 11, 1, 15);
const con = (cambios: Partial<Estado> = {}): Estado => ({
  ...nuevo(),
  tutorial: true,
  ...cambios,
});
const dia = (fecha: string, venta: number): Dia => ({ fecha, venta });
const serie = [
  dia("2026-11-26", 1710),
  dia("2026-11-27", 1710.5),
  dia("2026-12-01", 1700),
];

describe("serie con valor nuevo", () => {
  const crudo = [
    { fecha: "2026-11-27", compra: 1690, venta: 1710 },
    { fecha: "2026-11-28", compra: 1690, venta: 1710 },
    { fecha: "2026-11-29", compra: 1690, venta: 1710 },
    { fecha: "2026-11-30", compra: 1690, venta: 1710 },
    { fecha: "2026-12-01", compra: 1660, venta: 1680 },
  ];
  test("los fines de semana y feriados repetidos no cuentan", () => {
    expect(diasConValorNuevo(crudo)).toEqual([
      dia("2026-11-27", 1710),
      dia("2026-12-01", 1680),
    ]);
  });
  test("ignora basura y ordena", () => {
    expect(
      diasConValorNuevo([
        { fecha: "x", venta: 1 },
        { fecha: "2026-12-01", venta: -3 },
        { fecha: "2026-12-02", venta: 20, compra: 19 },
        { fecha: "2026-12-01", venta: 10, compra: 9 },
        null,
      ]),
    ).toEqual([dia("2026-12-01", 10), dia("2026-12-02", 20)]);
  });
  test("lo que llega al juego se valida", () => {
    expect(
      leerSerie([
        { fecha: "2026-12-01", venta: 5 },
        { fecha: "2026-11-30", venta: 6 },
        { fecha: "2026-12-02", venta: "7" },
        { fecha: "2026-12-03", venta: 8 },
      ]),
    ).toEqual([dia("2026-12-01", 5), dia("2026-12-03", 8)]);
    expect(leerSerie("nada")).toEqual([]);
  });
  test("el servidor guarda un minuto y no inventa si falla", async () => {
    let pedidos = 0;
    const falso = (async () => {
      pedidos++;
      return new Response(JSON.stringify([{ fecha: "2026-12-01", venta: 9 }]));
    }) as unknown as typeof fetch;
    expect(await obtenerSerie("blue", falso, 1000)).toEqual([
      dia("2026-12-01", 9),
    ]);
    await obtenerSerie("blue", falso, 30_000);
    expect(pedidos).toBe(1);
    const roto = (async () =>
      new Response("", { status: 500 })) as unknown as typeof fetch;
    // vencida la copia, con la fuente caída devuelve lo último que vio
    expect(await obtenerSerie("blue", roto, 90_000)).toEqual([
      dia("2026-12-01", 9),
    ]);
    expect(await obtenerSerie("cripto", roto, 90_000)).toBeNull();
  });
  test("la confirmación siempre consulta la fuente y nunca usa una copia", async () => {
    let valor = 100;
    const fuente = (async () =>
      new Response(
        JSON.stringify([{ fecha: "2026-12-01", venta: valor }]),
      )) as unknown as typeof fetch;
    const caido = (async () =>
      new Response("", { status: 500 })) as unknown as typeof fetch;
    expect(await obtenerSerie("oficial", fuente, 1000)).toEqual([
      dia("2026-12-01", 100),
    ]);
    valor = 130;
    // dos segundos después la copia sigue siendo la vieja…
    expect(await obtenerSerie("oficial", fuente, 3000)).toEqual([
      dia("2026-12-01", 100),
    ]);
    // …pero la confirmación mira la fuente
    expect(await obtenerSerie("oficial", fuente, 3000, true)).toEqual([
      dia("2026-12-01", 130),
    ]);
    // y si la fuente falla no devuelve la copia
    expect(await obtenerSerie("oficial", caido, 3500, true)).toBeNull();
    expect(await obtenerSerie("oficial", caido, 3500)).toEqual([
      dia("2026-12-01", 130),
    ]);
  });
  test("las confirmaciones frescas tienen tope por IP y dicen cuánto falta", async () => {
    const config = {
      almacen: almacenEnMemoria(),
      sal: "s",
      secreto: "k",
      prefijo: "t",
    };
    const fuente = (async () =>
      new Response(
        JSON.stringify([{ fecha: "2026-12-01", venta: 5 }]),
      )) as unknown as typeof fetch;
    // 10 minutos = 600 s; la ventana empieza en 1.200.000 s y estamos 100 s adentro
    const ahora = (1_200_000 + 100) * 1000;
    const pedido = () =>
      new Request(
        "https://comidolar.com.ar/api/mango/serie?casa=cripto&fresca=1",
        {
          headers: { "x-forwarded-for": "203.0.113.9" },
        },
      );
    let ultimo: Response | null = null;
    for (let i = 0; i < 41; i++)
      ultimo = await atenderSerie(pedido(), config, ahora, fuente);
    expect(ultimo!.status).toBe(429);
    expect(ultimo!.headers.get("retry-after")).toBe("500");
    expect((await atenderSerie(pedido(), config, ahora, fuente)).status).toBe(
      429,
    );
  });
  test("la API no responde antes del lanzamiento ni con casas raras", async () => {
    const url = (c: string) =>
      `https://comidolar.com.ar/api/mango/serie?casa=${c}`;
    expect(
      (await atender("serie", new Request(url("blue")), null)).status,
    ).toBe(503);
    const config = {} as never;
    expect(
      (await atender("serie", new Request(url("otra")), config)).status,
    ).toBe(400);
    expect(
      (
        await atender(
          "serie",
          new Request(url("blue"), { method: "POST" }),
          config,
        )
      ).status,
    ).toBe(405);
  });
});

describe("pronosticar", () => {
  test("una jugada por día válido, entre todas las cotizaciones", () => {
    const e = con();
    expect(pronosticar(e, "blue", serie, "sube", MARTES)).toEqual({
      casa: "blue",
      fecha: "2026-12-01",
      venta: 1700,
      eleccion: "sube",
    });
    expect(e.ultimoPronostico).toBe("2026-12-01");
    // el mismo día válido, ni en la misma ni en otra cotización
    expect(pronosticar(e, "blue", serie, "baja", MARTES)).toBeNull();
    expect(pronosticar(e, "oficial", serie, "baja", MARTES)).toBeNull();
    expect(e.pronosticos).toHaveLength(1);
    // al día válido siguiente, otra vez
    const nueva = [...serie, dia("2026-12-02", 1690)];
    expect(
      pronosticar(e, "blue", nueva, "baja", MARTES + 86_400_000),
    ).not.toBeNull();
  });
  test("no se juega sin valor nuevo ni con la serie atrasada", () => {
    const e = con({ ultimoPronostico: "2026-12-01" });
    expect(puedePronosticar(e, "blue", serie, "2026-12-05")).toBe(false);
    expect(puedePronosticar(con(), "blue", serie, "2026-12-09")).toBe(false);
    expect(puedePronosticar(con(), "blue", serie, "2026-12-08")).toBe(true);
    expect(puedePronosticar(con(), "blue", [], "2026-12-01")).toBe(false);
  });
  test("la fecha sale del servidor, no del equipo", () => {
    expect(fechaDe(Date.UTC(2026, 11, 2, 2, 59))).toBe("2026-12-01");
    expect(fechaDe(Date.UTC(2026, 11, 2, 3, 0))).toBe("2026-12-02");
  });
  test("tras un evento sensible no hay pronóstico", () => {
    const e = con({
      sensibleDia: Math.floor((MARTES - 3 * 3_600_000) / 86_400_000),
    });
    expect(pronosticar(e, "blue", serie, "sube", MARTES)).toBeNull();
  });
  test("no se acumulan más de los permitidos", () => {
    const e = con();
    for (let i = 0; i < MAXIMO_PENDIENTES + 3; i++) {
      const fecha = `2027-01-${String(10 + i).padStart(2, "0")}`;
      pronosticar(
        e,
        "blue",
        [dia(fecha, 100 + i)],
        "sube",
        Date.UTC(2027, 0, 10 + i, 15),
      );
    }
    expect(e.pronosticos).toHaveLength(MAXIMO_PENDIENTES);
  });
});

describe("resolver", () => {
  const p = { casa: "blue", fecha: "2026-12-01", venta: 1700 } as const;
  const siguiente = (venta: number) => [...serie, dia("2026-12-02", venta)];
  test("veredicto según el próximo valor publicado", () => {
    expect(veredictoDe({ ...p, eleccion: "sube" }, serie)).toBeNull();
    expect(
      veredictoDe({ ...p, eleccion: "sube" }, siguiente(1710))?.veredicto,
    ).toBe("acerto");
    expect(
      veredictoDe({ ...p, eleccion: "baja" }, siguiente(1710))?.veredicto,
    ).toBe("erro");
    expect(
      veredictoDe({ ...p, eleccion: "baja" }, siguiente(1690))?.veredicto,
    ).toBe("acerto");
    expect(
      veredictoDe({ ...p, eleccion: "sube" }, siguiente(1700))?.veredicto,
    ).toBe("igual");
  });
  test("acertar da +5 una sola vez y no pierde nada si no", () => {
    const e = con({ monedas: 100 });
    e.pronosticos = [{ ...p, eleccion: "sube" }];
    const manana = MARTES + 86_400_000;
    const [r] = resolver(e, { blue: siguiente(1750) }, manana);
    expect(r).toMatchObject({ veredicto: "acerto", monedas: PREMIO });
    expect(e.monedas).toBe(105);
    expect(e.aciertos).toBe(1);
    expect(e.hoy?.minijuego).toBe(PREMIO);
    expect(e.pronosticos).toEqual([]);
    // otra vez (otra pestaña, otro intento): no hay nada que cobrar
    expect(resolver(e, { blue: siguiente(1750) }, manana)).toEqual([]);
    expect(e.monedas).toBe(105);
    // un error no resta
    e.pronosticos = [{ ...p, eleccion: "baja" }];
    expect(resolver(e, { blue: siguiente(1750) }, manana)[0].monedas).toBe(0);
    expect(e.monedas).toBe(105);
  });
  test("entra en el subtope de minijuegos", () => {
    const manana = MARTES + 86_400_000;
    const e = con();
    e.pronosticos = [{ ...p, eleccion: "sube" }];
    // el día ya tiene casi todo el subtope
    resolver(con(), {}, manana);
    const hoy = (e.hoy = {
      dia: Math.floor((manana - 3 * 3_600_000) / 86_400_000),
      ganado: 0,
      jugados: 0,
      acumulados: 0,
      partidas: 0,
      minijuego: SUBTOPE - 2,
      bonoJuego: false,
      fuentes: {},
    });
    const [r] = resolver(e, { blue: siguiente(1750) }, manana);
    expect(r.monedas).toBe(2);
    expect(hoy.minijuego).toBe(SUBTOPE);
  });
  test("sin serie espera; un pronóstico más viejo que la serie vence", () => {
    const e = con();
    e.pronosticos = [
      { ...p, eleccion: "sube" },
      { casa: "oficial", fecha: "2026-01-02", venta: 10, eleccion: "sube" },
    ];
    expect(resolver(e, { blue: serie, oficial: serie }, MARTES)).toEqual([]);
    expect(e.pronosticos).toHaveLength(1);
    expect(resolver(e, {}, MARTES)).toEqual([]);
    expect(e.pronosticos).toHaveLength(1);
  });
  test("tras un evento sensible no se resuelve ni se paga", () => {
    const manana = MARTES + 86_400_000;
    const e = con({
      sensibleDia: Math.floor((manana - 3 * 3_600_000) / 86_400_000),
    });
    e.pronosticos = [{ ...p, eleccion: "sube" }];
    expect(resolver(e, { blue: siguiente(1750) }, manana)).toEqual([]);
    expect(e.monedas).toBe(0);
    expect(e.pronosticos).toHaveLength(1);
  });
});

describe("guardado, copia, misión y logro", () => {
  test("se guarda, se valida y viaja en la huella de la copia", () => {
    const e = con();
    pronosticar(e, "blue", serie, "sube", MARTES);
    const ida = interpretar(JSON.stringify(e));
    expect(ida?.pronosticos).toEqual(e.pronosticos);
    expect(ida?.ultimoPronostico).toBe("2026-12-01");
    const sucio = interpretar(
      JSON.stringify({
        ...e,
        pronosticos: [
          { casa: "marte", fecha: "2026-12-01", venta: 1, eleccion: "sube" },
          { casa: "blue", fecha: "hoy", venta: 1, eleccion: "sube" },
          { casa: "blue", fecha: "2026-12-01", venta: 1, eleccion: "quizás" },
          {
            casa: "blue",
            fecha: "2026-12-01",
            venta: 5,
            eleccion: "baja",
            extra: 1,
          },
        ],
        ultimoPronostico: 7,
        aciertos: -3,
      }),
    );
    expect(sucio?.pronosticos).toEqual([
      { casa: "blue", fecha: "2026-12-01", venta: 5, eleccion: "baja" },
    ]);
    expect(sucio?.ultimoPronostico).toBe("");
    const antes = con();
    const despues = con();
    pronosticar(despues, "blue", serie, "sube", MARTES);
    expect(huella(despues)).not.toBe(huella(antes));
  });
  test("la misión de hoy se cumple con el pronóstico", () => {
    const e = con();
    asegurar(e, MARTES);
    const antes = e.misiones;
    expect(antes).toBeTruthy();
    // la plantilla d14 ya no es "pronto"
    const ids = new Set<string>();
    for (let dia = 0; dia < 60; dia++) {
      const t = con();
      asegurar(t, MARTES + dia * 86_400_000);
      for (const d of t.misiones.diarias) ids.add(d.id);
    }
    expect(ids.has("d14")).toBe(true);
    for (let dia = 0; dia < 60; dia++) {
      const t = con();
      const ahora = MARTES + dia * 86_400_000;
      asegurar(t, ahora);
      if (!t.misiones.diarias.some((d) => d.id === "d14")) continue;
      registrar(t, { tipo: "pronostico" }, ahora);
      expect(t.misiones.diarias.find((d) => d.id === "d14")?.hecha).toBe(true);
      return;
    }
  });
  test("Buen ojo: cinco aciertos", () => {
    const e = con({ aciertos: 4 });
    const ctx = {
      accesorios: datosPublicos().accesorios,
      frases: {},
      real: MARTES,
    };
    const logros = datosPublicos().logros;
    expect(
      revisarLogros(e, logros, MARTES, ctx).map((l) => l.id),
    ).not.toContain("buen-ojo");
    e.aciertos = 5;
    expect(revisarLogros(e, logros, MARTES, ctx).map((l) => l.id)).toContain(
      "buen-ojo",
    );
  });

  test("una copia con repetidos o datos raros no cobra dos veces", () => {
    const uno = {
      casa: "blue",
      fecha: "2026-12-01",
      venta: 1680,
      eleccion: "sube",
    };
    expect(
      sanearPronosticos([uno, { ...uno }, { ...uno, casa: "oficial" }]),
    ).toEqual([uno]);
    expect(
      sanearPronosticos([
        { ...uno, casa: ["blue"] },
        { ...uno, fecha: "2026-02-31" },
        { ...uno, venta: Infinity },
      ]),
    ).toEqual([]);
    const e = con({ monedas: 0 });
    e.pronosticos = [{ ...uno }, { ...uno }] as Estado["pronosticos"];
    // aun si llegara repetido al juego, paga una sola vez
    const manana = MARTES + 86_400_000;
    const r = resolver(
      e,
      { blue: [...serie, dia("2026-12-02", 1700)] },
      manana,
    );
    expect(r).toHaveLength(1);
    expect(e.monedas).toBe(PREMIO);
    expect(e.aciertos).toBe(1);
    // el saneado de la copia y la carga también descartan repetidos
    const bruto = JSON.parse(
      JSON.stringify({ ...con(), pronosticos: [uno, uno], aciertos: 3.5 }),
    );
    expect(interpretar(JSON.stringify(bruto)).pronosticos).toHaveLength(1);
    expect(interpretar(JSON.stringify(bruto)).aciertos).toBe(0);
    expect(
      limpiar({ ...con(), pronosticos: [uno, uno] } as Estado).pronosticos,
    ).toHaveLength(1);
  });
  test("el cierre que habilita la jugada ya tiene que existir", () => {
    const e = con();
    const futuro = [...serie, dia("2026-12-05", 1)];
    expect(pronosticar(e, "blue", futuro, "sube", MARTES)).toBeNull();
    expect(e.pronosticos).toEqual([]);
  });
});
