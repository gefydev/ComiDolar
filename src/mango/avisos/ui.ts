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

  async function suscripcion() {
    if (!soporta()) return null;
    // Sin service worker registrado todavía no hay suscripción
    const reg = await navigator.serviceWorker.getRegistration("/");
    return reg ? reg.pushManager.getSubscription() : null;
  }

  /** Cuenta al servidor qué avisos quiere, cuándo vino y qué espera */
  async function sincronizar() {
    const e = estado();
    if (!e.avisos.length) return;
    try {
      const sub = await suscripcion();
      if (!sub || Notification.permission !== "granted") {
        // El navegador ya no deja avisar: queda apagado
        cambiar((x) => (x.avisos = []));
        return pintar();
      }
      await post("suscribir", {
        sub: sub.toJSON(),
        tipos: e.avisos,
        visita: hoy(),
        pronostico: e.pronosticos.length ? hoy() : null,
        racha: e.racha?.dias ?? 0,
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
      const r = await post("suscribir", {
        sub: sub.toJSON(),
        tipos: elegidos,
        visita: hoy(),
        pronostico: estado().pronosticos.length ? hoy() : null,
        racha: estado().racha?.dias ?? 0,
      });
      if (!r.ok) throw new Error("servidor");
      medir("avisos", { activos: elegidos.length });
      return true;
    } catch {
      cambiar((x) => (x.avisos = []));
      return false;
    }
  }

  async function apagar() {
    try {
      const sub = await suscripcion();
      if (sub) {
        await post("baja", { endpoint: sub.endpoint }).catch(() => {});
        await sub.unsubscribe();
      }
    } catch {
      /* igual queda apagado acá */
    }
    cambiar((x) => (x.avisos = []));
    medir("avisos", { activos: 0 });
  }

  async function pintar() {
    const e = estado();
    const publica = await claveDelServidor();
    const posible = soporta() && !!publica;
    // Si el navegador revocó el permiso, queda apagado
    if (e.avisos.length && soporta() && Notification.permission !== "granted")
      cambiar((x) => (x.avisos = []));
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
        "Como mucho uno por día y nunca de 22 a 9. Si no abrís 3 seguidos, Mango deja de avisar. Se guarda tu navegador, qué avisos querés y cuándo viniste por última vez; nada más.";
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
