import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { contenido, datosPublicos } from "../src/mango/datos";
import { crearAlmacen, interpretar, nuevo, CLAVE } from "../src/mango/guardado";
import {
  CADA_MS,
  SIN_REPETIR_MS,
  anioDe,
  avanzar,
  jugar,
  pool,
  proximoTurno,
  elegirFrase,
  recorrido,
  reloj,
  sortear,
  type EventoPublico,
} from "../src/mango/logica";
import {
  ECONOMIA,
  bienvenida,
  cobrar,
  contarDia,
  corregirFechas,
  pagarAcumulados,
} from "../src/mango/economia";
import { revisarLogros } from "../src/mango/logros";
import { validar } from "../src/mango/validar";
import { duracion, llegadas, valorEn, type Vuelo } from "../src/mango/premios";
import { existsSync } from "node:fs";

const datos = datosPublicos();
const zona = datos.manifiesto.zona;
const contexto = { accesorios: datos.accesorios, frases: {} };
const T0 = 1_800_000_000_000;

const falso = (
  id: string,
  extra: Partial<EventoPublico> = {},
): EventoPublico => ({
  id,
  decada: 1650,
  rango: null,
  titulo: id,
  intro: id,
  opciones: [],
  accesorio: null,
  marca: null,
  sensible: false,
  sinAzar: false,
  ...extra,
});
// Pool grande: alcanza para no repetir en 2 horas
const muchos = Array.from({ length: 12 }, (_, i) => falso(`e${i}`));

const jugando = () => ({ ...nuevo(), tutorial: true, ultimo: T0 });
const opciones = { eventos: muchos, zona, desde: 1650, hasta: 1650 };

describe("contenido", () => {
  test("es válido", () => expect(validar(contenido)).toEqual([]));

  test("al navegador solo viaja lo publicable y de la zona", () => {
    expect(datos.eventos).toHaveLength(65);
    const ids = datos.eventos.map((e) => e.id);
    // retenidos, descartados, pendientes de imagen y fuera de la zona
    for (const id of ["1650-A", "1650-B", "A-11", "T-5", "1976-A"])
      expect(ids).not.toContain(id);
    const json = JSON.stringify(datos);
    for (const e of contenido.eventos.filter((e) => !e.publicable))
      expect(json).not.toContain(`"id":"${e.id}"`);
  });

  test("lo que perjudica a personas nunca tiene azar", () => {
    const dano =
      "1650-D 1650-F 1650-H A-3 A-4 A-6 A-8 B-3 B-7 T-2 P7-3 R-4".split(" ");
    for (const e of contenido.eventos)
      if (dano.includes(e.id) || e.id.startsWith("1976"))
        expect([e.id, e.sensible, e.publicable && !e.sinAzar]).toEqual([
          e.id,
          true,
          false,
        ]);
  });

  test("cada década jugable tiene alguna historia", () => {
    for (let decada = 1580; decada <= 1790; decada += 10) {
      const anios = Array.from({ length: 10 }, (_, i) => decada + i);
      expect([
        decada,
        anios.some((a) => pool(datos.eventos, a, zona).length > 0),
      ]).toEqual([decada, true]);
    }
  });

  test("cada sprite existe y mide lo que dice la escena", () => {
    for (const escena of contenido.escenas) {
      for (const capa of escena.capas)
        expect(() =>
          readFileSync(`public/mango/escenas/${capa.png}`),
        ).not.toThrow();
      for (const o of escena.objetos) {
        const png = readFileSync(`public/mango/escenas/${o.png}`);
        // ancho y alto están en la cabecera del PNG
        expect([o.id, png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
          o.id,
          o.cuadro[0] * o.cuadros,
          o.cuadro[1],
        ]);
        expect(o.secuencia?.every((n) => n < o.cuadros) ?? true).toBe(true);
      }
    }
  });

  test("un cotidiano no menciona años fuera de su rango", () => {
    // 1650-D narra un período (1650-1680) y sale desde 1661
    for (const e of datos.eventos)
      if (e.rango && e.id !== "1650-D")
        for (const anio of e.intro.match(/\b1[5-8]\d\d\b/g) ?? [])
          expect([
            e.id,
            Number(anio) >= e.rango[0] && Number(anio) <= e.rango[1],
          ]).toEqual([e.id, true]);
    // Un "años 1650" cae dentro del rango, pero fecha todo el evento
    for (const e of datos.eventos)
      if (e.rango) expect(e.intro).not.toMatch(/años 1[5-8]\d\d/);
  });

  test("un accesorio inexistente o una fuente sin enlace rompen el build", () => {
    const roto = structuredClone(contenido);
    const publicado = roto.eventos.find((e) => e.publicable)!;
    publicado.accesorio = "no-existe";
    publicado.fuentes = [];
    expect(validar(roto).join()).toContain("accesorio inexistente");
    expect(validar(roto).join()).toContain("sin fuente");
  });
});

