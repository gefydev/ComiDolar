import { describe, expect, test } from "bun:test";
import { diaDe } from "../src/mango/economia";
import {
  almacenEnMemoria,
  type Configurado,
} from "../src/mango/respaldo/almacen";
import {
  MAX_SIN_ABRIR,
  elegirAviso,
  endpointValido,
  sanearSuscripcion,
  type Suscripcion,
} from "../src/mango/avisos/reglas";
import {
  atenderAvisos,
  clavesDe,
  enviarPush,
  type Enviar,
} from "../src/mango/avisos/servidor";

const SITIO = "https://comidolar.com.ar";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";
const ENV = {
  MANGO_VAPID_PUBLICA: "pub",
  MANGO_VAPID_PRIVADA: "priv",
  MANGO_VAPID_CONTACTO: "mailto:avisos@example.com",
  CRON_SECRET: "cron-secreto",
};
// Hora de Buenos Aires (UTC-3) de un día
const ba = (anio: number, mes: number, dia: number, hora = 12) =>
  Date.UTC(anio, mes - 1, dia, hora + 3);

const sub = (cambios: Partial<Suscripcion> = {}): Suscripcion => ({
  endpoint: ENDPOINT,
  keys: { p256dh: "pp", auth: "aa" },
  tipos: ["efemeride", "dolar", "vivio", "racha"],
  visita: 0,
  esperando: [],
  racha: 0,
  ultimoEnvio: -1,
  sinAbrir: 0,
  pruebas: { dia: -1, n: 0 },
  rev: 1,
  ...cambios,
});

