import { describe, expect, test } from "bun:test";
import { datosPublicos } from "../src/mango/datos";
import { contarDia } from "../src/mango/economia";
import { interpretar, nuevo, type Estado } from "../src/mango/guardado";
import { revisarLogros } from "../src/mango/logros";
import {
  BARRO_SIN_PIEZAS,
  DIARIAS,
  SEMANALES,
  abrirCofre,
  asegurar,
  avanceSemanal,
  masSeguidos,
  cambiar,
  ofrecibles,
  posibles,
  registrar,
  visitar,
} from "../src/mango/misiones";
import { huella, limpiar } from "../src/mango/respaldo/partida";

const datos = datosPublicos();
const todas = datos.accesorios;
const DIA = 86_400_000;
/** Lunes 4/1/2027, mediodía de Buenos Aires */
const LUNES = Date.UTC(2027, 0, 4, 15);
const con = (cambios: Partial<Estado> = {}): Estado => ({
  ...nuevo(),
  tutorial: true,
  personalidad: "turro",
  ...cambios,
});
function semilla(n: number) {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const evento = (anio: number, voz = "turro") =>
  ({ tipo: "evento", anio, voz }) as const;

describe("textos y catálogo", () => {
  test("20 diarias y 8 semanales, con los textos de Borges", () => {
    expect(DIARIAS).toHaveLength(20);
    expect(SEMANALES).toHaveLength(8);
    expect(DIARIAS[0].texto).toBe("Jugá un evento de hoy.");
    expect(SEMANALES[6].texto).toBe("Viajá en el tiempo una vez.");
    expect(ofrecibles(DIARIAS).length).toBeGreaterThanOrEqual(3);
    expect(ofrecibles(SEMANALES).length).toBeGreaterThanOrEqual(1);
  });
});

describe("misiones del día y de la semana", () => {
  test("3 distintas por día, 1 por semana, y no se repiten al recargar", () => {
    const e = con();
    asegurar(e, LUNES, semilla(1));
    const ids = e.misiones.diarias.map((d) => d.id);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids)
      expect(ofrecibles(DIARIAS).map((p) => p.id)).toContain(id);
    expect(e.misiones.semanal?.id).toMatch(/^s/);
    asegurar(e, LUNES + 3_600_000, semilla(2));
    expect(e.misiones.diarias.map((d) => d.id)).toEqual(ids);
    // Al día siguiente, otras; atrasar el reloj no vuelve a sortear
    asegurar(e, LUNES + DIA, semilla(3));
    const dia2 = e.misiones.dia;
    asegurar(e, LUNES, semilla(4));
    expect(e.misiones.dia).toBe(dia2);
  });

  test("diarias: barro y sello, sin monedas, y no se cobran dos veces", () => {
    const e = con({ monedas: 100 });
    asegurar(e, LUNES, semilla(1));
    e.misiones.diarias = [
      { id: "d01", hecha: false, n: 0, base: "turro" },
      { id: "d02", hecha: false, n: 0, base: "turro" },
      { id: "d12", hecha: false, n: 0, base: "turro" },
    ];
    expect(registrar(e, evento(1700), LUNES).map((c) => c.id)).toEqual(["d01"]);
    const segundo = registrar(e, evento(1650), LUNES).map((c) => c.id);
    expect(segundo).toEqual(["d02", "d12"]);
    expect(e).toMatchObject({ sellos: 3, barro: 3, misionesHechas: 3 });
    expect(e.monedas).toBe(100);
    expect(registrar(e, evento(1650), LUNES)).toEqual([]);
    expect(e.sellos).toBe(3);
  });

  test("la de tres días seguidos cuenta los consecutivos, no los marcados", () => {
    expect(masSeguidos([10, 12, 14])).toBe(1);
    expect(masSeguidos([10, 11, 13, 14, 15])).toBe(3);
    expect(masSeguidos([])).toBe(0);
    expect(
      avanceSemanal({ id: "s2", hecha: false, marcas: [10, 12, 14] }),
    ).toEqual([1, 3]);
  });

  test("cada misión se cumple con lo suyo", () => {
    const hace = (id: string, hecho: Parameters<typeof registrar>[1]) => {
      const e = con();
      asegurar(e, LUNES, semilla(1));
      e.misiones.diarias = [{ id, hecha: false, n: 0, base: "turro" }];
      return registrar(e, hecho, LUNES).length === 1;
    };
    expect(hace("d05", evento(1700, "turro"))).toBe(false);
    expect(hace("d05", evento(1700, "cheto"))).toBe(true);
    expect(hace("d13", evento(1650))).toBe(false);
    expect(hace("d13", evento(1750))).toBe(true);
    for (const [id, tipo] of [
      ["d08", "ropero"],
      ["d09", "probar"],
      ["d11", "monedas"],
      ["d17", "frase"],
      ["d18", "toque"],
    ] as const) {
      expect(hace(id, { tipo: "toque" === tipo ? "ropero" : "toque" })).toBe(
        tipo === "toque" ? false : tipo === "ropero" ? false : false,
      );
      expect(hace(id, { tipo })).toBe(true);
    }
  });

  test("cambiar una pendiente: una vez por día, nunca una hecha", () => {
    const e = con();
    asegurar(e, LUNES, semilla(1));
    e.misiones.diarias[0].hecha = true;
    expect(cambiar(e, 0, LUNES, semilla(5))).toBe(false);
    const antes = e.misiones.diarias[1].id;
    expect(cambiar(e, 1, LUNES, semilla(5))).toBe(true);
    expect(e.misiones.diarias[1].id).not.toBe(antes);
    expect(new Set(e.misiones.diarias.map((d) => d.id)).size).toBe(3);
    expect(cambiar(e, 2, LUNES, semilla(6))).toBe(false);
    // Al otro día, otra vez
    asegurar(e, LUNES + DIA, semilla(7));
    expect(cambiar(e, 2, LUNES + DIA, semilla(8))).toBe(true);
  });

  test("antes del tutorial no corre nada", () => {
    const e = con({ tutorial: false });
    expect(registrar(e, evento(1700), LUNES)).toEqual([]);
    expect(e.misiones.dia).toBe(-1);
  });
});