describe("año y pool", () => {
  test("1 peso = 1 año, con tope", () => {
    expect(anioDe(1652.9)).toBe(1652);
    expect(anioDe(4000)).toBe(2500);
  });

  test("histórico solo en su década; cotidiano en su rango; fuera de zona, nada", () => {
    const ids = (anio: number) =>
      pool(datos.eventos, anio, zona).map((e) => e.id);
    expect(ids(1652)).toContain("B-1");
    expect(ids(1662)).not.toContain("B-1");
    expect(ids(1720)).toContain("C8");
    expect(ids(1719)).not.toContain("C8");
    expect(ids(1800)).toEqual([]);
    expect(ids(2112)).toEqual([]);
  });

  test("no repite en 2 horas", () => {
    const vistos = [{ id: "a", t: T0 }];
    const a = [falso("a")];
    expect(sortear(a, vistos, T0 + SIN_REPETIR_MS - 1, () => 0)).toBeNull();
    expect(sortear(a, vistos, T0 + SIN_REPETIR_MS, () => 0)?.id).toBe("a");
  });
});

describe("turnos", () => {
  test("antes de 15 minutos no pasa nada", () => {
    const e = jugando();
    expect(avanzar(e, T0 + CADA_MS - 1, opciones)).toBeNull();
    expect(e.pendiente).toBeNull();
  });

  test("un turno deja un evento pendiente sin acumulados", () => {
    const e = jugando();
    expect(avanzar(e, T0 + CADA_MS, opciones)?.acumulados).toEqual([]);
    expect(e.pendiente).not.toBeNull();
    expect(e.ultimo).toBe(T0 + CADA_MS);
  });

  test("con la página abierta no arma resumen ni pierde el pendiente", () => {
    const e = jugando();
    avanzar(e, T0 + CADA_MS, opciones);
    expect(avanzar(e, T0 + 2 * CADA_MS, opciones)?.acumulados).toEqual([]);
    expect(e.acumulados).toBe(1);
    const queda = e.pendiente;
    // sin eventos para sortear, el que estaba sigue esperando
    avanzar(e, T0 + 3 * CADA_MS, { ...opciones, eventos: [] });
    expect(e.pendiente).toEqual(queda);
  });

  test("el día de los cobros sale de `cobro`, no del reloj de los turnos", () => {
    const e = jugando();
    // El reloj local adelantó un día; la hora confirmada sigue en T0
    avanzar(e, T0 + 3 * CADA_MS + 86_400_000, {
      ...opciones,
      eventos: [falso("uno"), falso("dos"), falso("tres")],
      cobro: T0 + 3 * CADA_MS,
    });
    expect(e.hoy?.dia).toBe(Math.floor((T0 + 3 * CADA_MS) / 86_400_000));
  });

  test("tope de 24 horas y año interpolado", () => {
    const e = jugando();
    const r = avanzar(e, T0 + 500 * CADA_MS + 60_000, {
      ...opciones,
      desde: 1650,
      hasta: 1658,
    })!;
    expect(r.acumulados).toHaveLength(95);
    expect(e.pendiente?.anio).toBe(1658);
    expect(r.acumulados[0].anio).toBe(1650);
    expect(e.ultimo).toBe(T0 + 500 * CADA_MS);
  });

  test("lo acumulado también respeta la regla de 2 horas", () => {
    const e = jugando();
    const r = avanzar(e, T0 + 8 * CADA_MS, {
      ...opciones,
      eventos: [falso("uno")],
    })!;
    // 8 turnos en 2 horas con un solo evento: pasa una vez
    expect(r.acumulados.length + (e.pendiente ? 1 : 0)).toBe(1);
  });

  test("el contador apunta al primer turno que trae algo", () => {
    const uno = [falso("uno")];
    const e = { ultimo: T0, vistos: [{ id: "uno", t: T0 }] };
    expect(proximoTurno(e, uno, T0 + 1)).toBe(T0 + SIN_REPETIR_MS);
    expect(proximoTurno(e, muchos, T0 + 1)).toBe(T0 + CADA_MS);
    expect(proximoTurno(e, [], T0 + 1)).toBeNull();
    expect(reloj(SIN_REPETIR_MS)).toBe("2:00:00");
  });

  test("sin tutorial o con el reloj atrasado no suma", () => {
    const e = { ...jugando(), tutorial: false };
    expect(avanzar(e, T0 + 10 * CADA_MS, opciones)).toBeNull();
    const f = jugando();
    expect(avanzar(f, T0 - CADA_MS, opciones)).toBeNull();
    expect(f.ultimo).toBe(T0);
    avanzar(f, T0 - 200 * CADA_MS, opciones);
    expect(f.ultimo).toBe(T0 - 200 * CADA_MS);
  });

  test("jugar cuenta una sola vez y da el primer sombrero, haya o no suerte", () => {
    const e = jugando();
    avanzar(e, T0 + CADA_MS, opciones);
    const evento = muchos.find((m) => m.id === e.pendiente!.id)!;
    expect(jugar(e, evento, datos.accesorios, () => 0.9, T0)).toEqual({
      suerte: false,
      accesorio: "chambergo",
      monedas: { evento: 0, bono: 20, racha: 0 },
    });
    expect(e.ropa.cabeza).toBe("chambergo");
    expect(jugar(e, evento, datos.accesorios, () => 0)).toBeNull();
    expect(e.jugados).toBe(1);
  });

  test("sensible: no premia; sin azar: no sortea", () => {
    const evento = falso("s", { sensible: true, sinAzar: true });
    const e = { ...jugando(), pendiente: { id: "s", anio: 1650 } };
    expect(jugar(e, evento, datos.accesorios, () => 0)).toEqual({
      suerte: null,
      accesorio: null,
      monedas: { evento: 0, bono: 0, racha: 0 },
    });
    expect(e).toMatchObject({ monedas: 0, jugados: 0, racha: null });
    expect(e.accesorios).toEqual([]);
  });

  test("sin azar que no es sensible no corta los minijuegos del día", () => {
    const futbol = falso("f", { sinAzar: true });
    const e = { ...jugando(), pendiente: { id: "f", anio: 1650 } };
    expect(jugar(e, futbol, datos.accesorios, () => 0)!.suerte).toBeNull();
    expect(e.sensibleDia).toBe(-1);
    const sensible = falso("s", { sensible: true, sinAzar: true });
    const f = { ...jugando(), pendiente: { id: "s", anio: 1650 } };
    jugar(f, sensible, datos.accesorios, () => 0);
    expect(f.sensibleDia).not.toBe(-1);
  });
});