describe("reglas de los avisos", () => {
  test("nunca de 22 a 9", () => {
    const s = sub({ visita: diaDe(ba(2026, 7, 20)) - 5 });
    expect(elegirAviso(s, ba(2026, 7, 20, 8))).toBeNull();
    expect(elegirAviso(s, ba(2026, 7, 20, 9))?.tipo).toBe("vivio");
    expect(elegirAviso(s, ba(2026, 7, 20, 21))?.tipo).toBe("vivio");
    expect(elegirAviso(s, ba(2026, 7, 20, 22))).toBeNull();
  });

  test("uno por día, y ninguno si ya jugó hoy o se cortó tras 3 sin abrir", () => {
    const ahora = ba(2026, 7, 20);
    const hoy = diaDe(ahora);
    expect(
      elegirAviso(sub({ visita: hoy - 5, ultimoEnvio: hoy }), ahora),
    ).toBeNull();
    expect(elegirAviso(sub({ visita: hoy }), ahora)).toBeNull();
    expect(
      elegirAviso(sub({ visita: hoy - 5, sinAbrir: MAX_SIN_ABRIR }), ahora),
    ).toBeNull();
    expect(
      elegirAviso(sub({ visita: hoy - 5, sinAbrir: MAX_SIN_ABRIR - 1 }), ahora),
    ).not.toBeNull();
  });

  test("cada tipo solo si lo pidió", () => {
    const ahora = ba(2026, 7, 20);
    const hoy = diaDe(ahora);
    expect(
      elegirAviso(sub({ visita: hoy - 5, tipos: ["dolar"] }), ahora),
    ).toBeNull();
    expect(
      elegirAviso(sub({ visita: hoy - 5, tipos: ["dolar"] }), ahora, true)
        ?.cuerpo,
    ).toBe("Ya se sabe si el dólar subió.");
  });

  test("el aviso del dólar lo decide el valor publicado, no el calendario", () => {
    // Lunes feriado sin valor nuevo: no hay nada que avisar
    const lunes = ba(2026, 5, 25);
    const s = sub({ tipos: ["dolar"], visita: diaDe(lunes) - 3 });
    expect(elegirAviso(s, lunes, false)).toBeNull();
    expect(elegirAviso(s, lunes, true)?.tipo).toBe("dolar");
    // Un sábado con valor ya publicado sí avisa
    const sabado = ba(2026, 7, 18);
    expect(
      elegirAviso(
        sub({ tipos: ["dolar"], visita: diaDe(sabado) - 3 }),
        sabado,
        true,
      )?.tipo,
    ).toBe("dolar");
  });

  test("efeméride el día 0; la racha solo si vino ayer y es a pedido", () => {
    // 25 de mayo de 2026 es el día 0 de la Primera Junta
    const mayo = ba(2026, 5, 25);
    expect(elegirAviso(sub({ visita: diaDe(mayo) - 1 }), mayo)?.cuerpo).toBe(
      "Hoy: Primera Junta.",
    );
    // Al día siguiente ya no es el día 0
    const dia1 = ba(2026, 5, 26);
    expect(
      elegirAviso(sub({ visita: diaDe(dia1) - 1, tipos: ["efemeride"] }), dia1),
    ).toBeNull();
    const ahora = ba(2026, 7, 20);
    const hoy = diaDe(ahora);
    expect(
      elegirAviso(sub({ visita: hoy - 1, racha: 5, tipos: ["racha"] }), ahora)
        ?.cuerpo,
    ).toBe("Tu racha sigue ahí. ¿Pasás hoy?");
    expect(
      elegirAviso(sub({ visita: hoy - 2, racha: 5, tipos: ["racha"] }), ahora),
    ).toBeNull();
    expect(
      elegirAviso(sub({ visita: hoy - 1, racha: 2, tipos: ["racha"] }), ahora),
    ).toBeNull();
  });

  test("en fechas sensibles no hay ningún aviso", () => {
    const ahora = ba(2026, 3, 24);
    expect(elegirAviso(sub({ visita: diaDe(ahora) - 9 }), ahora)).toBeNull();
  });

  test("solo servicios de push conocidos y datos saneados", () => {
    expect(endpointValido(ENDPOINT)).toBe(true);
    expect(
      endpointValido("https://updates.push.services.mozilla.com/wpush/v2/x"),
    ).toBe(true);
    expect(endpointValido("https://web.push.apple.com/abc")).toBe(true);
    expect(endpointValido("http://fcm.googleapis.com/x")).toBe(false);
    expect(endpointValido("https://169.254.169.254/latest")).toBe(false);
    expect(endpointValido("https://fcm.googleapis.com.evil.com/x")).toBe(false);
    expect(endpointValido("https://user:pw@fcm.googleapis.com/x")).toBe(false);
    expect(endpointValido("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(
      sanearSuscripcion({
        sub: { endpoint: ENDPOINT, keys: { p256dh: "a_b-c", auth: "x y" } },
      }),
    ).toBeNull();
    const ok = sanearSuscripcion({
      sub: { endpoint: ENDPOINT, keys: { p256dh: "a_b-c", auth: "xy" } },
      tipos: ["dolar", "otro", "dolar"],
      visita: -4,
      esperando: [
        { casa: "blue", fecha: "2026-07-17" },
        { casa: "blue", fecha: "2026-07-17" },
        { casa: "otra", fecha: "2026-07-17" },
        { casa: "blue", fecha: "2026-02-31" },
      ],
      racha: "9",
    })!;
    expect(ok.tipos).toEqual(["dolar"]);
    expect(ok.visita).toBe(0);
    expect(ok.esperando).toEqual([{ casa: "blue", fecha: "2026-07-17" }]);
    expect(ok.racha).toBe(0);
  });
});

function montaje() {
  const config: Configurado = {
    almacen: almacenEnMemoria(),
    sal: "x",
    secreto: "y",
    prefijo: "mango",
  };
  const mandados: { endpoint: string; cuerpo: string }[] = [];
  let resultado: "ok" | "vencida" | "error" = "ok";
  let serie: { fecha: string; venta: number }[] | null = null;
  let demora: Promise<void> | null = null;
  const enviar: Enviar = async (s, aviso) => {
    mandados.push({ endpoint: s.endpoint, cuerpo: aviso.cuerpo });
    await demora;
    return resultado;
  };
  const pedir = (
    accion: string,
    cuerpo?: object,
    ahora = ba(2026, 7, 20),
    extra: Record<string, string> = {},
    env = ENV,
  ) =>
    atenderAvisos(
      accion,
      new Request(`${SITIO}/api/mango/avisos/${accion}`, {
        method: cuerpo ? "POST" : "GET",
        headers: {
          "content-type": "application/json",
          origin: SITIO,
          host: "comidolar.com.ar",
          ...extra,
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      }),
      config,
      env,
      ahora,
      enviar,
      async () => serie,
    );
  return {
    serie: (v: { fecha: string; venta: number }[] | null) => (serie = v),
    demorar: (p: Promise<void>) => (demora = p),
    config,
    mandados,
    pedir,
    falla: (r: "ok" | "vencida" | "error") => (resultado = r),
  };
}
const cuerpoSub = (extra: object = {}) => ({
  alta: true,
  sub: { endpoint: ENDPOINT, keys: { p256dh: "pp", auth: "aa" } },
  tipos: ["vivio"],
  visita: diaDe(ba(2026, 7, 20)) - 4,
  esperando: [],
  racha: 0,
  ...extra,
});

describe("API de avisos", () => {
  test("sin las variables de VAPID no hay avisos", async () => {
    const m = montaje();
    expect(clavesDe({})).toBeNull();
    expect(clavesDe({ ...ENV, MANGO_VAPID_CONTACTO: "pepe" })).toBeNull();
    const r = await m.pedir(
      "clave",
      undefined,
      undefined,
      {},
      {} as typeof ENV,
    );
    expect((await r.json()).disponible).toBe(false);
    const s = await m.pedir(
      "suscribir",
      cuerpoSub(),
      undefined,
      {},
      {} as typeof ENV,
    );
    expect(s.status).toBe(503);
    expect((await (await m.pedir("clave")).json()).publica).toBe("pub");
  });

  test("suscribir, mandar un solo aviso por día y contar los que no se abren", async () => {
    const m = montaje();
    expect((await m.pedir("suscribir", cuerpoSub())).status).toBe(200);
    const cron = { authorization: "Bearer cron-secreto" };
    const uno = await (
      await m.pedir("enviar", undefined, ba(2026, 7, 20), cron)
    ).json();
    expect(uno.enviadas).toBe(1);
    expect(m.mandados[0].cuerpo).toBe("Mango vivió algo mientras no estabas.");
    // El mismo día no se repite
    const dos = await (
      await m.pedir("enviar", undefined, ba(2026, 7, 20), cron)
    ).json();
    expect(dos.enviadas).toBe(0);
    // Tres seguidos sin abrir: se cortan
    await m.pedir("enviar", undefined, ba(2026, 7, 21), cron);
    await m.pedir("enviar", undefined, ba(2026, 7, 22), cron);
    expect(m.mandados.length).toBe(3);
    await m.pedir("enviar", undefined, ba(2026, 7, 23), cron);
    expect(m.mandados.length).toBe(3);
    // Abrir uno (o volver a jugar) lo reactiva
    await m.pedir("abri", { endpoint: ENDPOINT });
    await m.pedir("enviar", undefined, ba(2026, 7, 24), cron);
    expect(m.mandados.length).toBe(4);
  });

  test("el envío diario pide la clave del proyecto", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    expect((await m.pedir("enviar")).status).toBe(401);
    expect(
      (
        await m.pedir("enviar", undefined, undefined, {
          authorization: "Bearer mala",
        })
      ).status,
    ).toBe(401);
    expect(m.mandados.length).toBe(0);
  });

  test("apagar todos los tipos o darse de baja borra la suscripción", async () => {
    const m = montaje();
    const cron = { authorization: "Bearer cron-secreto" };
    await m.pedir("suscribir", cuerpoSub());
    await m.pedir("suscribir", cuerpoSub({ tipos: [] }));
    expect(
      (await (await m.pedir("enviar", undefined, undefined, cron)).json())
        .revisadas,
    ).toBe(0);
    await m.pedir("suscribir", cuerpoSub());
    await m.pedir("baja", { endpoint: ENDPOINT });
    expect(
      (await (await m.pedir("enviar", undefined, undefined, cron)).json())
        .revisadas,
    ).toBe(0);
  });

  test("una suscripción vencida se borra sola", async () => {
    const m = montaje();
    const cron = { authorization: "Bearer cron-secreto" };
    await m.pedir("suscribir", cuerpoSub());
    m.falla("vencida");
    const r = await (
      await m.pedir("enviar", undefined, undefined, cron)
    ).json();
    expect(r.vencidas).toBe(1);
    m.falla("ok");
    expect(
      (await (await m.pedir("enviar", undefined, undefined, cron)).json())
        .revisadas,
    ).toBe(0);
  });

  test("la prueba manda un aviso, pide estar suscripto y tiene tope diario", async () => {
    const m = montaje();
    expect((await m.pedir("probar", cuerpoSub())).status).toBe(404);
    await m.pedir("suscribir", cuerpoSub());
    for (let i = 0; i < 3; i++)
      expect((await m.pedir("probar", cuerpoSub())).status).toBe(200);
    expect((await m.pedir("probar", cuerpoSub())).status).toBe(429);
    expect(m.mandados.length).toBe(3);
  });

  test("rechaza pedidos de otros sitios, datos malos y endpoints raros", async () => {
    const m = montaje();
    const ajeno = await atenderAvisos(
      "suscribir",
      new Request(`${SITIO}/x`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://malo.com",
          host: "comidolar.com.ar",
        },
        body: JSON.stringify(cuerpoSub()),
      }),
      m.config,
      ENV,
    );
    expect(ajeno.status).toBe(403);
    expect(
      (
        await m.pedir("suscribir", {
          sub: {
            endpoint: "https://169.254.169.254/",
            keys: { p256dh: "a", auth: "b" },
          },
        })
      ).status,
    ).toBe(400);
    expect((await m.pedir("inventada", {})).status).toBe(404);
  });
});