describe("misión semanal y cofres", () => {
  const con1 = (id: string) => {
    const e = con();
    asegurar(e, LUNES, semilla(1));
    e.misiones.semanal = { id, hecha: false, marcas: [] };
    e.misiones.diarias = [];
    return e;
  };

  test("5 de los 7 días: un cofre, una vez por semana", () => {
    const e = con1("s1");
    for (let d = 0; d < 4; d++) {
      expect(
        registrar(e, evento(1700), LUNES + d * DIA).filter(
          (c) => c.tipo === "semanal",
        ),
      ).toEqual([]);
    }
    // Dos eventos el mismo día cuentan una vez
    registrar(e, evento(1700), LUNES + 3 * DIA);
    expect(e.cofres).toEqual([]);
    const fin = registrar(e, evento(1700), LUNES + 4 * DIA);
    expect(fin.map((c) => c.tipo)).toContain("semanal");
    expect(e.cofres).toEqual(["semanal"]);
    expect(e.semanalesHechas).toBe(1);
    expect(
      registrar(e, evento(1700), LUNES + 5 * DIA).filter(
        (c) => c.tipo === "semanal",
      ),
    ).toEqual([]);
    expect(e.cofres).toHaveLength(1);
  });

  test("las otras semanales", () => {
    const e = con1("s4");
    const semanal = (anio: number, f = e) =>
      registrar(f, evento(anio), LUNES).filter((c) => c.tipo === "semanal");
    for (const anio of [1600, 1660, 1720]) expect(semanal(anio)).toEqual([]);
    expect(semanal(1780)).toHaveLength(1);
    for (const [id, tipo] of [
      ["s6", "canje"],
      ["s7", "viaje"],
      ["s8", "conjunto"],
    ] as const) {
      const f = con1(id);
      expect(
        registrar(f, { tipo }, LUNES).filter((c) => c.tipo === "semanal"),
      ).toHaveLength(1);
      expect(f.cofres).toEqual(["semanal"]);
    }
  });

  test("tres días seguidos con las diarias hechas", () => {
    const e = con();
    asegurar(e, LUNES, semilla(1));
    e.misiones.semanal = { id: "s2", hecha: false, marcas: [] };
    let cumplida = false;
    for (const d of [0, 1, 3, 4, 5]) {
      const ahora = LUNES + d * DIA;
      asegurar(e, ahora, semilla(d));
      e.misiones.diarias = [{ id: "d18", hecha: false, n: 0, base: "turro" }];
      cumplida ||= registrar(e, { tipo: "toque" }, ahora).some(
        (c) => c.tipo === "semanal",
      );
    }
    // 0, 1 (seguidos) y 3, 4, 5 (seguidos): el segundo grupo llega a tres
    expect(cumplida).toBe(true);
    expect(e.cofres).toEqual(["semanal"]);
  });

  test("el cofre da una pieza canjeable que no tenés, sin repetir; si no, 10 de barro", () => {
    const e = con({ cofres: ["semanal", "regreso", "semanal"] });
    const azar = semilla(9);
    const vistas = new Set<string>();
    const a = abrirCofre(e, todas, azar)!;
    expect(a.pieza).not.toBeNull();
    const pieza = todas.find((x) => x.id === a.pieza)!;
    expect(pieza.precio).not.toBeNull();
    expect(["comun", "epoca"]).toContain(pieza.rareza);
    vistas.add(pieza.id);
    // El de regreso es solo común
    const b = abrirCofre(e, todas, azar)!;
    expect(todas.find((x) => x.id === b.pieza)!.rareza).toBe("comun");
    expect(e.ropa).toEqual({});
    // Sin nada por darte: barro
    const lleno = con({
      cofres: ["semanal"],
      accesorios: todas.map((x) => x.id),
    });
    expect(abrirCofre(lleno, todas)).toEqual({
      pieza: null,
      barro: BARRO_SIN_PIEZAS,
    });
    expect(lleno.barro).toBe(10);
    expect(abrirCofre(lleno, todas)).toBeNull();
  });

  test("abrir pide el cofre que se mostró: si ya no está, no abre otro", () => {
    const e = con({ cofres: ["semanal", "regreso"] });
    expect(abrirCofre(e, todas, semilla(1), "regreso")).not.toBeNull();
    expect(e.cofres).toEqual(["semanal"]);
    // Otra pestaña lo abrió antes: el semanal queda sin tocar
    expect(abrirCofre(e, todas, semilla(2), "regreso")).toBeNull();
    expect(e.cofres).toEqual(["semanal"]);
    expect(abrirCofre(e, todas, semilla(3))).not.toBeNull();
    expect(e.cofres).toEqual([]);
  });

  test("una confirmación vieja no abre el cofre siguiente del mismo tipo", () => {
    const e = con({ cofres: ["semanal", "semanal"] });
    const visto = e.cofresAbiertos;
    expect(abrirCofre(e, todas, semilla(1), "semanal", visto)).not.toBeNull();
    // La misma confirmación otra vez (otra pestaña o doble clic): no
    expect(abrirCofre(e, todas, semilla(2), "semanal", visto)).toBeNull();
    expect(e.cofres).toEqual(["semanal"]);
    expect(e.cofresAbiertos).toBe(1);
  });

  test("hasta 100 cofres sin perder ninguno al releer", () => {
    const e = con({ cofres: Array(21).fill("semanal") });
    expect(interpretar(JSON.stringify(e)).cofres).toHaveLength(21);
  });

  test("todos los cofres posibles salen de la lista visible", () => {
    const e = con();
    const lista = posibles(e, "semanal", todas);
    expect(lista.length).toBeGreaterThan(30);
    for (const p of lista) expect(p.precio).not.toBeNull();
    expect(
      posibles(e, "regreso", todas).every((p) => p.rareza === "comun"),
    ).toBe(true);
  });
});

