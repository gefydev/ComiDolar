import { describe, expect, test } from "bun:test";
import { crearAlmacen, interpretar, nuevo } from "../src/mango/guardado";
import {
  almacenEnMemoria,
  almacenUpstash,
  elegirAlmacen,
  type Configurado,
} from "../src/mango/respaldo/almacen";
import { CADA_SUBIDA_MS, crearRespaldo } from "../src/mango/respaldo/cliente";
import {
  ALFABETO,
  generarCodigo,
  normalizarCodigo,
} from "../src/mango/respaldo/codigo";
import { MAXIMO_BYTES, huella, limpiar } from "../src/mango/respaldo/partida";
import { esDeCloudflare, ipDe } from "../src/mango/respaldo/ip";
import { LIMITES, atender } from "../src/mango/respaldo/servidor";

const T0 = 1_800_000_000_000;
const SITIO = "https://comidolar.com.ar";

function montaje() {
  let ahora = T0;
  const claves: string[] = [];
  const base = almacenEnMemoria(() => ahora);
  const almacen = {
    ...base,
    crear: (k: string, v: string, t: number) => {
      claves.push(k, v);
      return base.crear(k, v, t);
    },
  };
  const config: Configurado = {
    almacen,
    sal: "x",
    secreto: "y",
    prefijo: "mango",
  };
  const pedido = (
    accion: string,
    cuerpo?: unknown,
    cabeceras: Record<string, string> = {},
  ) =>
    atender(
      accion,
      new Request(`${SITIO}/api/mango/${accion}`, {
        method: cuerpo === undefined ? "GET" : "POST",
        headers: {
          "content-type": "application/json",
          origin: SITIO,
          host: "comidolar.com.ar",
          // como llega por Cloudflare: Vercel ve a Cloudflare
          "x-real-ip": "172.64.0.1",
          "cf-connecting-ip": "1.2.3.4",
          ...cabeceras,
        },
        body:
          cuerpo === undefined
            ? undefined
            : typeof cuerpo === "string"
              ? cuerpo
              : JSON.stringify(cuerpo),
      }),
      config,
      ahora,
    );
  return {
    config,
    claves,
    pedido,
    avanzar: (ms: number) => (ahora += ms),
    ahora: () => ahora,
  };
}

const partida = (monedas = 100) => ({
  ...nuevo(),
  tutorial: true,
  monedas,
});

/** Un navegador: su localStorage y su cliente contra el mismo servidor */
function dispositivo(
  s: ReturnType<typeof montaje>,
  red: (r: Response) => Promise<Response> = async (r) => r,
) {
  const mapa = new Map<string, string>();
  const local = crearAlmacen(() => ({
    getItem: (k) => mapa.get(k) ?? null,
    setItem: (k, v) => void mapa.set(k, v),
  }));
  local.cambiar((e) => Object.assign(e, partida()));
  const conflictos: unknown[] = [];
  const cliente = crearRespaldo(local, {
    ahora: s.ahora,
    alConflicto: (c) => conflictos.push(c),
    pedir: (async (ruta: string, o: RequestInit = {}) =>
      red(
        await s.pedido(
          ruta.split("/").pop()!,
          o.body === undefined ? undefined : String(o.body),
        ),
      )) as typeof fetch,
  });
  return { local, cliente, conflictos };
}

describe("código", () => {
  test("8 caracteres sin los que se confunden", () => {
    expect(ALFABETO).toHaveLength(31);
    expect(ALFABETO).not.toMatch(/[01OIL]/);
    for (let i = 0; i < 200; i++)
      expect(generarCodigo()).toMatch(
        /^MANGO-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/,
      );
  });

  test("se acepta como lo escriba la persona; lo inválido no", () => {
    for (const v of ["MANGO-7F3K-9QXD", "mango 7f3k 9qxd", " 7f3k9qxd "])
      expect(normalizarCodigo(v)).toBe("MANGO-7F3K-9QXD");
    for (const v of ["MANGO-7F3K", "MANGO-7F3K-9QX0", "", null, "x".repeat(99)])
      expect(normalizarCodigo(v)).toBeNull();
  });
});

