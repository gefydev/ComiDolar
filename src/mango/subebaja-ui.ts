/** Pantalla de ¿Sube o baja? (DOM). Las reglas están en `subebaja.ts`. */
import { limite } from "@/lib/cotizaciones";
import {
  CASAS_MANGO,
  NOMBRES_MANGO,
  type CasaMango,
  type Estado,
} from "./guardado";
import { hayMinijuegos } from "./minijuegos";
import {
  LIMITE_S,
  PREMIO,
  fechaDe,
  leerSerie,
  pronosticar,
  puedePronosticar,
  resolver,
  ultimoDia,
  type Dia,
  type Eleccion,
  type Resuelto,
} from "./subebaja";

const pesos = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const dinero = (n: number) => `$${pesos.format(n)}`;
/** "2026-11-27" → "27/11" */
const diaMes = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;

const FLECHA: Record<Eleccion, string> = {
  sube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  baja: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7"/></svg>',
};

export interface OpcionesSubeBaja {
  dialogo: HTMLDialogElement;
  almacen: {
    leer: () => Estado;
    cambiar: <T>(f: (e: Estado) => T) => T;
  };
  /** Hora del servidor; null si todavía no se confirmó */
  hora: () => number | null;
  calmo: () => boolean;
  monto: (valor: number | string) => Node;
  exclusivo: <T>(accion: () => T) => Promise<T>;
  medir: (evento: string, datos?: object) => void;
  /** Muestra la sección y la enfoca */
  ver: (nombre: string, foco?: string) => void;
  /** Cada pantalla tiene su número: lo que llega tarde se descarta */
  sesion: () => number;
  /** Abre una pantalla nueva e invalida lo que estaba en curso */
  nueva: () => number;
  /** Hubo un pronóstico o un resultado: misiones y logros */
  alPronosticar: () => void;
  alResolver: () => void;
  /** La cotización con la que se arranca */
  casaInicial: () => CasaMango;
  pedir?: typeof fetch;
}