describe("recorrido y reloj", () => {
  test("cerca camina todo; lejos salta; nunca más de 6 s", () => {
    expect(recorrido(1650, 1650)).toEqual([]);
    expect(recorrido(1650, 1670)).toHaveLength(1);
    for (const [a, b] of [
      [1625, 1655],
      [1750, 1600],
    ]) {
      const tramos = recorrido(a, b);
      expect(tramos[0].desde).toBe(a);
      expect(tramos.at(-1)!.hasta).toBe(b);
      expect(tramos.reduce((s, t) => s + t.ms, 0)).toBeLessThanOrEqual(6000);
    }
  });
  test("mm:ss", () => expect(reloj(CADA_MS - 500)).toBe("15:00"));
});

describe("guardado", () => {
  test("copia rota o de otra versión: partida nueva", () => {
    expect(interpretar("{")).toEqual(nuevo());
    expect(interpretar('{"v":2,"tutorial":true}')).toEqual(nuevo());
    expect(interpretar('{"v":1,"casa":"x","puesto":"galera"}')).toEqual(
      nuevo(),
    );
  });

  test("guarda y relee; sin localStorage sigue en memoria", () => {
    const mapa = new Map<string, string>();
    const a = crearAlmacen(() => ({
      getItem: (k) => mapa.get(k) ?? null,
      setItem: (k, v) => void mapa.set(k, v),
    }));
    a.cambiar((e) => (e.casa = "blue"));
    expect(JSON.parse(mapa.get(CLAVE)!).casa).toBe("blue");
    const b = crearAlmacen(() => {
      throw new Error("bloqueado");
    });
    b.cambiar((e) => (e.casa = "cripto"));
    expect(b.leer().casa).toBe("cripto");
    expect(b.persiste()).toBe(false);
  });
});