describe("correcciones de la revisión", () => {
  const cron = { authorization: "Bearer cron-secreto" };

  test("el adaptador real de web-push existe y llega a mandar", async () => {
    const webpush = await import("web-push");
    expect(typeof webpush.sendNotification).toBe("function");
    // Sin red ni claves válidas falla, pero adentro de la librería (no antes)
    const r = await enviarPush(
      { endpoint: ENDPOINT, keys: { p256dh: "pp", auth: "aa" } },
      { tipo: "prueba", titulo: "Mango", cuerpo: "x" },
      { publica: "pub", privada: "priv", contacto: "mailto:a@example.com" },
    );
    expect(r).toBe("error");
  });

  test("el dólar avisa solo con un valor publicado después del pronóstico", async () => {
    const m = montaje();
    // Lunes común (un feriado no trae valor nuevo en la serie)
    const comun = ba(2026, 7, 20);
    await m.pedir(
      "suscribir",
      cuerpoSub({
        tipos: ["dolar"],
        visita: diaDe(comun) - 1,
        esperando: [{ casa: "blue", fecha: "2026-07-17" }],
      }),
    );
    m.serie([{ fecha: "2026-07-17", venta: 1500 }]);
    const sin = await (await m.pedir("enviar", undefined, comun, cron)).json();
    expect(sin.enviadas).toBe(0);
    m.serie([
      { fecha: "2026-07-17", venta: 1500 },
      { fecha: "2026-07-20", venta: 1510 },
    ]);
    const con = await (await m.pedir("enviar", undefined, comun, cron)).json();
    expect(con.enviadas).toBe(1);
    expect(m.mandados[0].cuerpo).toBe("Ya se sabe si el dólar subió.");
  });

  test("dos ejecuciones a la vez mandan un solo aviso", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    let soltar!: () => void;
    m.demorar(new Promise<void>((r) => (soltar = r)));
    const a = m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
    const b = m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
    await new Promise((r) => setTimeout(r, 20));
    soltar();
    const total =
      (await (await a).json()).enviadas + (await (await b).json()).enviadas;
    expect(total).toBe(1);
    expect(m.mandados.length).toBe(1);
  });

  test("la prueba no sale en fechas sensibles ni de 22 a 9", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    expect((await m.pedir("probar", cuerpoSub(), ba(2026, 3, 24))).status).toBe(
      409,
    );
    expect(
      (await m.pedir("probar", cuerpoSub(), ba(2026, 7, 20, 2))).status,
    ).toBe(409);
    expect(m.mandados.length).toBe(0);
    expect(
      (await m.pedir("probar", cuerpoSub(), ba(2026, 7, 20, 12))).status,
    ).toBe(200);
  });

  test("una baja mientras el cron espera al proveedor no se deshace", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    let soltar!: () => void;
    m.demorar(new Promise<void>((r) => (soltar = r)));
    const cronP = m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
    await new Promise((r) => setTimeout(r, 20));
    await m.pedir("baja", { endpoint: ENDPOINT });
    soltar();
    await cronP;
    const otra = await (
      await m.pedir("enviar", undefined, ba(2026, 7, 21), cron)
    ).json();
    expect(otra.revisadas).toBe(0);
  });

  test("un cambio de preferencias mientras el cron espera se conserva", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    let soltar!: () => void;
    m.demorar(new Promise<void>((r) => (soltar = r)));
    const cronP = m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
    await new Promise((r) => setTimeout(r, 20));
    await m.pedir("suscribir", cuerpoSub({ tipos: ["efemeride"], visita: 99 }));
    soltar();
    await cronP;
    const crudo = await m.config.almacen.miembros("mango:av:todos");
    const s = JSON.parse(
      (await m.config.almacen.leer(`mango:av:${crudo[0]}`))!,
    );
    expect(s.tipos).toEqual(["efemeride"]);
    expect(s.visita).toBe(99);
    expect(s.sinAbrir).toBe(1);
  });

  test("dos pruebas a la vez no pasan del tope de tres", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    for (let i = 0; i < 2; i++) await m.pedir("probar", cuerpoSub());
    const [a, b] = await Promise.all([
      m.pedir("probar", cuerpoSub()),
      m.pedir("probar", cuerpoSub()),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 429]);
    expect(m.mandados.length).toBe(3);
  });

  test("«abri» cruzado con la baja nunca recrea el registro", async () => {
    for (let i = 0; i < 30; i++) {
      const m = montaje();
      const leer = m.config.almacen.leer;
      // Cada lectura cede el turno, para que los pedidos se crucen
      m.config.almacen.leer = async (c) => {
        const v = await leer(c);
        await new Promise((r) => setTimeout(r, i % 3));
        return v;
      };
      await m.pedir("suscribir", cuerpoSub());
      await Promise.all([
        m.pedir("abri", { endpoint: ENDPOINT }),
        m.pedir("baja", { endpoint: ENDPOINT }),
        m.pedir("abri", { endpoint: ENDPOINT }),
      ]);
      expect(await m.config.almacen.miembros("mango:av:todos")).toEqual([]);
      const todos = await m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
      expect((await todos.json()).enviadas).toBe(0);
    }
  });

  test("una baja entre la lectura y la escritura del cierre del envío no se deshace", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    const real = m.config.almacen.leer;
    let lecturas = 0;
    let soltar!: () => void;
    const pausa = new Promise<void>((r) => (soltar = r));
    // La relectura del cierre (la segunda del registro) devuelve lo viejo y espera
    m.config.almacen.leer = async (c) => {
      const v = await real(c);
      if (c.includes(":av:") && !c.includes(":av:todos") && ++lecturas === 2)
        await pausa;
      return v;
    };
    const cronP = m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
    await new Promise((r) => setTimeout(r, 30));
    await m.pedir("baja", { endpoint: ENDPOINT });
    soltar();
    await cronP;
    m.config.almacen.leer = real;
    expect(await m.config.almacen.miembros("mango:av:todos")).toEqual([]);
    const ids = await m.config.almacen.miembros("mango:av:todos");
    expect(ids.length).toBe(0);
    const otra = await m.pedir("enviar", undefined, ba(2026, 7, 21), cron);
    expect((await otra.json()).revisadas).toBe(0);
  });

  test("una sincronización de un dispositivo dado de baja no lo recrea", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    await m.pedir("baja", { endpoint: ENDPOINT });
    const r = await m.pedir("suscribir", cuerpoSub({ alta: false }));
    expect(r.status).toBe(404);
    expect(await m.config.almacen.miembros("mango:av:todos")).toEqual([]);
    // Una alta pedida por la persona sí lo crea
    expect((await m.pedir("suscribir", cuerpoSub())).status).toBe(200);
    expect((await m.config.almacen.miembros("mango:av:todos")).length).toBe(1);
  });

  test("cada alta tiene su revisión: un cierre viejo no pisa el alta nueva", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    const real = m.config.almacen.leer;
    let lecturas = 0;
    let soltar!: () => void;
    const pausa = new Promise<void>((r) => (soltar = r));
    m.config.almacen.leer = async (c) => {
      const v = await real(c);
      if (c.includes(":av:") && !c.includes(":av:todos") && ++lecturas === 2)
        await pausa;
      return v;
    };
    const cronP = m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
    await new Promise((r) => setTimeout(r, 30));
    await m.pedir("baja", { endpoint: ENDPOINT });
    await m.pedir("suscribir", cuerpoSub({ tipos: ["efemeride"], visita: 77 }));
    soltar();
    await cronP;
    m.config.almacen.leer = real;
    const [id] = await m.config.almacen.miembros("mango:av:todos");
    const s = JSON.parse((await m.config.almacen.leer(`mango:av:${id}`))!);
    expect(s.tipos).toEqual(["efemeride"]);
    expect(s.visita).toBe(77);
  });

  test("el índice no pierde un alta que llega junto con la limpieza", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    const a = m.config.almacen;
    // Un registro vencido sigue en el índice; la limpieza y el alta se cruzan
    const [id] = await a.miembros("mango:av:todos");
    await a.borrar(`mango:av:${id}`);
    await Promise.all([
      m.pedir("enviar", undefined, ba(2026, 7, 20), cron),
      m.pedir("suscribir", cuerpoSub()),
    ]);
    expect((await a.miembros("mango:av:todos")).length).toBe(1);
  });

  test("«abri» cruzado con la baja nunca recrea el registro", async () => {
    for (let i = 0; i < 30; i++) {
      const m = montaje();
      const leer = m.config.almacen.leer;
      // Cada lectura cede el turno, para que los pedidos se crucen
      m.config.almacen.leer = async (c) => {
        const v = await leer(c);
        await new Promise((r) => setTimeout(r, i % 3));
        return v;
      };
      await m.pedir("suscribir", cuerpoSub());
      await Promise.all([
        m.pedir("abri", { endpoint: ENDPOINT }),
        m.pedir("baja", { endpoint: ENDPOINT }),
        m.pedir("abri", { endpoint: ENDPOINT }),
      ]);
      expect(await m.config.almacen.miembros("mango:av:todos")).toEqual([]);
      const todos = await m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
      expect((await todos.json()).enviadas).toBe(0);
    }
  });

  test("una baja entre la lectura y la escritura del cierre del envío no se deshace", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    const real = m.config.almacen.leer;
    let lecturas = 0;
    let soltar!: () => void;
    const pausa = new Promise<void>((r) => (soltar = r));
    // La relectura del cierre (la segunda del registro) devuelve lo viejo y espera
    m.config.almacen.leer = async (c) => {
      const v = await real(c);
      if (c.includes(":av:") && !c.includes(":av:todos") && ++lecturas === 2)
        await pausa;
      return v;
    };
    const cronP = m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
    await new Promise((r) => setTimeout(r, 30));
    await m.pedir("baja", { endpoint: ENDPOINT });
    soltar();
    await cronP;
    m.config.almacen.leer = real;
    expect(await m.config.almacen.miembros("mango:av:todos")).toEqual([]);
    const ids = await m.config.almacen.miembros("mango:av:todos");
    expect(ids.length).toBe(0);
    const otra = await m.pedir("enviar", undefined, ba(2026, 7, 21), cron);
    expect((await otra.json()).revisadas).toBe(0);
  });

  test("un alta que llega mientras el cron limpia un índice sin registro no se pierde", async () => {
    const m = montaje();
    await m.pedir("suscribir", cuerpoSub());
    await m.pedir("baja", { endpoint: ENDPOINT });
    // Índice con un id viejo sin registro; el alta lo vuelve a anotar
    await m.config.almacen.agregarAlConjunto("mango:av:todos", "fantasma");
    await m.pedir("suscribir", cuerpoSub());
    await m.pedir("enviar", undefined, ba(2026, 7, 20), cron);
    expect((await m.config.almacen.miembros("mango:av:todos")).length).toBe(1);
  });
});