describe("qué viaja", () => {
  test("sin frases, sin el código y sin texto libre", () => {
    const limpia = limpiar({
      ...partida(),
      dichas: { volver: "texto libre" },
      respaldo: { codigo: "MANGO-7F3K-9QXD", rev: 3 },
      accesorios: ["chambergo", "<script>alert(1)</script>"],
      historias: ["A-1", "x".repeat(200)],
      personalidad: "hola, esto es publicidad",
      extra: "algo",
    })!;
    const json = JSON.stringify(limpia);
    expect(json).not.toMatch(/texto libre|MANGO-|script|publicidad|extra|xxxx/);
    expect(limpia.accesorios).toEqual(["chambergo"]);
    expect(limpiar({ v: 2 })).toBeNull();
    expect(limpiar("hola")).toBeNull();
  });

  test("la huella cambia con el progreso, no con el reloj", () => {
    const a = partida();
    expect(huella({ ...a, ultimo: T0 })).toBe(huella(a));
    expect(huella({ ...a, monedas: 101 })).not.toBe(huella(a));
  });

  test("el guardado local conserva el código y descarta uno roto", () => {
    const con = (codigo: unknown) =>
      interpretar(JSON.stringify({ ...partida(), respaldo: { codigo } }))
        .respaldo.codigo;
    expect(con("MANGO-7F3K-9QXD")).toBe("MANGO-7F3K-9QXD");
    expect(con("cualquier cosa")).toBeNull();
  });
});

describe("API", () => {
  test("crear, cargar, guardar, conflicto y borrar", async () => {
    const s = montaje();
    const creada = await s.pedido("crear", { partida: partida() });
    expect(creada.status).toBe(201);
    expect(creada.headers.get("cache-control")).toBe("no-store");
    const { codigo, rev } = await creada.json();
    // en la base no queda el código, solo su huella
    expect(s.claves.join()).not.toContain(codigo.slice(6));

    expect((await (await s.pedido("cargar", { codigo })).json()).rev).toBe(1);
    const ok = await s.pedido("guardar", {
      codigo,
      rev,
      partida: partida(200),
    });
    expect((await ok.json()).rev).toBe(2);
    const viejo = await s.pedido("guardar", {
      codigo,
      rev,
      partida: partida(5),
    });
    expect(viejo.status).toBe(409);
    expect((await viejo.json()).partida.monedas).toBe(200);

    expect((await s.pedido("borrar", { codigo })).status).toBe(200);
    expect((await s.pedido("cargar", { codigo })).status).toBe(404);
  });

  test("rechaza otro origen, formularios, cuerpos grandes y basura", async () => {
    const s = montaje();
    const cuerpo = { partida: partida() };
    const con = async (c: unknown, h: Record<string, string> = {}) =>
      (await s.pedido("crear", c, h)).status;
    expect(await con(cuerpo, { origin: "https://otro.com" })).toBe(403);
    expect(await con(cuerpo, { origin: "" })).toBe(403);
    expect(await con(cuerpo, { "content-type": "text/plain" })).toBe(403);
    expect(await con("x".repeat(MAXIMO_BYTES + 1))).toBe(413);
    expect(await con("{")).toBe(400);
    expect(await con({ partida: { v: 9 } })).toBe(400);
    expect((await s.pedido("crear")).status).toBe(405);
    expect((await s.pedido("otra", {})).status).toBe(404);
  });

  test("límite por IP, que se libera con el tiempo", async () => {
    const s = montaje();
    const [tope, ventana] = LIMITES.porIp.cargar;
    const probar = async (ip = "1.2.3.4") =>
      (
        await s.pedido(
          "cargar",
          { codigo: "MANGO-7F3K-9QXD" },
          { "cf-connecting-ip": ip },
        )
      ).status;
    for (let i = 0; i < tope; i++) expect(await probar()).toBe(404);
    expect(await probar()).toBe(429);
    expect(await probar("9.9.9.9")).toBe(404);
    s.avanzar(ventana * 1000);
    expect(await probar()).toBe(404);
  });

  test("sin configurar no guarda nada y lo dice", async () => {
    expect(elegirAlmacen({})).toBeNull();
    expect(elegirAlmacen({ MANGO_ALMACEN: "memoria" })).not.toBeNull();
    expect(elegirAlmacen({}, true)).not.toBeNull();
    const pedido = new Request(`${SITIO}/api/mango/crear`, { method: "POST" });
    expect((await atender("crear", pedido, null)).status).toBe(503);
    const estado = await atender("estado", new Request(SITIO), null);
    expect(await estado.json()).toEqual({ disponible: false });
  });

  test("si el almacén falla responde 503", async () => {
    const roto = almacenUpstash("https://x", "t", (async () => {
      throw new Error("caído");
    }) as unknown as typeof fetch);
    const pedido = new Request(`${SITIO}/api/mango/crear`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: SITIO,
        host: "comidolar.com.ar",
      },
      body: JSON.stringify({ partida: partida() }),
    });
    const r = await atender("crear", pedido, {
      ...montaje().config,
      almacen: roto,
    });
    expect(r.status).toBe(503);
  });

  test("Upstash: comandos como JSON y token en el encabezado", async () => {
    const vistos: unknown[] = [];
    const respuestas = [{ result: "OK" }, { result: 0 }, { result: 3 }];
    const a = almacenUpstash("https://u", "secreto", (async (
      _u: string,
      o: RequestInit,
    ) => {
      vistos.push([
        (o.headers as Record<string, string>).Authorization,
        JSON.parse(String(o.body))[0],
      ]);
      return Response.json(respuestas.shift());
    }) as unknown as typeof fetch);
    expect(await a.crear("k", "v", 10)).toBe(true);
    expect(await a.reemplazar("k", 1, "v", 10)).toBe("conflicto");
    expect(await a.contar("k", 10)).toBe(3);
    expect(vistos).toEqual([
      ["Bearer secreto", "SET"],
      ["Bearer secreto", "EVAL"],
      ["Bearer secreto", "EVAL"],
    ]);
  });
});