describe("logros", () => {
  const DIA = 86_400_000;

  test("racha en pausa: faltar no baja nada, al volver sigue en el mismo escalón", () => {
    let r = contarDia(null, T0);
    for (let i = 1; i < 6; i++) r = contarDia(r, T0 + i * DIA);
    expect(r.dias).toBe(6);
    expect(contarDia(r, T0 + 5 * DIA)).toBe(r);
    expect(contarDia(r, T0)).toBe(r); // reloj atrasado
    expect(r.paso).toBe(6);
    expect(contarDia(r, T0 + 7 * DIA)).toMatchObject({ dias: 7, paso: 7 });
    // Faltar un mes no la baja ni la reinicia
    expect(contarDia(r, T0 + 40 * DIA)).toMatchObject({
      dias: 7,
      paso: 7,
      mejor: 7,
    });
  });

  test("se consiguen jugando, una sola vez; lo sensible no cuenta", () => {
    const e = { ...jugando(), pendiente: { id: "s", anio: 1650 } };
    const sensible = { sensible: true, sinAzar: true, marca: "nunca-mas" };
    jugar(e, falso("s", sensible), []);
    expect(revisarLogros(e, datos.logros, T0, contexto)).toEqual([]);
    expect(e.marcas).toEqual(["nunca-mas"]);
    e.pendiente = { id: "a", anio: 1650 };
    jugar(e, falso("a"), []);
    expect(
      revisarLogros(e, datos.logros, T0, contexto).map((l) => l.id),
    ).toEqual(["primer-viaje"]);
    e.pendiente = { id: "b", anio: 1720 };
    jugar(e, falso("b"), []);
    expect(
      revisarLogros(e, datos.logros, T0, contexto).map((l) => l.id),
    ).toEqual(["dos-siglos"]);
  });

  test("todos se pueden cumplir con lo publicado", () => {
    const publicos = datos.eventos.filter((e) => !e.sensible);
    const acarette = publicos.filter((e) => e.id.startsWith("B-"));
    for (const l of datos.logros) {
      if (l.tipo === "historias")
        expect(publicos.length).toBeGreaterThanOrEqual(l.meta);
      if (l.tipo === "acarette")
        expect(acarette.length).toBeGreaterThanOrEqual(l.meta);
    }
  });

  test("la partida guardada conserva logros y marcas", () => {
    const e = { ...nuevo(), logros: ["primer-viaje"], marcas: ["nunca-mas"] };
    expect(interpretar(JSON.stringify(e))).toEqual(e);
  });
});

