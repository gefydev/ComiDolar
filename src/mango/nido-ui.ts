/** El nido del hornero: ver el nivel, el perchero y mejorarlo (DOM). */
import type { Estado } from "./guardado";
import {
  COLGADORES,
  NIVELES,
  PERCHERO,
  colgadas,
  puedeMejorar,
  siguiente,
} from "./nido";
import nido from "./contenido/nido.json";
import type { Accesorio } from "./tipos";

const ARTE = "/mango/nido/";
const [ANCHO, ALTO] = nido.tamano;
const numeros = new Intl.NumberFormat("es-AR");

const NOTAS = [
  "Todavía no hay nido. Acá va a ir el primero: falta juntar barro.",
  "Una base de barro sobre el poste.",
  "Las paredes empiezan a subir.",
  "Ya tiene cúpula y entrada.",
  "Puerta y perchero: cuelgan tus últimas tres piezas.",
  "Banderines, farolito y una maceta.",
  "Un segundo piso. Mango no se mudó, se agrandó.",
];

const FALTA = {
  "faltan-monedas": "Te faltan monedas para mejorar el nido.",
  "faltan-barro": "Te falta barro para mejorar el nido.",
  completo: "El nido ya está completo.",
  ok: "",
} as const;

interface Opciones {
  estado: () => Estado;
  accesorios: Accesorio[];
  /** Archivo del ícono de la pieza, si lo tiene */
  icono: (id: string) => string | undefined;
  abrir: () => void;
  /** Gasta y guarda; devuelve el resultado */
  mejorar: () => Promise<keyof typeof FALTA>;
}

const cargar = (url: string) =>
  new Promise<HTMLImageElement | null>((listo) => {
    const imagen = new Image();
    imagen.onload = () => listo(imagen);
    imagen.onerror = () => listo(null);
    imagen.src = url;
  });

export function crearNido({
  estado,
  accesorios,
  icono,
  abrir,
  mejorar,
}: Opciones) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(`m-nido-${id}`) as T;
  const dialogo = document.getElementById("m-nido") as HTMLDialogElement;
  const lienzo = $<HTMLCanvasElement>("lienzo");
  const boton = $<HTMLButtonElement>("mejorar");
  const imagenes = new Map<string, Promise<HTMLImageElement | null>>();
  const imagen = (url: string) => {
    if (!imagenes.has(url)) imagenes.set(url, cargar(url));
    return imagenes.get(url)!;
  };
  let pintando = 0;
  let ocupado = false;
  // Tras mejorar, un clic repetido (doble clic o toque) no compra el siguiente
  // nivel sin que se haya visto el nuevo: el botón espera un momento
  const ESPERA_MS = 800;
  let bloqueadoHasta = 0;
  const enEspera = () => performance.now() < bloqueadoHasta;

  async function pintar() {
    const e = estado();
    const mia = ++pintando;
    const proximo = siguiente(e);
    $("monedas").textContent = numeros.format(e.monedas);
    $("barro").textContent = numeros.format(e.barro);
    $("nivel").textContent = e.nido
      ? `Nivel ${e.nido} · ${NIVELES[e.nido - 1].nombre}`
      : "Sin nido";
    $("nota").textContent = NOTAS[e.nido];
    $("costo").textContent = proximo
      ? `Nivel ${proximo.nivel} (${proximo.nombre}): ${numeros.format(proximo.monedas)} monedas y ${proximo.barro} de barro.`
      : "";
    const falta = puedeMejorar(e);
    boton.hidden = !proximo;
    boton.disabled = ocupado || enEspera() || falta !== "ok";
    if (!ocupado && !$("aviso").textContent && falta !== "ok")
      $("aviso").textContent = FALTA[falta];
    const piezas = colgadas(e, accesorios, (id) => !!icono(id));
    lienzo.setAttribute(
      "aria-label",
      e.nido
        ? `Nido de nivel ${e.nido}${piezas.length ? `, con ${piezas.length} piezas colgadas` : ""}`
        : "Un poste sin nido",
    );
    const base = await imagen(ARTE + `nido-${e.nido || 1}.png`);
    const colgadores = await Promise.all(
      piezas.map((id) => imagen(`/mango/accesorios/${icono(id)}`)),
    );
    if (mia !== pintando) return;
    const g = lienzo.getContext("2d")!;
    lienzo.width = ANCHO;
    lienzo.height = ALTO;
    // Escala entera, sin suavizado (pixel art)
    // y sin pasar del alto de la pantalla (celular de costado)
    const escala = Math.max(
      1,
      Math.min(
        4,
        Math.floor(Math.min(dialogo.clientWidth - 64, 480) / ANCHO),
        Math.floor((innerHeight - 140) / ALTO),
      ),
    );
    lienzo.style.width = `${ANCHO * escala}px`;
    lienzo.style.height = `${ALTO * escala}px`;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, ANCHO, ALTO);
    // Sin nido, el lugar donde va a estar el primer nivel, en tenue
    g.globalAlpha = e.nido ? 1 : 0.3;
    if (base) g.drawImage(base, 0, 0);
    g.globalAlpha = 1;
    if (e.nido >= PERCHERO.desde)
      colgadores.forEach((dibujo, i) => {
        if (!dibujo || i >= COLGADORES) return;
        const [x, y] = PERCHERO.colgadores[i];
        const [maximo] = PERCHERO.maximo;
        const k = Math.min(1, maximo / dibujo.width, maximo / dibujo.height);
        const w = Math.max(1, Math.round(dibujo.width * k));
        const h = Math.max(1, Math.round(dibujo.height * k));
        g.imageSmoothingEnabled = k < 1;
        g.drawImage(dibujo, x - Math.floor(w / 2), y, w, h);
        g.imageSmoothingEnabled = false;
      });
  }

  boton.onclick = async () => {
    if (ocupado || enEspera()) return;
    ocupado = true;
    boton.disabled = true;
    try {
      const resultado = await mejorar();
      $("aviso").textContent =
        resultado === "ok"
          ? `¡Listo! El nido pasó al nivel ${estado().nido}. ${FALTA[puedeMejorar(estado())]}`.trim()
          : FALTA[resultado];
      if (resultado === "ok") {
        bloqueadoHasta = performance.now() + ESPERA_MS;
        setTimeout(() => {
          if (dialogo.open) void pintar();
        }, ESPERA_MS + 20);
      }
    } finally {
      ocupado = false;
      if (dialogo.open) void pintar();
    }
  };

  addEventListener("resize", () => {
    if (dialogo.open) void pintar();
  });

  return Object.assign(
    () => {
      if (dialogo.open) return;
      $("aviso").textContent = "";
      abrir();
      void pintar();
    },
    {
      /** Repinta el panel abierto, por ejemplo si cambia el saldo */
      refrescar() {
        if (dialogo.open) void pintar();
      },
    },
  );
}
