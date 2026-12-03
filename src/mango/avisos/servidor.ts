/**
 * API de los avisos al celular (Web Push). La suscripción se guarda sin ningún
 * dato personal ni código de partida: el navegador, qué avisos quiere, cuándo
 * vino por última vez, si espera un pronóstico y su racha. Solo servidor.
 */
import { diaDe } from "../economia";
import { sensibleDeHoy } from "../efemerides";
import type { CasaMango } from "../guardado";
import { obtenerSerie } from "../serie";
import type { Dia } from "../subebaja";
import type { Configurado } from "../respaldo/almacen";
import { ipDe } from "../respaldo/ip";
import { deLaPagina, firmar, respuesta } from "../respaldo/servidor";
import {
  HORA_DESDE,
  HORA_HASTA,
  PRUEBAS_POR_DIA,
  elegirAviso,
  sanearSuscripcion,
  endpointValido,
  type Aviso,
  type Suscripcion,
} from "./reglas";

export interface Claves {
  publica: string;
  privada: string;
  contacto: string;
}

/** Sin las tres variables no hay avisos: la pantalla dice «no disponible» */
export function clavesDe(
  env: Record<string, string | undefined>,
): Claves | null {
  const publica = env.MANGO_VAPID_PUBLICA;
  const privada = env.MANGO_VAPID_PRIVADA;
  const contacto = env.MANGO_VAPID_CONTACTO;
  if (!publica || !privada || !contacto) return null;
  if (!/^(mailto:|https:\/\/)/.test(contacto)) return null;
  return { publica, privada, contacto };
}

export type Resultado = "ok" | "vencida" | "error";
export type Enviar = (
  sub: Pick<Suscripcion, "endpoint" | "keys">,
  aviso: Aviso,
  claves: Claves,
) => Promise<Resultado>;

/** Con la librería `web-push`: cifra y firma el pedido al servicio del navegador */
export const enviarPush: Enviar = async (sub, aviso, claves) => {
  try {
    // web-push 4 exporta por nombre (no hay exportación por defecto)
    const webpush = await import("web-push");
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: sub.keys },
      JSON.stringify(aviso),
      {
        TTL: 6 * 3600,
        urgency: "low",
        timeout: 5000,
        vapidDetails: {
          subject: claves.contacto,
          publicKey: claves.publica,
          privateKey: claves.privada,
        },
      },
    );
    return "ok";
  } catch (e) {
    const codigo = (e as { statusCode?: number }).statusCode;
    return codigo === 404 || codigo === 410 ? "vencida" : "error";
  }
};

/** Sin uso durante 120 días, se borra */
const VIGENCIA = 120 * 86_400;
const MAXIMO_BYTES = 4 * 1024;
/** Como mucho por ejecución del envío diario */
const MAXIMO_ENVIOS = 5000;

export const ACCIONES_AVISOS = [
  "clave",
  "suscribir",
  "baja",
  "abri",
  "probar",
  "enviar",
] as const;

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const resumir = async (texto: string) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));