describe("IP y claves", () => {
  test("cf-connecting-ip solo vale si quien conecta es Cloudflare", () => {
    const con = (real: string) =>
      ipDe(new Headers({ "x-real-ip": real, "cf-connecting-ip": "9.9.9.9" }));
    for (const real of ["172.64.0.1", "162.159.255.254", "2606:4700::6810:1"])
      expect(con(real)).toBe("9.9.9.9");
    for (const real of ["181.20.1.2", "172.63.255.255", "xx"])
      expect(con(real)).toBe(real);
    expect(con("2800:810::1")).toBe("2800081000000000::/64");
    expect(esDeCloudflare("::1")).toBe(false);
    expect(ipDe(new Headers())).toBe("sin-ip");
  });

  test("en IPv6 cuenta el /64 entero", () => {
    const de = (ip: string) => ipDe(new Headers({ "x-real-ip": ip }));
    expect(de("2800:810:1:2::1")).toBe(de("2800:810:1:2:ffff:ffff:ffff:ffff"));
    expect(de("2800:810:1:2::1")).not.toBe(de("2800:810:1:3::1"));
  });

  test("si cambia la clave, el juego no olvida su código", async () => {
    const s = montaje();
    const { codigo } = await (
      await s.pedido("crear", { partida: partida() })
    ).json();
    s.config.secreto = "otra";
    const cargar = await s.pedido("cargar", { codigo });
    const guardar = await s.pedido("guardar", {
      codigo,
      rev: 1,
      partida: partida(2),
    });
    const borrar = await s.pedido("borrar", { codigo });
    expect([cargar.status, guardar.status, borrar.status]).toEqual([
      503, 503, 503,
    ]);
    s.config.secreto = "y";
    expect((await s.pedido("cargar", { codigo })).status).toBe(200);
  });

  test("si falla leer la marca responde 503, no se escapa el error", async () => {
    const s = montaje();
    const base = s.config.almacen;
    s.config.almacen = {
      ...base,
      leer: async (k) => {
        if (k === "mango:clave") throw new Error("caído");
        return base.leer(k);
      },
    };
    const cuerpo = { codigo: "MANGO-2222-3333", rev: 1, partida: partida() };
    for (const accion of ["cargar", "guardar", "borrar"])
      expect((await s.pedido(accion, cuerpo)).status).toBe(503);
  });

  test("a la base no llegan ni la IP ni el código", async () => {
    const claves: string[] = [];
    const base = almacenEnMemoria();
    const s = montaje();
    s.config.almacen = {
      ...base,
      contar: (k, t) => (claves.push(k), base.contar(k, t)),
      crear: (k, v, t) => (claves.push(k, v), base.crear(k, v, t)),
    };
    const { codigo } = await (
      await s.pedido("crear", { partida: partida() })
    ).json();
    await s.pedido("guardar", { codigo, rev: 1, partida: partida(2) });
    expect(claves.length).toBeGreaterThan(4);
    expect(claves.join()).not.toMatch(/1\.2\.3\.4|172\.64|MANGO-/);
  });

  test("en producción, sin la clave de los códigos no hay respaldo", () => {
    const upstash = { KV_REST_API_URL: "https://u", KV_REST_API_TOKEN: "t" };
    const prod = { ...upstash, VERCEL_ENV: "production" };
    expect(elegirAlmacen(prod)).toBeNull();
    expect(elegirAlmacen({ ...prod, MANGO_HMAC_SECRETO: "k" })?.secreto).toBe(
      "k",
    );
    expect(elegirAlmacen({ ...upstash, VERCEL_ENV: "preview" })?.prefijo).toBe(
      "mango-prueba",
    );
    expect(
      elegirAlmacen({
        ...upstash,
        VERCEL_ENV: "preview",
        MANGO_HMAC_SECRETO: "k",
      })?.prefijo,
    ).toBe("mango-previa");
  });
});

