/** Pantalla "Pasar a otro dispositivo" (diseño: diseno/ui/ajustes.html). */
import type { crearAlmacen } from "./guardado";
import type { Copia, crearRespaldo } from "./respaldo/cliente";
import { normalizarCodigo } from "./respaldo/codigo";

type Vista =
  | "inicio"
  | "qr"
  | "enlace"
  | "cargar"
  | "confirmar"
  | "listo"
  | "conflicto"
  | "borrar";

const EJEMPLO = "MANGO-7F3K-9QXD";
const MENSAJES = {
  codigo: `Ese código no es válido. Revisalo: tiene que verse como ${EJEMPLO}.`,
  limite: "Probaste muchas veces. Esperá unos minutos y volvé a intentar.",
  "sin-conexion": "No pude conectarme. Probá de nuevo en un rato.",
};

export const enlaceDe = (codigo: string) =>
  `${location.origin}/mango#c=${codigo}`;

export async function copiar(texto: string, boton: HTMLElement) {
  const antes = boton.textContent;
  try {
    await navigator.clipboard.writeText(texto);
    boton.textContent = "Copiado";
  } catch {
    boton.textContent = "No se pudo copiar";
  }
  setTimeout(() => (boton.textContent = antes), 2000);
}

export function crearTransferir(
  local: ReturnType<typeof crearAlmacen>,
  respaldo: ReturnType<typeof crearRespaldo>,
  abrirDialogo: () => void,
  medir: (accion: string) => void,
) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(`m-t-${id}`) as T;
  const dialogo = document.getElementById("m-transferir") as HTMLDialogElement;
  const entrada = $<HTMLInputElement>("entrada");

  let pendiente: { codigo: string; copia: Copia } | null = null;
  let copiaAjena: Copia | null = null;
  let mostrado = false;

  function ver(vista: Vista) {
    for (const seccion of dialogo.querySelectorAll<HTMLElement>("[data-vista]"))
      seccion.hidden = seccion.dataset.vista !== vista;
    $("atras").hidden = ["inicio", "listo", "conflicto"].includes(vista);
    abrirDialogo();
    dialogo.scrollTop = 0;
    const titulo = dialogo.querySelector<HTMLElement>(
      `[data-vista="${vista}"] h2`,
    );
    titulo?.focus();
  }

  const avisar = (texto: string) => ($("aviso").textContent = texto);

  /** El código de la partida, creándolo si hace falta */
  async function conCodigo(usar: (codigo: string) => void) {
    avisar("");
    respaldo.reactivar();
    const codigo = await respaldo.codigo();
    if (!codigo) return avisar(MENSAJES["sin-conexion"]);
    pintarCodigo();
    usar(codigo);
  }

  function pintarCodigo() {
    const { codigo } = local.leer().respaldo;
    $("caja").hidden = !codigo || !mostrado;
    $("codigo").textContent = codigo ?? "";
    $("borrar").hidden = !codigo;
    const { anterior } = local.leer().respaldo;
    $("anterior").hidden = !anterior;
    $("anterior").textContent = anterior
      ? `Tu partida anterior quedó con el código ${anterior}.`
      : "";
  }

  function inicio() {
    avisar("");
    pintarCodigo();
    ver("inicio");
  }

  async function qr(codigo: string) {
    const { default: qrcode } = await import("qrcode-generator");
    const q = qrcode(0, "M");
    q.addData(enlaceDe(codigo));
    q.make();
    const n = q.getModuleCount();
    const lienzo = $<HTMLCanvasElement>("lienzo");
    const margen = 4;
    lienzo.width = lienzo.height = n + margen * 2;
    const g = lienzo.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, lienzo.width, lienzo.height);
    g.fillStyle = "#141414";
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        if (q.isDark(y, x)) g.fillRect(x + margen, y + margen, 1, 1);
    ver("qr");
    medir("qr");
  }

  /** Busca la copia y pide confirmación antes de reemplazar */
  async function proponer(texto: string) {
    const error = $("error");
    const mostrarError = (mensaje: string) => {
      error.textContent = mensaje;
      entrada.setAttribute("aria-invalid", "true");
      entrada.focus();
    };
    error.textContent = "";
    entrada.removeAttribute("aria-invalid");
    const codigo = normalizarCodigo(texto);
    if (!codigo) return mostrarError(MENSAJES.codigo);
    const boton = $<HTMLButtonElement>("buscar");
    boton.disabled = true;
    let copia = await respaldo.buscar(codigo);
    if (typeof copia === "string") {
      boton.disabled = false;
      return mostrarError(MENSAJES[copia]);
    }
    const propio = local.leer().respaldo.codigo;
    let previa = "nada";
    if (propio !== codigo) previa = await respaldo.resguardar();
    else if (respaldo.hayCambios()) {
      // Es el código propio: primero sube lo pendiente y relee la copia
      previa = await respaldo.resguardar();
      if (previa !== "perdida") {
        previa = "nada";
        const alDia = await respaldo.buscar(codigo);
        if (typeof alDia !== "string") copia = alDia;
      }
    }
    boton.disabled = false;
    pendiente = { codigo, copia };
    const queda =
      previa === "nada"
        ? ""
        : previa === "perdida"
          ? "La partida de ahora no se pudo guardar: se pierde. "
          : `La partida de ahora queda guardada con el código ${previa}: anotalo si querés volver. `;
    $("pregunta").textContent =
      `Esto reemplaza la partida de este dispositivo. ${queda}Cargá solo códigos tuyos: quien lo tenga puede ver y cambiar la partida. ¿Querés cargar la del código ${codigo}?`;
    ver("confirmar");
  }

  function cargar(codigo: string, copia: Copia) {
    respaldo.aplicar(codigo, copia);
    medir("cargar");
    ver("listo");
    // Todo el juego vuelve a leer la partida nueva
    dialogo.addEventListener("close", () => location.reload(), { once: true });
  }

  $("mostrar").onclick = () =>
    conCodigo(() => {
      mostrado = true;
      pintarCodigo();
      medir("codigo");
    });
  $("copiar-codigo").onclick = (e) => {
    const boton = e.currentTarget as HTMLElement;
    void conCodigo((c) => copiar(c, boton));
  };
  $("ver-qr").onclick = () => conCodigo((c) => void qr(c));
  $("ver-enlace").onclick = () =>
    conCodigo((c) => {
      $("enlace").textContent = enlaceDe(c);
      ver("enlace");
    });
  $("copiar-enlace").onclick = (e) => {
    copiar($("enlace").textContent!, e.currentTarget as HTMLElement);
    medir("enlace");
  };
  $("ir-cargar").onclick = () => {
    entrada.value = "";
    $("error").textContent = "";
    entrada.removeAttribute("aria-invalid");
    ver("cargar");
    entrada.focus();
  };
  $<HTMLFormElement>("formulario").onsubmit = (e) => {
    e.preventDefault();
    void proponer(entrada.value);
  };
  $("reemplazar").onclick = () =>
    pendiente && cargar(pendiente.codigo, pendiente.copia);
  $("cancelar").onclick = inicio;
  $("atras").onclick = inicio;
  $("borrar").onclick = () => ver("borrar");
  $("borrar-si").onclick = async () => {
    const ok = await respaldo.borrar();
    mostrado = false;
    inicio();
    avisar(ok ? "Borramos tu copia." : MENSAJES["sin-conexion"]);
  };
  $("borrar-no").onclick = inicio;
  $("usar-copia").onclick = () => {
    const { codigo } = local.leer().respaldo;
    if (codigo && copiaAjena) cargar(codigo, copiaAjena);
  };
  $("quedarme").onclick = () => {
    if (copiaAjena) void respaldo.quedarse(copiaAjena);
    copiaAjena = null;
    dialogo.close();
  };

  return {
    abrir: () => {
      mostrado = false;
      // Un conflicto cerrado sin elegir sigue pendiente
      if (copiaAjena) ver("conflicto");
      else inicio();
    },
    /** Abierto desde el enlace o el QR de otro dispositivo */
    desdeEnlace: async (codigo: string) => {
      entrada.value = codigo;
      ver("cargar");
      await proponer(codigo);
    },
    conflicto: (copia: Copia) => {
      copiaAjena = copia;
      ver("conflicto");
    },
  };
}
