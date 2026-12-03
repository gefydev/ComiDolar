/** Avisos al celular: sección de Ajustes y la oferta única (DOM). */
import type { Estado } from "../guardado";
import { NOMBRES, POR_DEFECTO, TIPOS, type TipoAviso } from "./reglas";

interface Opciones {
  estado: () => Estado;
  cambiar: (cambio: (estado: Estado) => void) => unknown;
  /** Día (de Buenos Aires) de hoy */
  hoy: () => number;
  /** Abre el diálogo con ese id (sin el prefijo `m-`) */
  abrir: (nombre: string) => void;
  medir: (evento: string, datos?: object) => void;
}

const API = "/api/mango/avisos/";

const aBytes = (base64url: string) => {
  const relleno = "=".repeat((4 - (base64url.length % 4)) % 4);
  const crudo = atob(
    (base64url + relleno).replace(/-/g, "+").replace(/_/g, "/"),
  );
  return Uint8Array.from(crudo, (c) => c.charCodeAt(0));
};

/** Si el navegador no contesta (sin servicio de avisos), se da por fallado */
const conTiempo = <T>(promesa: Promise<T>, ms: number) =>
  Promise.race([
    promesa,
    new Promise<never>((_, no) =>
      setTimeout(() => no(new Error("tiempo")), ms),
    ),
  ]);

/** Endpoint del dispositivo mientras la baja del servidor no esté confirmada */
const CLAVE_SUB = "mango.avisos-sub";
const leerSub = () => {
  try {
    return localStorage.getItem(CLAVE_SUB);
  } catch {
    return null;
  }
};
const guardarSub = (v: string | null) => {
  try {
    if (v) localStorage.setItem(CLAVE_SUB, v);
    else localStorage.removeItem(CLAVE_SUB);
  } catch {
    /* sin almacenamiento: no hay reintento */
  }
};

const soporta = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