describe("regreso y racha en pausa", () => {
  test("después de 3 días o más, un cofre común y la valija la primera vez", () => {
    const e = con();
    expect(visitar(e, LUNES)).toBeNull();
    expect(e.visita).toBeGreaterThan(0);
    expect(visitar(e, LUNES + 2 * DIA)).toBeNull();
    const r = visitar(e, LUNES + 5 * DIA)!;
    // Cuenta desde la última visita (a los 2 días), no desde la primera
    expect(r).toMatchObject({ ausente: 3, primera: true });
    expect(e.cofres).toEqual(["regreso"]);
    expect(e.accesorios).toContain("a100");
    expect(e.ropa).toEqual({});
  });

  test("como mucho uno cada 30 días, y atrasar el reloj no cuenta", () => {
    const e = con();
    visitar(e, LUNES);
    visitar(e, LUNES + 4 * DIA);
    e.cofres = [];
    // Otra ausencia a los pocos días: no hay cofre
    expect(visitar(e, LUNES + 9 * DIA)).toBeNull();
    // Pasados los 30 días, sí, pero sin valija
    visitar(e, LUNES + 20 * DIA);
    const otra = visitar(e, LUNES + 36 * DIA)!;
    expect(otra).toMatchObject({ primera: false });
    expect(e.cofres).toEqual(["regreso"]);
    // Reloj atrasado: no resta ni da
    const antes = e.visita;
    expect(visitar(e, LUNES)).toBeNull();
    expect(e.visita).toBe(antes);
    expect(e.regresos).toBe(2);
  });

  test("volver después de 2 semanas da el logro, haya o no cofre", () => {
    const e = con();
    visitar(e, LUNES);
    visitar(e, LUNES + 14 * DIA);
    expect(e.hitos).toContain("volviste");
    const f = con({ ultimoRegreso: Math.floor((LUNES - 3 * 36e5) / DIA) });
    visitar(f, LUNES);
    visitar(f, LUNES + 14 * DIA);
    // Dentro de los 30 días del último cofre: sin cofre, pero con logro
    expect(f.cofres).toEqual([]);
    expect(f.hitos).toContain("volviste");
  });

  test("faltar no quita nada: ni monedas, ni racha ni piezas", () => {
    const e = con({
      monedas: 500,
      accesorios: ["chambergo"],
      racha: contarDia(null, LUNES),
    });
    e.racha = contarDia(contarDia(e.racha, LUNES + DIA), LUNES + 2 * DIA);
    visitar(e, LUNES);
    visitar(e, LUNES + 60 * DIA);
    expect(e.monedas).toBe(500);
    expect(e.accesorios).toContain("chambergo");
    expect(e.racha).toMatchObject({ dias: 3, paso: 3 });
    expect(contarDia(e.racha, LUNES + 60 * DIA)).toMatchObject({
      dias: 4,
      paso: 4,
    });
  });
});