describe("monedas", () => {
  const DIA = 86_400_000;
  const jugarUno = (e: ReturnType<typeof jugando>, n: number, ahora = T0) => {
    e.pendiente = { id: `m${n}`, anio: 1650 };
    return jugar(e, falso(`m${n}`), [], () => 0, ahora)!.monedas;
  };

  test("8 eventos plenos, después 3, con tope de 160 por día", () => {
    const e = jugando();
    expect(jugarUno(e, 0)).toEqual({ evento: 15, bono: 20, racha: 0 });
    for (let i = 1; i < 8; i++) expect(jugarUno(e, i).evento).toBe(15);
    expect(jugarUno(e, 8)).toEqual({ evento: 3, bono: 0, racha: 0 });
    for (let i = 9; i < 30; i++) jugarUno(e, i);
    expect(e.monedas).toBe(ECONOMIA.topeDiario);
    // al día siguiente se vuelve a abrir, con racha
    expect(jugarUno(e, 40, T0 + DIA)).toEqual({
      evento: 15,
      bono: 20,
      racha: 5,
    });
    // atrasar el reloj no reabre el día ni repite el bono
    expect(jugarUno(e, 41, T0)).toMatchObject({ bono: 0, racha: 0 });
  });

  test("la racha paga por un ciclo de 7 y al faltar queda en pausa", () => {
    const e = jugando();
    const pagos = Array.from(
      { length: 8 },
      (_, i) => jugarUno(e, i, T0 + i * DIA).racha,
    );
    expect(pagos).toEqual([0, 5, 10, 10, 15, 15, 30, 0]);
    expect(e.racha).toMatchObject({ dias: 8, paso: 1, mejor: 8 });
    // Después de faltar un día sigue en el mismo escalón (el 2.º: 5), no baja
    expect(jugarUno(e, 9, T0 + 9 * DIA).racha).toBe(5);
    expect(e.racha).toMatchObject({ dias: 9, paso: 2 });
  });

  test("atrasar el reloj y volver no reabre el tope", () => {
    const e = jugando();
    for (let i = 0; i < 30; i++) jugarUno(e, i, T0);
    jugarUno(e, 30, T0 - 5 * DIA);
    expect(jugarUno(e, 31, T0)).toEqual({ evento: 0, bono: 0, racha: 0 });
  });

  test("reloj adelantado y corregido: con la hora del servidor, mañana se cobra", () => {
    const e = jugando();
    for (let i = 0; i < 30; i++) jugarUno(e, i, T0 + 365 * DIA);
    corregirFechas(e, T0);
    // hoy: sigue sin bono y sin reabrir el tope
    expect(jugarUno(e, 40)).toEqual({ evento: 0, bono: 0, racha: 0 });
    expect(jugarUno(e, 41, T0 + DIA)).toMatchObject({ evento: 15, bono: 20 });
  });

  test("acumulados: 1 cada uno, hasta 32 por día", () => {
    const e = jugando();
    expect(pagarAcumulados(e, 20, T0)).toBe(20);
    expect(pagarAcumulados(e, 95, T0)).toBe(12);
    expect(pagarAcumulados(e, 5, T0 + DIA)).toBe(5);
    const f = jugando();
    const r = avanzar(f, T0 + 96 * CADA_MS, opciones)!;
    expect(r.monedas).toBe(32);
    const g = jugando();
    const sinAzar = muchos.map((m) => ({ ...m, sinAzar: true }));
    expect(
      avanzar(g, T0 + 9 * CADA_MS, { ...opciones, eventos: sinAzar })!.monedas,
    ).toBe(0);
    // Una batalla pendiente tampoco paga como acumulada
    const h = jugando();
    const batallas = muchos.map((m) => ({
      ...m,
      sensible: true,
      azar: "mango" as const,
    }));
    expect(
      avanzar(h, T0 + 9 * CADA_MS, { ...opciones, eventos: batallas })!.monedas,
    ).toBe(0);
  });

  test("bienvenida una sola vez; el saldo no pasa de 3000", () => {
    const e = jugando();
    expect(bienvenida(e)).toBe(100);
    expect(bienvenida(e)).toBe(0);
    e.monedas = 2990;
    expect(cobrar(e, 50, T0, "evento")).toBe(10);
    expect(e.monedas).toBe(3000);
  });

  test("un premio que no entra queda pendiente y se cobra otro día", () => {
    const e = jugando();
    e.hoy = null;
    cobrar(e, 170, T0, "evento");
    e.racha = contarDia(null, T0);
    e.racha.mejor = 3;
    expect(
      revisarLogros(e, datos.logros, T0, contexto).map((l) => l.id),
    ).toEqual(["tres-seguidos"]);
    expect(e).toMatchObject({ monedas: 180, porCobrar: 20 });
    revisarLogros(e, datos.logros, T0 + DIA, contexto);
    expect(e).toMatchObject({ monedas: 200, porCobrar: 0 });
  });

  test("los números coinciden con lo aprobado", () => {
    expect(datos.logros.reduce((s, l) => s + l.monedas, 0)).toBe(1510);
    for (const a of datos.accesorios)
      if (a.precio) expect(Object.values(ECONOMIA.precios)).toContain(a.precio);
  });
});