/** Comparación sin pistas por el tiempo que tarda */
function iguales(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function atenderAvisos(
  accion: string,
  pedido: Request,
  config: Configurado | null,
  env: Record<string, string | undefined>,
  ahora = Date.now(),
  enviar: Enviar = enviarPush,
  serie: (casa: CasaMango) => Promise<Dia[] | null> = (casa) =>
    obtenerSerie(casa),
): Promise<Response> {
  if (!(ACCIONES_AVISOS as readonly string[]).includes(accion))
    return respuesta(404, { error: "no-existe" });
  const claves = clavesDe(env);
  if (accion === "clave") {
    if (pedido.method !== "GET") return respuesta(405, { error: "metodo" });
    return respuesta(
      200,
      config && claves
        ? { disponible: true, publica: claves.publica }
        : { disponible: false },
    );
  }
  if (!config || !claves) return respuesta(503, { error: "sin-avisos" });
  const { almacen, sal, secreto, prefijo } = config;
  const todos = `${prefijo}:av:todos`;
  const claveDe = async (endpoint: string) =>
    (await firmar(`aviso:${endpoint}`, secreto)).slice(0, 40);

  /**
   * Cambia un registro sin pisar a nadie: escribe solo si nadie lo tocó desde
   * que se leyó (revisión), si no, vuelve a leer y a aplicar el cambio. Si el
   * registro ya no existe (una baja), no lo recrea.
   */
  const actualizar = async (
    clave: string,
    cambiar: (s: Suscripcion) => void,
  ): Promise<"ok" | "no-existe" | "ocupado"> => {
    for (let i = 0; i < 8; i++) {
      const crudo = await almacen.leer(clave);
      if (!crudo) return "no-existe";
      const s = JSON.parse(crudo) as Suscripcion;
      // Sin revisión no se puede escribir con condición: no se toca
      if (typeof s.rev !== "number") return "no-existe";
      const rev = s.rev;
      cambiar(s);
      s.rev = rev + 1;
      const r = await almacen.reemplazar(
        clave,
        rev,
        JSON.stringify(s),
        VIGENCIA,
      );
      if (r !== "conflicto") return r === "ok" ? "ok" : "no-existe";
    }
    return "ocupado";
  };

  try {
    if (accion === "enviar") {
      // Lo llama el cron de Vercel con la clave del proyecto
      const esperado = env.CRON_SECRET;
      const dado = pedido.headers.get("authorization") ?? "";
      if (!esperado || !iguales(dado, `Bearer ${esperado}`))
        return respuesta(401, { error: "no-autorizado" });
      const ids = (await almacen.miembros(todos)).slice(0, MAXIMO_ENVIOS);
      const cuenta = {
        revisadas: ids.length,
        enviadas: 0,
        vencidas: 0,
        errores: 0,
      };
      const hoy = diaDe(ahora);
      // Una consulta por cotización y por ejecución
      const series = new Map<CasaMango, Promise<Dia[] | null>>();
      const dePronostico = (casa: CasaMango) => {
        if (!series.has(casa))
          series.set(
            casa,
            serie(casa).catch(() => null),
          );
        return series.get(casa)!;
      };
      for (let i = 0; i < ids.length; i += 25) {
        await Promise.all(
          ids.slice(i, i + 25).map(async (id) => {
            const clave = `${prefijo}:av:${id}`;
            const crudo = await almacen.leer(clave);
            if (!crudo) {
              // Se saca del índice solo si el registro sigue ausente, en un paso
              await almacen.quitarSiAusente(todos, id, clave);
              return;
            }
            const s = JSON.parse(crudo) as Suscripcion;
            // «Ya se sabe si el dólar subió»: solo si hay un valor publicado
            // después del de cada pronóstico que espera
            let dolarListo = false;
            if (s.tipos.includes("dolar"))
              for (const e of s.esperando ?? []) {
                const dias = await dePronostico(e.casa);
                if (dias?.some((d) => d.fecha > e.fecha)) dolarListo = true;
              }
            const aviso = elegirAviso(s, ahora, dolarListo);
            if (!aviso) return;
            // Reserva atómica del día: dos ejecuciones a la vez no mandan dos
            const turno = await almacen.contar(
              `${prefijo}:av:e:${id}:${hoy}`,
              90_000,
            );
            if (turno > 1) return;
            const r = await enviar(s, aviso, claves);
            if (r === "vencida") {
              cuenta.vencidas += 1;
              await almacen.borrar(clave);
              await almacen.quitarSiAusente(todos, id, clave);
              return;
            }
            if (r === "error") {
              cuenta.errores += 1;
              return;
            }
            cuenta.enviadas += 1;
            // Mientras esperaba al proveedor pudo haber una baja o un cambio:
            // se vuelve a leer y solo se tocan estos dos campos
            await actualizar(clave, (fresca) => {
              fresca.ultimoEnvio = hoy;
              fresca.sinAbrir += 1;
            });
          }),
        );
      }
      return respuesta(200, cuenta);
    }

    if (pedido.method !== "POST") return respuesta(405, { error: "metodo" });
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

    // Límites por IP (sin guardarla) y por día
    const quien = (await resumir(`${sal}:${ipDe(pedido.headers)}`)).slice(
      0,
      32,
    );
    const [tope, ventana] = (
      {
        suscribir: [30, 3600],
        baja: [30, 3600],
        abri: [60, 3600],
        probar: [6, 3600],
      } as Record<string, [number, number]>
    )[accion];
    const tramo = Math.floor(ahora / (ventana * 1000));
    const n = await almacen.contar(
      `${prefijo}:l:av:${accion}:${quien}:${tramo}`,
      ventana,
    );
    if (n > tope)
      return respuesta(
        429,
        { error: "limite" },
        { "retry-after": String(ventana) },
      );

    const hoy = diaDe(ahora);
    if (accion === "baja" || accion === "abri") {
      if (!endpointValido(cuerpo.endpoint))
        return respuesta(400, { error: "suscripcion" });
      const id = await claveDe(cuerpo.endpoint);
      const clave = `${prefijo}:av:${id}`;
      if (accion === "baja") {
        await almacen.borrar(clave);
        await almacen.quitarSiAusente(todos, id, clave);
        return respuesta(200, { ok: true });
      }
      await actualizar(clave, (x) => {
        x.sinAbrir = 0;
      });
      return respuesta(200, { ok: true });
    }

    const limpia = sanearSuscripcion(cuerpo);
    if (!limpia) return respuesta(400, { error: "suscripcion" });
    const id = await claveDe(limpia.endpoint);
    const clave = `${prefijo}:av:${id}`;
    const previa = await almacen.leer(clave);
    const antes = previa ? (JSON.parse(previa) as Suscripcion) : null;

    if (accion === "probar") {
      if (!antes) return respuesta(404, { error: "sin-suscripcion" });
      // Tampoco la prueba va en fechas de memoria ni de 22 a 9
      const hora = new Date(ahora - 3 * 3_600_000).getUTCHours();
      if (sensibleDeHoy(ahora) || hora < HORA_DESDE || hora >= HORA_HASTA)
        return respuesta(409, { error: "no-hoy" });
      // Cuenta y compara en un solo paso: dos pruebas a la vez no superan el tope
      const n = await almacen.contar(`${prefijo}:av:p:${id}:${hoy}`, 90_000);
      if (n > PRUEBAS_POR_DIA)
        return respuesta(429, { error: "limite-diario" });
      const r = await enviar(
        antes,
        {
          tipo: "prueba",
          titulo: "Mango",
          cuerpo: "Así van a llegar los avisos de Mango.",
        },
        claves,
      );
      if (r === "vencida") {
        await almacen.borrar(clave);
        await almacen.quitarSiAusente(todos, id, clave);
      }
      return respuesta(r === "ok" ? 200 : 502, { resultado: r });
    }

    // suscribir: sin ningún aviso pedido es lo mismo que darse de baja
    if (!limpia.tipos.length) {
      await almacen.borrar(clave);
      await almacen.quitarSiAusente(todos, id, clave);
      return respuesta(200, { ok: true });
    }
    let listo = false;
    // Solo la persona activando (alta) crea el registro; una sincronización
    // de un dispositivo que ya se dio de baja no lo recrea
    const alta = cuerpo.alta === true;
    for (let i = 0; i < 8 && !listo; i++) {
      const r = await actualizar(clave, (x) => {
        // Se conserva lo del servidor (último envío, pruebas); venir al juego
        // cuenta como haber abierto el aviso
        Object.assign(x, limpia, { sinAbrir: 0 });
      });
      if (r === "ok") listo = true;
      else if (r === "ocupado") break;
      else if (!alta) return respuesta(404, { error: "sin-suscripcion" });
      else {
        // Un registro anterior a las revisiones se reemplaza por el alta nueva
        const viejo = await almacen.leer(clave);
        if (viejo && typeof (JSON.parse(viejo) as Suscripcion).rev !== "number")
          await almacen.borrar(clave);
        listo = await almacen.crear(
          clave,
          JSON.stringify({
            ...limpia,
            // Cada alta empieza en una revisión propia: una escritura que
            // venía de un registro anterior del mismo endpoint nunca coincide
            rev: Math.floor(Math.random() * 1e12) + 1,
            ultimoEnvio: -1,
            sinAbrir: 0,
            pruebas: { dia: -1, n: 0 },
          } satisfies Suscripcion),
          VIGENCIA,
        );
      }
    }
    if (!listo) return respuesta(503, { error: "ocupado" });
    // Siempre se anota en el índice: así una pérdida del índice se corrige sola
    await almacen.agregarAlConjunto(todos, id);
    return respuesta(200, { ok: true });
  } catch {
    return respuesta(503, { error: "sin-avisos" });
  }
}
