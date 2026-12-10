/** Pantallas del viaje en el tiempo: elegir destino, confirmar y resultado. */
import type { crearAlmacen } from "./guardado";
import {
  DESTINOS,
  EVENTOS,
  POR_SEMANA,
  PRECIO,
  SIN_NADA_PARA_RED,
  chances,
  disponibles,
  puedeViajar,
  redActiva,
  tramo,
  type Fin,
  type Motivo,
} from "./travesia";
import { tramoDe } from "./escena";
import type { Datos } from "./tipos";

const porcentaje = (p: number) => `${Math.round(p * 100)} %`;
const epoca = (destino: number) => tramo(destino).join("-");

export function crearTravesia(o: {
  almacen: ReturnType<typeof crearAlmacen>;
  datos: Datos;
  monto: (valor: number | string) => Node;
  abrir: () => void;
  /** Hora en la que se calculan los límites; el servidor manda al pagar */
  ahora: () => number;
  alConfirmar: (destino: number) => void;
  /** `inicio`: el viaje que se confirmó, para no cancelar otro */
  alVolverAntes: (inicio?: number) => void;
}) {
  const { almacen, datos, monto } = o;
  const dialogo = document.getElementById("m-travesia") as HTMLDialogElement;
  const cuerpo = document.getElementById("m-travesia-cuerpo")!;
  const titulo = document.getElementById("m-travesia-titulo")!;

  const crear = <K extends keyof HTMLElementTagNameMap>(
    etiqueta: K,
    texto = "",
    clase = "",
  ) => {
    const el = document.createElement(etiqueta);
    el.textContent = texto;
    if (clase) el.className = clase;
    return el;
  };
  const boton = (texto: string, clase: string, accion: () => void) => {
    const el = crear("button", texto, clase);
    el.type = "button";
    el.onclick = accion;
    return el;
  };
  const cerrar = () => dialogo.close();

  /** Pone la pantalla y deja el foco donde corresponde */
  function ver(
    nombre: string,
    hijos: Node[],
    foco: (HTMLElement | null) | "titulo" = "titulo",
  ) {
    titulo.textContent = nombre;
    cuerpo.replaceChildren(...hijos);
    if (!dialogo.open) o.abrir();
    dialogo.scrollTop = 0;
    (foco === "titulo" ? titulo : foco)?.focus();
  }

  const mensaje = (motivo: Motivo, faltan: number): string =>
    ({
      ok: "Viajar",
      activo: "Ya estás de viaje",
      tutorial: "Terminá el tutorial",
      monedas: `Te faltan ${faltan} monedas`,
      hoy: "Ya viajaste hoy",
      semana: `Ya hiciste ${POR_SEMANA} viajes esta semana`,
      "sin-piezas": "Sin piezas por ahora. Volvé más tarde.",
      "sin-historias": "Todavía sin historias",
      destino: "No disponible",
    })[motivo];

  function fila(destino: number) {
    const estado = almacen.leer();
    const motivo = puedeViajar(estado, destino, o.ahora(), datos);
    const quedan = disponibles(estado, destino, datos.accesorios).length;
    const lugar = tramoDe(datos, DESTINOS[destino])?.lugar ?? "";
    const escena = tramoDe(datos, DESTINOS[destino])?.id;
    const li = crear("li");
    const img = crear("img");
    img.src = `/mango/viaje/mini-${escena}.png`;
    img.alt = "";
    img.width = 96;
    img.height = 80;
    const texto = crear("div");
    texto.append(
      crear("strong", `${epoca(destino)} · ${lugar}`),
      crear(
        "small",
        quedan
          ? `Quedan ${quedan} piezas de época de este destino`
          : "Ya tenés todas las piezas de época de este destino",
      ),
    );
    const mias = chances(quedan, redActiva(estado));
    const normales = chances(EVENTOS, false);
    // Con pocas piezas o con la red las cuentas cambian: se dicen antes de pagar
    if (quedan && mias.some((p, i) => Math.abs(p - normales[i]) > 1e-9))
      texto.append(
        crear(
          "small",
          quedan < EVENTOS
            ? `Queda una sola: como mucho volvés con una (${porcentaje(mias[1])}, o ninguna ${porcentaje(mias[0])}).`
            : `Esta vez: ${porcentaje(mias[2])} de dos piezas y ${porcentaje(mias[1])} de una.`,
        ),
      );
    const accion = boton(
      mensaje(motivo, PRECIO - estado.monedas),
      motivo === "ok" ? "boton verde" : "boton",
      () => confirmarViaje(destino),
    );
    accion.disabled = motivo !== "ok";
    accion.dataset.foco = `viajar-${destino}`;
    accion.setAttribute(
      "aria-label",
      motivo === "ok"
        ? `Viajar a ${epoca(destino)}`
        : `${epoca(destino)}: ${mensaje(motivo, PRECIO - estado.monedas)}`,
    );
    const acciones = crear("div", "", "acciones");
    acciones.append(accion);
    li.append(img, texto, acciones);
    return li;
  }

  /** La lista abierta, para repintarla si una descarga termina con el menú abierto */
  let listaAbierta: HTMLElement | null = null;
  function repintar() {
    if (!dialogo.open || !listaAbierta?.isConnected) return;
    const foco = (document.activeElement as HTMLElement | null)?.dataset?.foco;
    listaAbierta.replaceChildren(...DESTINOS.map((_, i) => fila(i)));
    if (foco)
      listaAbierta
        .querySelector<HTMLElement>(`[data-foco="${foco}"]`)
        ?.focus({ preventScroll: true });
  }

  function elegir(aviso = "") {
    const estado = almacen.leer();
    const base = chances(EVENTOS, false);
    const saldo = crear("p");
    saldo.append("Tenés ", monto(estado.monedas));
    const explicacion = crear("p");
    explicacion.append(
      "Pagás ",
      monto(PRECIO),
      " y Mango va por 2 eventos. Puede volver con dos piezas de época, con una o con ninguna.",
    );
    const lista = crear("ul", "", "ropero destinos");
    lista.append(...DESTINOS.map((_, i) => fila(i)));
    listaAbierta = lista;
    const alerta = crear("p", aviso, "error");
    alerta.setAttribute("role", "alert");
    ver("Viajar en el tiempo", [
      alerta,
      saldo,
      explicacion,
      crear(
        "p",
        `${porcentaje(base[2])} de dos piezas · ${porcentaje(base[1])} de una · ${porcentaje(base[0])} de ninguna.`,
        "chances",
      ),
      crear(
        "p",
        redActiva(estado)
          ? `Ya van ${SIN_NADA_PARA_RED} viajes sin nada. El próximo trae al menos una pieza.`
          : `Después de ${SIN_NADA_PARA_RED} viajes seguidos sin nada, el siguiente trae al menos una pieza.`,
        "suave",
      ),
      crear("p", "Un viaje por día y dos por semana.", "suave"),
      lista,
      crear(
        "p",
        "Las monedas no se venden. Viajar es una apuesta: a veces sale, a veces no.",
        "suave",
      ),
      boton("Cancelar", "boton ancho", cerrar),
    ]);
  }

  function confirmarViaje(destino: number) {
    const si = boton("Viajar", "boton verde entero", () => {
      cerrar();
      o.alConfirmar(destino);
    });
    const no = boton("Cancelar", "boton entero", () => elegir());
    const aviso = crear("p");
    aviso.append(
      `¿Viajar a ${epoca(destino)} por `,
      monto(PRECIO),
      "? Las monedas no se devuelven.",
    );
    const menu = crear("div", "", "menu");
    menu.append(si, no);
    ver("Confirmá el viaje", [aviso, menu], no);
  }

  /** Viaje al que se refiere la pantalla de "volver antes" que está abierta */
  let antesDe: number | null = null;

  function volverAntes() {
    antesDe = almacen.leer().travesia?.inicio ?? null;
    const seguir = boton("Seguir viajando", "boton verde entero", cerrar);
    const volver = boton("Volver ahora", "boton entero", () => {
      cerrar();
      o.alVolverAntes(antesDe ?? undefined);
    });
    const menu = crear("div", "", "menu");
    menu.append(seguir, volver);
    ver(
      "¿Volver antes?",
      [
        crear(
          "p",
          "Perdés el resto del viaje. Lo que ya conseguiste se queda con vos.",
        ),
        menu,
      ],
      seguir,
    );
  }

  function resultado(fin: Fin) {
    const nombres = fin.piezas.map(
      (id) => datos.accesorios.find((a) => a.id === id)?.nombre ?? id,
    );
    const de = epoca(fin.destino);
    let nombre: string;
    let texto: string;
    if (fin.antes) {
      nombre = "Mango volvió antes";
      texto = nombres.length
        ? `Se trajo ${nombres.join(" y ")} de ${de}.`
        : "Esta vez no trajo nada, pero volvió sano.";
    } else if (nombres.length === 2) {
      nombre = "¡Salió bien!";
      texto = `Mango volvió con dos piezas de ${de}: ${nombres[0]} y ${nombres[1]}.`;
    } else if (nombres.length === 1) {
      nombre = "Salió más o menos";
      texto = `Mango volvió con una pieza de ${de}: ${nombres[0]}. Ni ganaste mucho ni perdiste feo.`;
    } else {
      nombre = "Esta vez no salió nada";
      texto =
        "Mango volvió sano y con ganas de otra historia. A veces la apuesta no sale.";
    }
    const seguir = boton("Seguir", "boton verde ancho", cerrar);
    ver(nombre, [crear("p", texto), seguir], seguir);
  }

  dialogo.addEventListener("close", () => {
    antesDe = null;
    cuerpo.replaceChildren();
  });

  /** Otra pestaña terminó o cambió el viaje: la confirmación quedó vieja */
  function revisar() {
    if (
      dialogo.open &&
      antesDe !== null &&
      almacen.leer().travesia?.inicio !== antesDe
    )
      cerrar();
  }

  return { elegir, repintar, volverAntes, resultado, revisar };
}