describe("frases", () => {
  test("8 personalidades con 12 frases y 3 sin suerte", () => {
    const todas = Object.values(datos.frases);
    expect(todas).toHaveLength(8);
    for (const f of todas) {
      expect(f.sinSuerte).toHaveLength(3);
      expect(
        f.volver.length +
          f.evento.length +
          f.desenlace.length +
          f.accesorio.length +
          f.epoca.length,
      ).toBe(12);
    }
  });

  test("sin notas internas: ni corchetes, ni asteriscos, ni comillas sueltas", () => {
    for (const { nombre, ...momentos } of Object.values(datos.frases))
      for (const f of Object.values(momentos).flat())
        expect([nombre, f, /[[\]*"]/.test(f)]).toEqual([nombre, f, false]);
  });

  test("al ganar el sombrero nadie habla de otra prenda de abajo", () => {
    for (const f of Object.values(datos.frases))
      expect(f.accesorio.join(" ")).not.toMatch(/chiripá|zapa/);
  });

  test("1650-D no sale antes de que pase lo que cuenta", () => {
    const ids = (anio: number) =>
      pool(datos.eventos, anio, zona).map((e) => e.id);
    expect(ids(1652)).not.toContain("1650-D");
    expect(ids(1661)).toContain("1650-D");
    expect(ids(1680)).toContain("1650-D");
  });

  test("nunca la misma dos veces seguidas", () => {
    let anterior = "";
    for (let i = 0; i < 50; i++) {
      const f = elegirFrase(["a", "b"], anterior, () => 0);
      expect(f).not.toBe(anterior);
      anterior = f;
    }
    expect(elegirFrase(["sola"], "sola")).toBe("sola");
    expect(elegirFrase([], undefined)).toBe("");
  });
});

describe("premios", () => {
  const vuelo: Vuelo = {
    variante: "evento",
    cantidad: 15,
    desde: [0, 0],
    hasta: [10, 10],
    reducido: false,
  };

  test("el contador sube hasta lo ganado y termina", () => {
    expect(valorEn(0, vuelo)).toBe(0);
    expect(valorEn(llegadas(vuelo)[2], vuelo)).toBeGreaterThan(0);
    expect(valorEn(duracion(vuelo), vuelo)).toBe(15);
    expect(valorEn(0, { ...vuelo, reducido: true })).toBe(15);
    expect(duracion(vuelo)).toBeLessThan(2000);
  });

  test("cada logro tiene sus dos insignias", () => {
    for (const l of datos.logros)
      for (const sufijo of ["", "-bloqueada"])
        expect(
          existsSync(`public/mango/premios/insignias/${l.id}${sufijo}.png`),
        ).toBe(true);
  });
});

describe("guardado entre pestañas", () => {
  test("si otra pestaña guarda a mitad de un cambio, no se pisa", () => {
    const mapa = new Map<string, string>();
    const a = crearAlmacen(() => ({
      getItem: (k) => mapa.get(k) ?? null,
      setItem: (k, v) => void mapa.set(k, v),
    }));
    a.cambiar((e) => (e.monedas = 10));
    let primera = true;
    a.cambiar((e) => {
      e.barro += 1;
      // Otra pestaña guarda justo en medio, una sola vez
      if (primera) {
        primera = false;
        const otra = JSON.parse(mapa.get(CLAVE)!);
        otra.sellos = 7;
        mapa.set(CLAVE, JSON.stringify(otra));
      }
    });
    expect(a.leer()).toMatchObject({ monedas: 10, barro: 1, sellos: 7 });
  });

  test("entre comprobar y escribir no queda nada en el medio", () => {
    const mapa = new Map<string, string>();
    const orden: string[] = [];
    const a = crearAlmacen(() => ({
      getItem: (k) => (orden.push("leer"), mapa.get(k) ?? null),
      setItem: (k, v) => (orden.push("escribir"), void mapa.set(k, v)),
    }));
    a.cambiar((e) => (e.monedas = 5));
    // Lo último antes de escribir es la comprobación, sin lecturas ni trabajo
    expect(orden.slice(-2)).toEqual(["leer", "escribir"]);
  });
});