export function crearSubeBaja(o: OpcionesSubeBaja) {
  const { almacen } = o;
  const raiz = o.dialogo.querySelector<HTMLElement>("[data-mj=sb]")!;
  const cuerpo = raiz.querySelector<HTMLElement>("#m-sb-cuerpo")!;
  const titulo = raiz.querySelector<HTMLElement>("#m-sb-titulo")!;
  const mango = raiz.querySelector<HTMLElement>("#m-sb-mango")!;
  const aviso = raiz.querySelector<HTMLElement>("#m-sb-aviso")!;
  const series = new Map<CasaMango, Dia[]>();
  let reloj = 0;

  const pedir = o.pedir ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  /** La serie de una cotización, o null si no se pudo traer */
  async function traer(casa: CasaMango, fresca = false): Promise<Dia[] | null> {
    try {
      const res = await pedir(
        `/api/mango/serie?casa=${casa}${fresca ? "&fresca=1" : ""}`,
        { signal: limite(6000) },
      );
      if (!res.ok) return null;
      const cuerpo = Object(await res.json());
      // Una confirmación vale solo si el servidor consultó la fuente ahora
      if (fresca && cuerpo.fresca !== true) return null;
      const dias = leerSerie(cuerpo.dias);
      if (!dias.length) return null;
      series.set(casa, dias);
      return dias;
    } catch {
      return null;
    }
  }

  const el = <K extends keyof HTMLElementTagNameMap>(
    etiqueta: K,
    props: Partial<HTMLElementTagNameMap[K]> = {},
    ...hijos: (string | Node)[]
  ) => {
    const nodo = Object.assign(document.createElement(etiqueta), props);
    nodo.append(...hijos);
    return nodo;
  };

  const poner = (
    texto: string,
    cara: "" | "0" | "3" = "",
    nodos: Node[] = [],
  ) => {
    clearInterval(reloj);
    titulo.textContent = texto;
    mango.dataset.cara = cara;
    if (!cara) delete mango.dataset.cara;
    cuerpo.replaceChildren(...nodos);
  };

  const volver = (texto: string, accion: () => void, verde = false) =>
    el(
      "button",
      {
        type: "button",
        className: `boton ${verde ? "verde " : ""}ancho`,
        onclick: accion,
      },
      texto,
    );

  function mensaje(texto: string, detalle: string) {
    poner(texto, "", [el("p", {}, detalle)]);
    o.ver("sb", "#m-sb-titulo");
  }

  /** Mango dibujado en línea: último valor y, atrás, hasta 7 días */
  function minigrafico(dias: Dia[]) {
    const cv = el("canvas", { width: 56, height: 20 });
    const lista = dias.slice(-7);
    cv.setAttribute("role", "img");
    cv.setAttribute(
      "aria-label",
      `Últimos días: ${lista.map((d) => `${diaMes(d.fecha)} ${dinero(d.venta)}`).join(", ")}`,
    );
    const g = cv.getContext("2d");
    if (!g || lista.length < 2) return cv;
    const vs = lista.map((d) => d.venta);
    const lo = Math.min(...vs);
    const rango = Math.max(...vs) - lo || 1;
    const y = (v: number) => 17 - Math.round(((v - lo) / rango) * 14);
    g.fillStyle = "#8d7f63";
    g.fillRect(0, 19, 56, 1);
    g.fillStyle = "#10200f";
    lista.forEach((d, i) => {
      const x = Math.round((i * 53) / (lista.length - 1));
      if (i) {
        const px = Math.round(((i - 1) * 53) / (lista.length - 1)) + 3;
        const py = y(lista[i - 1].venta);
        for (let k = 0; k < 6; k++)
          g.fillRect(
            px + Math.round(((x - px) * k) / 6),
            Math.round(py + ((y(d.venta) - py) * k) / 6) + 1,
            1,
            1,
          );
      }
      g.fillRect(x, y(d.venta), 3, 3);
    });
    g.fillStyle = "#7ee58f";
    g.fillRect(53, y(lista[lista.length - 1].venta), 3, 3);
    return cv;
  }

  async function abrir() {
    const mia = o.nueva();
    const vigente = () => mia === o.sesion() && o.dialogo.open;
    const hora = o.hora();
    aviso.hidden = false;
    if (hora === null) {
      mensaje(
        "¿Sube o baja?",
        "Necesito la hora del servidor para jugar. Probá en un momento.",
      );
      return;
    }
    const estado0 = almacen.leer();
    if (!hayMinijuegos(estado0, hora)) {
      poner("Hoy no hay juegos", "", [el("p", {}, "Volvé más tarde.")]);
      aviso.hidden = true;
      o.ver("sb", "#m-sb-titulo");
      return;
    }
    poner("Buscando las cotizaciones…", "", [
      el("p", { className: "suave" }, "Un momento."),
    ]);
    o.ver("sb", "#m-sb-titulo");

    // Lo que esperaba resultado, con la serie de cada cotización
    const casas = new Set<CasaMango>(
      estado0.pronosticos.map((p) => p.casa).concat(o.casaInicial()),
    );
    await Promise.all([...casas].map((c) => traer(c)));
    if (!vigente()) return;
    const resueltos = await o.exclusivo(() =>
      almacen.cambiar((e) =>
        resolver(e, Object.fromEntries(series), o.hora() ?? hora),
      ),
    );
    if (!vigente()) return;
    for (const r of resueltos) {
      o.medir("subebaja_resultado", {
        casa: r.pronostico.casa,
        veredicto: r.veredicto,
        monedas: r.monedas,
      });
    }
    if (resueltos.length) o.alResolver();
    if (resueltos.length) return resultados(resueltos);
    await jugar(o.casaInicial(), mia);
  }

  function resultados(lista: Resuelto[]) {
    const total = lista.reduce((n, r) => n + r.monedas, 0);
    const unico = lista.length === 1 ? lista[0] : null;
    const cara = lista.some((r) => r.veredicto === "acerto") ? "0" : "";
    const lineas = lista.map((r) => {
      const p = r.pronostico;
      const dijo = p.eleccion === "sube" ? "sube" : "baja";
      const que =
        r.veredicto === "acerto"
          ? "acertaste"
          : r.veredicto === "igual"
            ? "quedó igual"
            : "no acertaste";
      return el(
        "div",
        { className: "mj-sb-dia" },
        el(
          "p",
          {},
          `Dólar ${NOMBRES_MANGO[p.casa].toLowerCase()}: dijiste ${dijo}; ` +
            `${diaMes(p.fecha)} ${dinero(p.venta)} → ${diaMes(r.siguiente.fecha)} ${dinero(r.siguiente.venta)}: ${que}.`,
        ),
      );
    });
    const premio = el("p", {});
    if (total > 0) premio.append("Ganaste ", o.monto(`+${total}`), ".");
    else if (lista.some((r) => r.veredicto === "acerto"))
      premio.append("Hoy ya juntaste el máximo de monedas de los minijuegos.");
    else premio.append("No perdés nada.");
    const casa = o.casaInicial();
    poner(
      unico
        ? unico.veredicto === "acerto"
          ? "¡Acertaste!"
          : unico.veredicto === "igual"
            ? "Quedó igual"
            : "Esta vez no"
        : `Se resolvieron ${lista.length} pronósticos`,
      cara,
      [
        ...lineas,
        premio,
        volver(
          "Hacer el pronóstico de hoy",
          () => void jugar(casa, o.nueva()),
          true,
        ),
      ],
    );
    o.ver("sb", "#m-sb-titulo");
  }

  async function jugar(casa: CasaMango, mia: number) {
    const vigente = () => mia === o.sesion() && o.dialogo.open;
    const hora = o.hora();
    if (hora === null) return;
    const serie = await traer(casa);
    if (!vigente()) return;
    if (!serie) {
      poner("No pude traer las cotizaciones", "", [
        el("p", {}, "Probá de nuevo en un rato."),
        volver("Reintentar", () => void jugar(casa, o.nueva())),
      ]);
      o.ver("sb", "#m-sb-titulo");
      return;
    }
    const estado = almacen.leer();
    const hoy = fechaDe(hora);
    const ultimo = ultimoDia(serie)!;
    const puede = puedePronosticar(estado, casa, serie, hoy);
    const nombre = NOMBRES_MANGO[casa].toLowerCase();

    const casasEl = el("div", { className: "mj-sb-casas" });
    casasEl.setAttribute("role", "group");
    casasEl.setAttribute("aria-label", "Cotización");
    for (const c of CASAS_MANGO) {
      const b = el(
        "button",
        {
          type: "button",
          onclick: () => void jugar(c, o.nueva()),
        },
        NOMBRES_MANGO[c],
      );
      b.setAttribute("aria-pressed", String(c === casa));
      casasEl.append(b);
    }
    const precio = el(
      "div",
      { className: "mj-sb-precio" },
      el(
        "div",
        {},
        el("small", {}, `Último cierre, ${diaMes(ultimo.fecha)} · venta`),
        el("strong", {}, dinero(ultimo.venta)),
      ),
      minigrafico(serie),
    );
    const pendiente = estado.pronosticos.find((p) => p.casa === casa);
    const nodos: Node[] = [
      el(
        "p",
        {},
        `¿El dólar ${nombre} va a cerrar más arriba o más abajo en el próximo cierre?`,
      ),
      casasEl,
      precio,
    ];
    if (pendiente)
      nodos.push(
        el(
          "p",
          { className: "suave" },
          `Tu pronóstico (${pendiente.eleccion === "sube" ? "sube" : "baja"}, desde ${diaMes(pendiente.fecha)}) se resuelve con el próximo valor.`,
        ),
      );
    if (!puede) {
      nodos.push(
        el(
          "p",
          {},
          estado.ultimoPronostico >= ultimo.fecha
            ? `Ya hiciste tu pronóstico de este día. El dólar ${nombre} no tiene valor nuevo todavía. Se juega cuando salga el próximo valor.`
            : "Hoy no hay una cotización nueva para jugar. Se juega cuando salga el próximo valor.",
        ),
      );
      poner("¿Sube o baja?", "", nodos);
      o.ver("sb", "#m-sb-titulo");
      return;
    }
    const dos = el("div", { className: "mj-sb-dos" });
    let decidiendo = false;
    for (const eleccion of ["sube", "baja"] as const) {
      const b = el("button", {
        type: "button",
        className: `boton ${eleccion === "sube" ? "verde" : ""}`,
      });
      b.innerHTML = `${FLECHA[eleccion]}${eleccion === "sube" ? "Sube" : "Baja"}`;
      b.onclick = () => {
        if (decidiendo || !vigente()) return;
        decidiendo = true;
        for (const boton of [
          ...casasEl.querySelectorAll("button"),
          ...dos.querySelectorAll("button"),
        ])
          boton.disabled = true;
        void elegir(casa, serie, eleccion, mia);
      };
      dos.append(b);
    }
    nodos.push(dos);
    let seg: HTMLElement | null = null;
    let barra: HTMLElement | null = null;
    if (o.calmo()) {
      nodos.push(el("p", { className: "suave" }, "Sin límite de tiempo."));
    } else {
      barra = el("i", {});
      seg = el("span", {}, String(LIMITE_S));
      nodos.push(
        el(
          "div",
          { className: "mj-hud" },
          el("span", { className: "mj-barra" }, barra),
          el("b", {}, seg, " s"),
        ),
      );
    }
    poner("¿Sube o baja?", "", nodos);
    o.ver("sb", "#m-sb-titulo");
    if (barra && seg) {
      const inicio = performance.now();
      reloj = window.setInterval(() => {
        const resta = Math.max(
          0,
          LIMITE_S * 1000 - (performance.now() - inicio),
        );
        barra!.style.transform = `scaleX(${resta / (LIMITE_S * 1000)})`;
        seg!.textContent = String(Math.ceil(resta / 1000));
        if (resta <= 0) {
          clearInterval(reloj);
          if (!vigente()) return;
          poner("Se acabó el tiempo", "3", [
            el(
              "p",
              {},
              "Hoy no hiciste pronóstico. No pasa nada: no se gastó nada.",
            ),
            volver("Probar de nuevo", () => void jugar(casa, o.nueva()), true),
          ]);
          o.ver("sb", "#m-sb-titulo");
        }
      }, 100);
    }
  }

  async function elegir(
    casa: CasaMango,
    serie: Dia[],
    eleccion: Eleccion,
    mia: number,
  ) {
    clearInterval(reloj);
    if (mia !== o.sesion() || !o.dialogo.open) return;
    const hora = o.hora();
    if (hora === null) return;
    // La serie que se ve puede ser vieja: antes de registrar se confirma que
    // el último cierre siga siendo el mismo
    const vigente = await traer(casa, true);
    if (mia !== o.sesion() || !o.dialogo.open) return;
    if (!vigente) {
      poner("No pude confirmar la cotización", "", [
        el("p", {}, "No registré tu pronóstico. Probá de nuevo en un rato."),
        volver("Reintentar", () => void jugar(casa, o.nueva()), true),
      ]);
      o.ver("sb", "#m-sb-titulo");
      return;
    }
    const visto = ultimoDia(serie);
    const ahoraDia = ultimoDia(vigente);
    // Mismo cierre y mismo precio que el jugador tenía a la vista
    if (ahoraDia?.fecha !== visto?.fecha || ahoraDia?.venta !== visto?.venta) {
      poner("Cambió la cotización", "", [
        el(
          "p",
          {},
          `El dólar ${NOMBRES_MANGO[casa].toLowerCase()} cambió mientras decidías. Tu pronóstico no se registró: mirá el precio de ahora y decidí de nuevo.`,
        ),
        volver(
          "Ver el precio de ahora",
          () => void jugar(casa, o.nueva()),
          true,
        ),
      ]);
      o.ver("sb", "#m-sb-titulo");
      return;
    }
    const p = await o.exclusivo(() =>
      almacen.cambiar((e) => pronosticar(e, casa, vigente, eleccion, hora)),
    );
    if (mia !== o.sesion() || !o.dialogo.open) return;
    if (!p) {
      // Otra pestaña ya lo hizo, o hoy no hay juegos
      mensaje(
        "¿Sube o baja?",
        "Ese pronóstico ya no se puede hacer. Volvé a los juegos.",
      );
      return;
    }
    o.medir("subebaja", { casa, eleccion });
    o.alPronosticar();
    poner(`Tu pronóstico: ${eleccion === "sube" ? "sube" : "baja"}`, "0", [
      el(
        "p",
        {},
        `Dólar ${NOMBRES_MANGO[casa].toLowerCase()}, último cierre ${diaMes(p.fecha)}: ${dinero(p.venta)}. Se resuelve con el próximo valor publicado.`,
      ),
      el(
        "p",
        { className: "suave" },
        `Si acertás, ganás ${PREMIO} monedas. Si no, no perdés nada.`,
      ),
    ]);
    o.ver("sb", "#m-sb-titulo");
  }

  /** Cuántos pronósticos esperan, para la tarjeta de la lista */
  const pendientes = () => almacen.leer().pronosticos.length;

  return { abrir, pendientes, detener: () => clearInterval(reloj) };
}