describe("logros, guardado y respaldo", () => {
  test("cumplidor y semana de misiones ya se consiguen", () => {
    const logros = datos.logros;
    const e = con({ misionesHechas: 20, semanalesHechas: 1 });
    const ids = revisarLogros(e, logros, LUNES, {
      accesorios: todas,
      frases: {},
    }).map((l) => l.id);
    expect(ids).toEqual(
      expect.arrayContaining(["cumplidor", "semana-de-misiones"]),
    );
    expect(e.monedas).toBe(40);
  });

  test("partidas anteriores y datos rotos", () => {
    const e = interpretar(JSON.stringify({ v: 1 }));
    expect(e).toMatchObject({ sellos: 0, cofres: [], visita: 0 });
    expect(e.misiones.diarias).toEqual([]);
    const roto = interpretar(
      JSON.stringify({
        v: 1,
        cofres: ["semanal", "otro", 3, "regreso"],
        misiones: {
          dia: 5,
          diarias: [
            { id: "d01", hecha: true, n: 2 },
            { id: "texto libre largo", hecha: true },
            { id: "d02" },
          ],
          semanal: { id: "s1", marcas: [1, "x", 2.5, 3] },
        },
      }),
    );
    expect(roto.cofres).toEqual(["semanal", "regreso"]);
    expect(roto.misiones.diarias.map((d) => d.id)).toEqual(["d01", "d02"]);
    expect(roto.misiones.semanal?.marcas).toEqual([1, 3]);
  });

  test("a la copia van los materiales, los cofres y las misiones (con su cobro semanal)", () => {
    const e = con({
      sellos: 5,
      barro: 7,
      cofres: ["semanal"],
      misionesHechas: 5,
      semanalesHechas: 1,
      regresos: 1,
    });
    asegurar(e, LUNES, semilla(1));
    e.misiones.semanal = { id: "s6", hecha: true, marcas: [] };
    e.visita = 20_000;
    const antes = huella(e);
    const copia = limpiar(e)!;
    expect(copia).toMatchObject({ sellos: 5, barro: 7, cofres: ["semanal"] });
    // La semanal ya cobrada no se vuelve a cobrar al cargar la copia
    expect(copia.misiones.semanal).toEqual({
      id: "s6",
      hecha: true,
      marcas: [],
    });
    expect(copia.misiones.semana).toBe(e.misiones.semana);
    expect(copia.misiones.diarias).toHaveLength(3);
    const cargada = { ...nuevo(), ...structuredClone(copia) } as Estado;
    asegurar(cargada, LUNES + 2 * DIA, semilla(2));
    expect(cargada.misiones.semanal?.hecha).toBe(true);
    expect(huella(copia)).toBe(antes);
    // La visita y las misiones de hoy también hacen subir la copia: si no,
    // quedaría vieja y al restaurarla daría un cofre de regreso sin ausencia
    e.misiones.diarias[0].hecha = true;
    expect(huella(e)).not.toBe(antes);
    e.misiones.diarias[0].hecha = false;
    e.visita = 20_001;
    expect(huella(e)).not.toBe(antes);
  });
});