describe("cliente", () => {
  test("crea una sola vez y sube como mucho una vez por minuto", async () => {
    const s = montaje();
    const a = dispositivo(s);
    const [uno, dos] = await Promise.all([
      a.cliente.codigo(),
      a.cliente.codigo(),
    ]);
    expect(uno).toBe(dos!);
    expect(a.local.leer().respaldo.rev).toBe(1);

    a.local.cambiar((e) => (e.monedas = 150));
    await a.cliente.subir();
    expect(a.local.leer().respaldo.rev).toBe(1); // todavía no pasó el minuto
    s.avanzar(CADA_SUBIDA_MS);
    await a.cliente.subir();
    expect(a.local.leer().respaldo.rev).toBe(2);
    s.avanzar(CADA_SUBIDA_MS);
    await a.cliente.subir(); // sin cambios no sube
    expect(a.local.leer().respaldo.rev).toBe(2);
  });

  test("pasa a otro dispositivo y avisa el conflicto", async () => {
    const s = montaje();
    const a = dispositivo(s);
    const b = dispositivo(s);
    a.local.cambiar((e) => (e.monedas = 700));
    const codigo = (await a.cliente.codigo())!;
    const copia = await b.cliente.buscar(codigo);
    if (typeof copia === "string") throw new Error(copia);
    b.cliente.aplicar(codigo, copia);
    expect(b.local.leer()).toMatchObject({ monedas: 700 });
    expect(b.local.leer().respaldo.codigo).toBe(codigo);

    // b avanza y sube; a, que quedó atrás, se entera al querer subir
    b.local.cambiar((e) => (e.monedas = 800));
    s.avanzar(CADA_SUBIDA_MS);
    await b.cliente.subir();
    a.local.cambiar((e) => (e.monedas = 710));
    await a.cliente.subir();
    expect(a.conflictos).toHaveLength(1);
    const ajena = a.conflictos[0] as Exclude<typeof copia, string>;
    expect(ajena.partida.monedas).toBe(800);
    await a.cliente.quedarse(ajena);
    expect(
      (await (await s.pedido("cargar", { codigo })).json()).partida.monedas,
    ).toBe(710);
  });

  test("borrar apaga el respaldo y no se vuelve a crear solo", async () => {
    const s = montaje();
    const a = dispositivo(s);
    await a.cliente.codigo();
    expect(await a.cliente.borrar()).toBe(true);
    expect(a.local.leer().respaldo).toMatchObject({
      codigo: null,
      apagado: true,
    });
    expect(await a.cliente.buscar("MANGO-7F3K-9QXD")).toBe("codigo");
  });

  test("subida sin respuesta (se cerró la página): no hay conflicto", async () => {
    const s = montaje();
    let cortar = false;
    const a = dispositivo(s, async (r) => {
      if (cortar) throw new Error("la página se fue");
      return r;
    });
    await a.cliente.codigo();
    cortar = true;
    for (const monedas of [150, 151, 152, 153, 154, 155, 156, 160]) {
      a.local.cambiar((e) => (e.monedas = monedas));
      s.avanzar(CADA_SUBIDA_MS);
      await a.cliente.subir(true);
    }
    cortar = false;
    a.local.cambiar((e) => (e.monedas = 170));
    s.avanzar(CADA_SUBIDA_MS);
    await a.cliente.subir();
    await a.cliente.subir();
    expect(a.conflictos).toHaveLength(0);
    expect(a.cliente.hayCambios()).toBe(false);
    const { codigo } = a.local.leer().respaldo;
    expect(
      (await (await s.pedido("cargar", { codigo })).json()).partida.monedas,
    ).toBe(170);
  });

  test("un 404 que no es de la API no borra el código", async () => {
    const s = montaje();
    let caida = false;
    const a = dispositivo(s, async (r) =>
      caida ? new Response("<html>", { status: 404 }) : r,
    );
    const codigo = await a.cliente.codigo();
    caida = true;
    a.local.cambiar((e) => (e.monedas = 150));
    s.avanzar(CADA_SUBIDA_MS);
    await a.cliente.subir();
    expect(a.local.leer().respaldo).toMatchObject({ codigo, apagado: false });
  });

  test("cargar otra partida deja la anterior guardada y a mano", async () => {
    const s = montaje();
    const a = dispositivo(s);
    const b = dispositivo(s);
    const ajeno = (await a.cliente.codigo())!;
    b.local.cambiar((e) => (e.jugados = 0));
    expect(await b.cliente.resguardar()).toBe("nada");
    b.local.cambiar((e) => Object.assign(e, { jugados: 3, monedas: 555 }));
    const propio = await b.cliente.resguardar();
    expect(propio).toMatch(/^MANGO-/);
    // Quedó una subida sin respuesta y después hubo más progreso
    const { rev } = b.local.leer().respaldo;
    b.local.cambiar((e) => (e.monedas = 550));
    s.avanzar(CADA_SUBIDA_MS);
    await b.cliente.subir();
    b.local.cambiar((e) => {
      e.respaldo.rev = rev;
      e.respaldo.huella = "";
      e.respaldo.enviadas = [huella(e)];
      e.monedas = 555;
    });
    expect(await b.cliente.resguardar()).toBe(propio);
    const copia = await b.cliente.buscar(ajeno);
    if (typeof copia === "string") throw new Error(copia);
    b.cliente.aplicar(ajeno, copia);
    expect(b.local.leer().respaldo.anterior).toBe(propio);
    expect(
      (await (await s.pedido("cargar", { codigo: propio })).json()).partida
        .monedas,
    ).toBe(555);
  });

  test("agotar el tope del día de una acción no frena las otras", async () => {
    const s = montaje();
    const { codigo } = await (
      await s.pedido("crear", { partida: partida() })
    ).json();
    let ultimo = 0;
    for (let i = 0; i <= LIMITES.porDia.cargar; i++)
      ultimo = (
        await s.pedido("cargar", { codigo }, { "cf-connecting-ip": `ip${i}` })
      ).status;
    expect(ultimo).toBe(429);
    const guardar = await s.pedido("guardar", {
      codigo,
      rev: 1,
      partida: partida(2),
    });
    expect(guardar.status).toBe(200);
  });
});
