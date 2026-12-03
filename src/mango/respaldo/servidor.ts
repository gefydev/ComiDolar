/**
 * API del respaldo anónimo. El código viaja siempre en el cuerpo (nunca en la
 * URL), en la base se guarda su huella y no se registra en ningún log.
 */
import type { Configurado } from "./almacen";
import { generarCodigo, normalizarCodigo } from "./codigo";
import { ipDe } from "./ip";
import { MAXIMO_BYTES, limpiar } from "./partida";
import { esCasaMango, obtenerSerie } from "../serie";

export const ACCIONES = ["crear", "guardar", "cargar", "borrar"] as const;
export type Accion = (typeof ACCIONES)[number];

/** Sin uso durante 12 meses, se borra */
const VIGENCIA = 365 * 86_400;

/** [pedidos, ventana en segundos] */
export const LIMITES = {
  porIp: {
    crear: [5, 3600],
    cargar: [10, 600],
    guardar: [60, 600],
    borrar: [5, 3600],
  } satisfies Record<Accion, [number, number]>,
  /** Por partida: el juego sube como mucho una vez por minuto */
  porCodigo: [4, 60] as [number, number],
  /**
   * Topes globales por día contra abusos desde muchas IP, uno por acción: si
   * alguien agota uno, los demás siguen andando.
   */
  porDia: {
    crear: 2000,
    cargar: 5000,
    guardar: 100_000,
    borrar: 2000,
  } satisfies Record<Accion, number>,
};

export const respuesta = (
  estado: number,
  cuerpo: object,
  extra?: HeadersInit,
) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...extra,
    },
  });

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

const resumir = async (texto: string) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));

/** Con clave secreta: con la base sola no se pueden probar códigos */
export async function firmar(texto: string, secreto: string) {
  const bytes = (t: string) => new TextEncoder().encode(t);
  const clave = await crypto.subtle.importKey(
    "raw",
    bytes(secreto),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", clave, bytes(texto)));
}

/** Solo pedidos JSON del propio sitio: corta formularios y scripts de afuera */
export function deLaPagina(pedido: Request) {
  if (!pedido.headers.get("content-type")?.startsWith("application/json"))
    return false;
  const origen = pedido.headers.get("origin");
  const host =
    pedido.headers.get("x-forwarded-host") ?? pedido.headers.get("host");
  try {
    return !!origen && !!host && new URL(origen).host === host;
  } catch {
    return false;
  }
}

export async function atender(
  accion: string,
  pedido: Request,
  config: Configurado | null,
  ahora = Date.now(),
): Promise<Response> {
  if (accion === "estado")
    return respuesta(200, { disponible: config !== null });
  if (accion === "serie") return atenderSerie(pedido, config, ahora);
  if (!ACCIONES.includes(accion as Accion))
    return respuesta(404, { error: "no-existe" });
  if (pedido.method !== "POST") return respuesta(405, { error: "metodo" });
  if (!config) return respuesta(503, { error: "sin-respaldo" });
  if (!deLaPagina(pedido)) return respuesta(403, { error: "origen" });

  if (Number(pedido.headers.get("content-length") ?? 0) > MAXIMO_BYTES)
    return respuesta(413, { error: "tamano" });
  const texto = await pedido.text();
  if (new TextEncoder().encode(texto).length > MAXIMO_BYTES)
    return respuesta(413, { error: "tamano" });
  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = Object(JSON.parse(texto));
  } catch {
    return respuesta(400, { error: "formato" });
  }

  const { almacen, sal, secreto, prefijo } = config;
  const clavePartida = async (codigo: string) =>
    `${prefijo}:p:${await firmar(codigo, secreto)}`;
  // Marca de la clave secreta con la que se empezó a guardar
  const marca = `${prefijo}:clave`;
  const miMarca = () => firmar("marca", secreto);
  /**
   * "Ese código no existe" hace que el juego lo olvide. Si lo que pasa es que
   * cambió la clave, se responde que no hay respaldo y el código se conserva.
   */
  const cambioLaClave = async () => {
    const guardada = await almacen.leer(marca);
    return !!guardada && guardada !== (await miMarca());
  };
  const sinRespaldo = () => respuesta(503, { error: "sin-respaldo" });
  const noEncontrado = async () =>
    (await cambioLaClave())
      ? sinRespaldo()
      : respuesta(404, { error: "codigo" });
  const contar = async (nombre: string, [tope, ventana]: [number, number]) => {
    const tramo = Math.floor(ahora / (ventana * 1000));
    const n = await almacen.contar(`${prefijo}:l:${nombre}:${tramo}`, ventana);
    return n <= tope;
  };
  const frenar = (ventana: number) =>
    respuesta(429, { error: "limite" }, { "retry-after": String(ventana) });

  try {
    const quien = (await resumir(`${sal}:${ipDe(pedido.headers)}`)).slice(
      0,
      32,
    );
    const limite = LIMITES.porIp[accion as Accion];
    if (!(await contar(`${accion}:${quien}`, limite as [number, number])))
      return frenar(limite[1]);
    const delDia = LIMITES.porDia[accion as Accion];
    if (!(await contar(`dia:${accion}`, [delDia, 86_400]))) return frenar(3600);

    if (accion === "crear") {
      const partida = limpiar(cuerpo.partida);
      if (!partida) return respuesta(400, { error: "partida" });
      if (!(await almacen.crear(marca, await miMarca(), VIGENCIA)))
        await almacen.renovar(marca, VIGENCIA);
      for (let intento = 0; intento < 3; intento++) {
        const codigo = generarCodigo();
        const valor = JSON.stringify({ rev: 1, partida });
        if (await almacen.crear(await clavePartida(codigo), valor, VIGENCIA))
          return respuesta(201, { codigo, rev: 1 });
      }
      return respuesta(503, { error: "sin-respaldo" });
    }

    const codigo = normalizarCodigo(cuerpo.codigo);
    if (!codigo) return respuesta(404, { error: "codigo" });
    const clave = await clavePartida(codigo);

    if (accion === "borrar") {
      // Con otra clave no se encuentra la copia: no se dice que se borró
      if (!(await almacen.leer(clave)) && (await cambioLaClave()))
        return sinRespaldo();
      await almacen.borrar(clave);
      return respuesta(200, { ok: true });
    }

    if (accion === "cargar") {
      const guardada = await almacen.leer(clave);
      if (!guardada) return await noEncontrado();
      await almacen.renovar(clave, VIGENCIA);
      return respuesta(200, JSON.parse(guardada));
    }

    // guardar
    const partida = limpiar(cuerpo.partida);
    const rev = cuerpo.rev;
    if (!partida || !Number.isInteger(rev))
      return respuesta(400, { error: "partida" });
    const [tope, ventana] = LIMITES.porCodigo;
    if (!(await contar(`c:${clave.slice(-64, -32)}`, [tope, ventana])))
      return frenar(ventana);
    const nueva = (rev as number) + 1;
    const resultado = await almacen.reemplazar(
      clave,
      rev as number,
      JSON.stringify({ rev: nueva, partida }),
      VIGENCIA,
    );
    if (resultado === "ok") return respuesta(200, { rev: nueva });
    if (resultado === "no-existe") return await noEncontrado();
    const actual = await almacen.leer(clave);
    return respuesta(409, {
      error: "conflicto",
      ...(actual ? JSON.parse(actual) : {}),
    });
  } catch (error) {
    // El mensaje del almacén no incluye códigos ni partidas
    console.error("Respaldo de Mango:", (error as Error).message);
    return respuesta(503, { error: "sin-respaldo" });
  }
}