export function crearAvisos({ estado, cambiar, hoy, abrir, medir }: Opciones) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(`m-${id}`) as T;
  const activo = $<HTMLInputElement>("avisos-activo");
  const tipos = $("avisos-tipos");
  const prueba = $<HTMLButtonElement>("avisos-prueba");
  const nota = $("avisos-nota");

  /** La clave pública del servidor; null si no hay avisos disponibles */
  let clave: string | null | undefined;
  async function claveDelServidor() {
    if (clave !== undefined) return clave;
    try {
      const r = await fetch(`${API}clave`, { cache: "no-store" });
      const j = (await r.json()) as { disponible?: boolean; publica?: string };
      clave = r.ok && j.disponible && j.publica ? j.publica : null;
    } catch {
      // Sin conexión no se sabe: se vuelve a preguntar la próxima vez
      return null;
    }
    return clave;
  }

  const post = (accion: string, cuerpo: object) =>
    fetch(API + accion, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
    });

  /**
   * Los pedidos que cambian algo en el servidor (alta, cambios, baja) salen de
   * a uno y en orden: una baja nunca se adelanta a un alta que ya salió, ni
   * un alta pendiente sale después de apagar.
   */
  let cola: Promise<unknown> = Promise.resolve();
  const enSerie = <T>(hacer: () => Promise<T>): Promise<T> => {
    const p = cola.then(hacer, hacer);
    cola = p.catch(() => {});
    return p;
  };

  async function suscripcion() {
    if (!soporta()) return null;
    // Sin service worker registrado todavía no hay suscripción
    const reg = await navigator.serviceWorker.getRegistration("/");
    return reg ? reg.pushManager.getSubscription() : null;
  }

  /** Los pronósticos que esperan resultado: el servidor mira si ya hay valor nuevo */
  const esperando = () =>
    estado().pronosticos.map((p) => ({ casa: p.casa, fecha: p.fecha }));

  /**
   * Da de baja este dispositivo: primero en el navegador (así ningún aviso
   * llega) y después en el servidor. Si el servidor no confirma, el endpoint
   * queda guardado y se reintenta la próxima vez.
   */
  async function darDeBaja(): Promise<boolean> {
    let sub: PushSubscription | null = null;
    try {
      sub = await suscripcion();
    } catch {
      /* igual se intenta con el endpoint guardado */
    }
    const endpoint = leerSub() ?? sub?.endpoint ?? null;
    if (sub) guardarSub(sub.endpoint);
    try {
      await sub?.unsubscribe();
    } catch {
      /* el servidor la borra solo al ver que ya no existe */
    }
    if (!endpoint) return true;
    try {
      const r = await enSerie(() => post("baja", { endpoint }));
      // 400: el endpoint no sirve, no hay nada que borrar
      if (!r.ok && r.status !== 400) return false;
    } catch {
      return false;
    }
    guardarSub(null);
    return true;
  }

  /** Cuenta al servidor qué avisos quiere, cuándo vino y qué espera */
  async function sincronizar() {
    const e = estado();
    if (!e.avisos.length) {
      // Una baja que no llegó al servidor se reintenta
      if (leerSub() && (await darDeBaja())) await pintar();
      return;
    }
    try {
      const sub = await suscripcion();
      if (!sub || Notification.permission !== "granted") {
        // El navegador ya no deja avisar: queda apagado y se avisa al servidor
        cambiar((x) => (x.avisos = []));
        await darDeBaja();
        return pintar();
      }
      guardarSub(sub.endpoint);
      const cuerpo = () => ({
        sub: sub.toJSON(),
        tipos: estado().avisos,
        visita: hoy(),
        esperando: esperando(),
        racha: estado().racha?.dias ?? 0,
      });
      await enSerie(async () => {
        // Si se apagó mientras esperaba el turno, ya no hay nada que contar
        if (!estado().avisos.length) return;
        const r = await post("suscribir", cuerpo());
        // El servidor no la tiene (venció): si sigue prendido acá, se da de
        // alta; si se apagó mientras tanto, no se recrea nada. La baja espera
        // su turno detrás de este pedido.
        if (r.status === 404 && estado().avisos.length)
          await post("suscribir", { ...cuerpo(), alta: true });
      });
    } catch {
      /* sin conexión: se intenta de nuevo la próxima vez */
    }
  }

  /** Pide permiso, suscribe y guarda; false si no se pudo */
  async function activar(elegidos: TipoAviso[]) {
    const publica = await claveDelServidor();
    if (!soporta() || !publica) return false;
    const permiso =
      Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;
    medir("avisos_permiso", { respuesta: permiso });
    if (permiso !== "granted") return false;
    try {
      // El mismo service worker del sitio (public/sw.js); registrarlo de nuevo no cambia nada
      await navigator.serviceWorker.register("/sw.js");
      const reg = await conTiempo(navigator.serviceWorker.ready, 10_000);
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await conTiempo(
          reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: aBytes(publica),
          }),
          20_000,
        ));
      cambiar((x) => (x.avisos = elegidos));
      guardarSub(sub.endpoint);
      const r = await enSerie(() =>
        post("suscribir", {
          alta: true,
          sub: sub.toJSON(),
          tipos: elegidos,
          visita: hoy(),
          esperando: esperando(),
          racha: estado().racha?.dias ?? 0,
        }),
      );
      if (!r.ok) throw new Error("servidor");
      medir("avisos", { activos: elegidos.length });
      return true;
    } catch {
      cambiar((x) => (x.avisos = []));
      return false;
    }
  }

  async function apagar() {
    cambiar((x) => (x.avisos = []));
    await darDeBaja();
    medir("avisos", { activos: 0 });
  }

  async function pintar() {
    const e = estado();
    const publica = await claveDelServidor();
    const posible = soporta() && !!publica;
    // Si el navegador revocó el permiso, queda apagado
    if (e.avisos.length && soporta() && Notification.permission !== "granted") {
      cambiar((x) => (x.avisos = []));
      void darDeBaja();
    }
    const hay = estado().avisos;
    activo.disabled = !posible;
    activo.checked = posible && hay.length > 0;
    tipos.hidden = !activo.checked;
    prueba.hidden = !activo.checked;
    tipos.replaceChildren(
      ...TIPOS.map((t) => {
        const etiqueta = document.createElement("label");
        etiqueta.className = "campo libreta-ajuste";
        const texto = document.createElement("span");
        texto.textContent = NOMBRES[t];
        const casilla = document.createElement("input");
        casilla.type = "checkbox";
        casilla.checked = hay.includes(t);
        casilla.dataset.tipo = t;
        etiqueta.append(texto, casilla);
        return etiqueta;
      }),
    );
    if (!soporta())
      nota.textContent =
        "Este navegador no permite avisos. En iPhone solo llegan si agregás ComiDólar a la pantalla de inicio.";
    else if (clave === null)
      nota.textContent = "Los avisos todavía no están disponibles.";
    else if (Notification.permission === "denied")
      nota.textContent =
        "Bloqueaste los avisos en el navegador. Para activarlos, permitilos en la configuración del sitio.";
    else if (hay.length)
      nota.textContent =
        "Como mucho uno por día y nunca de 22 a 9. Si no abrís 3 seguidos, Mango deja de avisar. Guardamos lo necesario para mandarlos. El detalle está en Privacidad.";
    else if (leerSub())
      nota.textContent =
        "Quedaron apagados en este celular. Falta confirmar la baja en el servidor: se reintenta sola al volver al juego.";
    else
      nota.textContent =
        "Están apagados. Si los prendés, el navegador te va a pedir permiso.";
  }

  activo.onchange = async () => {
    activo.disabled = true;
    if (activo.checked) {
      if (!(await activar(POR_DEFECTO)))
        nota.textContent =
          Notification.permission === "denied"
            ? "No diste permiso: los avisos siguen apagados."
            : "No se pudieron activar los avisos. Probá de nuevo más tarde.";
      await pintar();
      if (!estado().avisos.length) activo.checked = false;
      return;
    }
    await apagar();
    await pintar();
  };
  tipos.onchange = async (ev) => {
    const casilla = ev.target as HTMLInputElement;
    const t = casilla.dataset.tipo as TipoAviso | undefined;
    if (!t) return;
    const elegidos = TIPOS.filter((x) =>
      x === t ? casilla.checked : estado().avisos.includes(x),
    );
    // Sin ningún tipo es lo mismo que apagarlos
    if (!elegidos.length) {
      await apagar();
      return pintar();
    }
    cambiar((x) => (x.avisos = elegidos));
    await sincronizar();
    medir("avisos", { activos: elegidos.length });
  };
  prueba.onclick = async () => {
    prueba.disabled = true;
    nota.textContent = "Mandando un aviso de prueba…";
    try {
      const sub = await suscripcion();
      if (!sub) throw new Error("sin suscripción");
      const r = await post("probar", {
        sub: sub.toJSON(),
        tipos: estado().avisos,
        visita: hoy(),
      });
      nota.textContent = r.ok
        ? "Listo: en unos segundos te llega un aviso."
        : r.status === 429
          ? "Ya mandaste varias pruebas hoy. Probá mañana."
          : r.status === 409
            ? "Hoy no mandamos avisos (fecha de memoria o entre las 22 y las 9). Probá en otro momento."
            : "No se pudo mandar el aviso de prueba.";
    } catch {
      nota.textContent = "No se pudo mandar el aviso de prueba.";
    } finally {
      prueba.disabled = false;
    }
  };

  // --- Oferta única, después de varios días jugados ---
  const sí = $<HTMLButtonElement>("avisos-si");
  const no = $<HTMLButtonElement>("avisos-no");
  const oferta = $<HTMLDialogElement>("avisos-oferta");
  sí.onclick = async () => {
    sí.disabled = no.disabled = true;
    const ok = await activar(POR_DEFECTO);
    oferta.close();
    medir("avisos_oferta", { acepto: ok });
    await pintar();
    sí.disabled = no.disabled = false;
  };
  no.onclick = () => {
    oferta.close();
    medir("avisos_oferta", { acepto: false });
  };

  return {
    pintar,
    sincronizar,
    /** ¿Corresponde ofrecerlos? Solo si se pueden usar */
    async puedeOfrecer() {
      const e = estado();
      if (e.avisosOfrecidos || e.avisos.length) return false;
      if (!soporta() || Notification.permission !== "default") return false;
      return !!(await claveDelServidor());
    },
    ofrecer() {
      cambiar((x) => (x.avisosOfrecidos = true));
      abrir("avisos-oferta");
    },
  };
}
