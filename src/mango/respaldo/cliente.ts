/**
 * Respaldo desde el navegador: crea el código, sube los cambios (como mucho una
 * vez por minuto) y carga una partida. Nunca pone el código en la URL.
 */
import type { Estado, crearAlmacen } from "../guardado";
import { huella, limpiar, type Partida } from "./partida";

export const CADA_SUBIDA_MS = 60_000;

type Local = ReturnType<typeof crearAlmacen>;
export interface Copia {
  rev: number;
  partida: Partida;
}
export type Fallo = "codigo" | "limite" | "sin-conexion";

export function crearRespaldo(
  local: Local,
  opciones: {
    pedir?: typeof fetch;
    ahora?: () => number;
    /** Hay una copia más nueva, hecha en otro dispositivo */
    alConflicto?: (copia: Copia) => void;
  } = {},
) {
  const pedir =
    opciones.pedir ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const ahora = opciones.ahora ?? Date.now;
  let disponible: Promise<boolean> | null = null;
  let creando: Promise<string | null> | null = null;
  let subiendo = false;
  let ultima = 0;
  let enConflicto = false;

  async function llamar(accion: string, cuerpo: object, alSalir = false) {
    const res = await pedir(`/api/mango/${accion}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
      keepalive: alSalir,
    });
    return { estado: res.status, json: await res.json().catch(() => ({})) };
  }

  const hayServidor = () =>
    (disponible ??= pedir("/api/mango/estado")
      .then(async (r) => r.ok && (await r.json()).disponible === true)
      .catch(() => {
        // Sin conexión: se vuelve a preguntar la próxima
        disponible = null;
        return false;
      }));

  const anotar = (cambio: Partial<Estado["respaldo"]>) =>
    local.cambiar((e) => Object.assign(e.respaldo, cambio));

  /** El código de esta partida; lo crea si todavía no tiene. */
  function codigo(): Promise<string | null> {
    const { respaldo } = local.leer();
    if (respaldo.codigo) return Promise.resolve(respaldo.codigo);
    return (creando ??= (async () => {
      try {
        if (!(await hayServidor())) return null;
        const estado = local.leer();
        const partida = limpiar(estado)!;
        const { estado: http, json } = await llamar("crear", { partida });
        if (http !== 201) return null;
        // Otra pestaña pudo crear uno mientras tanto: vale el primero
        const previo = local.leer().respaldo.codigo;
        if (previo) return previo;
        anotar({
          codigo: json.codigo,
          rev: json.rev,
          huella: huella(partida),
          apagado: false,
          enviadas: [],
        });
        ultima = ahora();
        return json.codigo as string;
      } catch {
        return null;
      } finally {
        creando = null;
      }
    })());
  }

  const hayCambios = () => {
    const estado = local.leer();
    return (
      !!estado.respaldo.codigo && huella(estado) !== estado.respaldo.huella
    );
  };

  /** Sube si hay algo nuevo. `alSalir`: la página se está yendo. */
  async function subir(alSalir = false) {
    if (subiendo || enConflicto || !hayCambios()) return;
    if (!alSalir && ahora() - ultima < CADA_SUBIDA_MS) return;
    subiendo = true;
    ultima = ahora();
    try {
      const estado = local.leer();
      const { codigo, rev, enviadas } = estado.respaldo;
      const partida = limpiar(estado)!;
      const enviada = huella(partida);
      // Se anota antes de enviar: si la página se cierra, la respuesta se pierde
      const pendientes = [...enviadas.filter((h) => h !== enviada), enviada];
      // La primera sin respuesta se conserva: es la que pudo haber llegado
      anotar({
        enviadas:
          pendientes.length > 5
            ? [pendientes[0], ...pendientes.slice(-4)]
            : pendientes,
      });
      const { estado: http, json } = await llamar(
        "guardar",
        { codigo, rev, partida },
        alSalir,
      );
      if (http === 200)
        anotar({ rev: json.rev, huella: enviada, enviadas: [] });
      // Solo si lo dice la API: un 404 de otra cosa no borra el código
      else if (http === 404 && json.error === "codigo")
        // Se borró desde otro dispositivo: no se vuelve a crear sola
        anotar({
          codigo: null,
          rev: 0,
          huella: "",
          apagado: true,
          enviadas: [],
        });
      else if (http === 409 && json.partida) {
        // Otra pestaña de este navegador ya subió: no es un conflicto
        if (local.leer().respaldo.rev >= json.rev) return;
        const suya = huella(json.partida);
        if (suya === enviada || pendientes.includes(suya)) {
          // La copia es algo que subió este dispositivo: lo nuevo va enseguida
          anotar({ rev: json.rev, huella: suya, enviadas: [] });
          ultima = 0;
        } else {
          enConflicto = true;
          opciones.alConflicto?.(json as Copia);
        }
      }
    } catch {
      // Sin conexión: se reintenta después
    } finally {
      subiendo = false;
    }
  }

  /** Conflicto resuelto a favor de este dispositivo: pisa la copia. */
  async function quedarse(copia: Copia) {
    anotar({ rev: copia.rev, huella: "", enviadas: [] });
    enConflicto = false;
    ultima = 0;
    await subir();
  }

  async function buscar(codigo: string): Promise<Copia | Fallo> {
    try {
      const { estado: http, json } = await llamar("cargar", { codigo });
      if (http === 200 && limpiar(json.partida)) return json as Copia;
      if (http === 404) return "codigo";
      return http === 429 ? "limite" : "sin-conexion";
    } catch {
      return "sin-conexion";
    }
  }

  /**
   * Antes de reemplazar la partida: la deja guardada con su código. Devuelve
   * ese código, "nada" si no había progreso o "perdida" si no se pudo.
   */
  async function resguardar(): Promise<string> {
    const { jugados, acumulados, respaldo } = local.leer();
    if (!respaldo.codigo && jugados === 0 && acumulados === 0) return "nada";
    if (respaldo.apagado) return "perdida";
    const propio = await codigo();
    // Dos intentos: el primero puede ser solo ponerse al día con la copia
    for (let i = 0; i < 2 && hayCambios(); i++) {
      ultima = 0;
      await subir();
    }
    return propio && !hayCambios() ? propio : "perdida";
  }

  /** Reemplaza la partida de este dispositivo por la copia. */
  function aplicar(codigo: string, copia: Copia) {
    // Se vuelve a limpiar: lo que llega de afuera no se usa tal cual
    const partida = limpiar(copia.partida)!;
    local.cambiar((e) => {
      const previo = e.respaldo.codigo;
      const anterior =
        previo && previo !== codigo ? previo : e.respaldo.anterior;
      Object.assign(e, partida);
      e.respaldo = {
        codigo,
        rev: copia.rev,
        huella: huella(partida),
        apagado: false,
        enviadas: [],
        anterior,
      };
    });
    enConflicto = false;
  }

  async function borrar(): Promise<boolean> {
    const { codigo } = local.leer().respaldo;
    try {
      if (codigo && (await llamar("borrar", { codigo })).estado !== 200)
        return false;
      anotar({ codigo: null, rev: 0, huella: "", apagado: true });
      return true;
    } catch {
      return false;
    }
  }

  /** Después de borrar, pedir el código de nuevo lo vuelve a activar. */
  const reactivar = () => anotar({ apagado: false });

  return {
    hayServidor,
    codigo,
    subir,
    quedarse,
    buscar,
    resguardar,
    aplicar,
    borrar,
    reactivar,
    hayCambios,
  };
}