/** Confirmaciones frescas por IP: cada una consulta la fuente */
const FRESCAS_POR_IP: [number, number] = [40, 600];

/**
 * Serie de una cotización para ¿Sube o baja?: solo lectura y pública, pero con
 * el mismo permiso que el juego (antes del lanzamiento no responde). Con
 * `fresca=1` (confirmar antes de registrar un pronóstico) siempre consulta la
 * fuente y, si no puede, falla: nunca responde con una copia guardada.
 */
export async function atenderSerie(
  pedido: Request,
  config: Configurado | null,
  ahora: number,
  pedir?: typeof fetch,
) {
  if (pedido.method !== "GET") return respuesta(405, { error: "metodo" });
  if (!config) return respuesta(503, { error: "sin-respaldo" });
  const url = new URL(pedido.url);
  const casa = url.searchParams.get("casa");
  if (!esCasaMango(casa)) return respuesta(400, { error: "casa" });
  const fresca = url.searchParams.get("fresca") === "1";
  if (fresca) {
    try {
      const quien = (
        await resumir(`${config.sal}:${ipDe(pedido.headers)}`)
      ).slice(0, 32);
      const [tope, ventana] = FRESCAS_POR_IP;
      const tramo = Math.floor(ahora / (ventana * 1000));
      const n = await config.almacen.contar(
        `${config.prefijo}:l:serie:${quien}:${tramo}`,
        ventana,
      );
      if (n > tope)
        // Cuánto falta de verdad para que se abra la ventana siguiente
        return respuesta(
          429,
          { error: "limite" },
          {
            "retry-after": String(
              Math.max(1, Math.ceil((tramo + 1) * ventana - ahora / 1000)),
            ),
          },
        );
    } catch {
      return respuesta(503, { error: "sin-respaldo" });
    }
  }
  const dias = await obtenerSerie(casa, pedir, ahora, fresca);
  if (!dias) return respuesta(502, { error: "fuente" });
  return respuesta(200, { casa, dias, fresca });
}
