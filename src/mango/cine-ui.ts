/**
 * Cinemática de un evento: barras, disolución tramada, paneo, placa, texto por
 * partes y opciones. Vive dentro del diálogo del evento (`#m-evento`) y usa la
 * escena del tablero: no dibuja la escena, solo corre su cámara y la sube.
 */
import { tiempos, type Guion, type Version } from "./cine";
import type { Vista } from "./escena";

/** Cuánto recorre la cámara en el paneo (px del mundo) */
export const DISTANCIA_PANEO = 305;
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
/** Cuadros por segundo de lo que se mueve: pasos, como el resto del juego */
const PASOS = 20;

export interface SoporteDeCine {
  ventana: HTMLDialogElement;
  vista: Vista;
  /** Movimiento reducido */
  calmo: MediaQueryList;
  /** El lienzo de la escena (para igualar su tamaño en el tramado) */
  lienzo: HTMLCanvasElement;
  repintar: () => void;
  /** Lo que tapan los controles (px CSS); null: lo de siempre */
  reservar: (px: number | null) => void;
  /** Llegó al final, por completo o saltando: ya se vio */
  alTerminar: () => void;
}

const facil = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);

export function crearCine(s: SoporteDeCine) {
  const { ventana, vista } = s;
  const uno = <T extends HTMLElement>(sel: string) =>
    ventana.querySelector<T>(sel)!;
  const tramado = uno<HTMLCanvasElement>(".cine-tramado");
  const barra = uno(".cine-barra--abajo");
  const abajo = uno("#m-evento-abajo");
  const intro = uno("#m-evento-intro");
  const placa = uno(".cine-placa");

  let activa = false;
  let final = false;
  let rapido = false;
  let corre = 0;
  let observador: ResizeObserver | null = null;
  let temporizadores: number[] = [];
  let fin: () => void = () => {};

  const clases = (...c: string[]) => ventana.classList.add(...c);
  const sin = (...c: string[]) => ventana.classList.remove(...c);
  const luego = (ms: number, f: () => void) => {
    temporizadores.push(window.setTimeout(f, ms));
  };

  function parte(t: string) {
    const p = document.createElement("span");
    p.className = "cine-parte";
    p.textContent = t;
    intro.append(p);
  }

  /** Disolución tramada (Bayer) o fundido lineal desde negro: 1 = escena entera */
  function velo(k: number, sobrio: boolean) {
    const g = tramado.getContext("2d")!;
    const { width: w, height: h } = tramado;
    g.clearRect(0, 0, w, h);
    if (k >= 1) return;
    if (sobrio) {
      g.fillStyle = `rgba(12,12,16,${1 - k})`;
      g.fillRect(0, 0, w, h);
      return;
    }
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (k <= (BAYER[y & 3][x & 3] + 0.5) / 16) {
          const i = (y * w + x) * 4;
          img.data[i] = 12;
          img.data[i + 1] = 12;
          img.data[i + 2] = 16;
          img.data[i + 3] = 255;
        }
    g.putImageData(img, 0, 0);
  }

  function igualarTramado() {
    tramado.width = s.lienzo.width;
    tramado.height = s.lienzo.height;
    tramado.style.width = s.lienzo.style.width;
    tramado.style.height = s.lienzo.style.height;
  }

  let reserva = 0;
  let animando = 0;
  /** La escena sube (o baja) en cinco pasos hasta dejar a Mango sobre las opciones */
  function mover(hasta: number, instante: boolean) {
    cancelAnimationFrame(animando);
    const desde = reserva;
    const t0 = performance.now();
    const paso = (ahora: number) => {
      const k = instante ? 1 : Math.min(1, (ahora - t0) / 600);
      reserva =
        k >= 1 ? hasta : desde + ((hasta - desde) * Math.floor(k * 5)) / 5;
      s.reservar(reserva);
      s.repintar();
      if (k < 1) animando = requestAnimationFrame(paso);
    };
    paso(t0);
  }

  function opcionesYFoco() {
    const botones = [...abajo.querySelectorAll<HTMLElement>(".opcion")];
    for (const [i, b] of botones.entries())
      b.style.setProperty("--i", String(i));
    clases("cine-opciones-ver");
    luego(rapido ? 0 : 700, () => botones[0]?.focus({ preventScroll: true }));
  }

  function alFinal() {
    if (final) return;
    final = true;
    cancelAnimationFrame(corre);
    for (const t of temporizadores) clearTimeout(t);
    temporizadores = [];
    // Todo el texto, la cámara quieta y sin velo
    fin();
    vista.paneo = 0;
    tramado.hidden = true;
    sin("cine-barras", "cine-placa-ver", "cine-saltar-ver");
    clases("cine-final", "cine-texto-ver");
    s.repintar();
    opcionesYFoco();
    // La escena sube para que Mango quede sobre las opciones; si la respuesta
    // cambia el alto, sigue
    // Apaisado y bajo: el texto va a un lado y las opciones al otro, y la escena
    // queda entera en el medio (no hace falta subirla)
    const alto = () =>
      matchMedia("(max-height: 480px) and (orientation: landscape)").matches
        ? 12
        : abajo.getBoundingClientRect().height + 12 + 10;
    mover(alto(), rapido || s.calmo.matches);
    observador?.disconnect();
    observador = new ResizeObserver(() => mover(alto(), true));
    observador.observe(abajo);
    observador.observe(ventana);
    s.alTerminar();
  }

  function saltar() {
    if (!activa || final) return;
    rapido = true;
    clases("cine-rapido");
    alFinal();
    luego(60, () => sin("cine-rapido"));
  }

  const alTocar = (e: Event) => {
    if (!activa || final) return;
    if ((e.target as HTMLElement).closest("button#m-cine-saltar")) return;
    saltar();
  };
  const alTeclear = (e: KeyboardEvent) => {
    if (!activa || final) return;
    if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      saltar();
    }
  };
  ventana.addEventListener("pointerdown", alTocar);
  // En el documento: el foco puede no estar adentro del diálogo todavía
  document.addEventListener("keydown", alTeclear, true);
  // Esc cierra los diálogos: durante la cinemática, salta
  ventana.addEventListener("cancel", (e) => {
    if (activa && !final) {
      e.preventDefault();
      saltar();
    }
  });
  uno("#m-cine-saltar").addEventListener("click", (e) => {
    e.stopPropagation();
    saltar();
  });

  function reproducir(version: Version, guion: Guion) {
    detener();
    activa = true;
    final = false;
    rapido = false;
    ventana.dataset.cine = "";
    ventana.dataset.version = `${version.largo}${version.sobrio ? "-sobria" : ""}`;
    clases(...(version.sobrio ? ["cine-sobrio"] : []));
    document.body.classList.add("cine");
    uno("#m-evento-cabecera").hidden = false;
    uno("#m-evento-cabecera").textContent = guion.cabecera;
    intro.replaceChildren();
    intro.setAttribute("aria-live", "polite");
    tramado.hidden = false;
    placa.querySelector(".cine-k")!.textContent = guion.placa.kicker ?? "";
    placa.querySelector(".cine-l")!.textContent = guion.placa.lugar;
    placa.querySelector(".cine-a")!.textContent = String(guion.placa.anio);
    // La cámara va a Mango: así rige la escena propia de la historia
    vista.camara = vista.mango;

    // La corta muestra el texto entero junto
    const partes =
      version.largo === "corta" ? [guion.partes.join(" ")] : guion.partes;
    const t = tiempos(version, partes);
    fin = () => {
      const hechas = intro.children.length;
      for (const p of partes.slice(hechas)) parte(p);
    };

    if (s.calmo.matches) {
      // Sin barras, paneo ni tramado: un fundido de 0,4 s y todo a la vez
      clases("cine-reducido");
      tramado.hidden = true;
      vista.paneo = 0;
      alFinal();
      return;
    }

    reserva = barra.offsetHeight + 8;
    s.reservar(reserva);
    igualarTramado();
    const distancia = t.paneo ? DISTANCIA_PANEO : 0;
    const eventos: [number, () => void][] = [
      [0, () => clases("cine-barras")],
      [Math.max(0.5, t.placa[0] - 0.2), () => clases("cine-saltar-ver")],
      [t.placa[0], () => clases("cine-placa-ver")],
      [t.placa[1], () => sin("cine-placa-ver")],
      [t.tarjeta, () => clases("cine-texto-ver")],
      ...partes.map((p, i): [number, () => void] => [
        t.partes[i],
        () => parte(p),
      ]),
      [t.opciones, alFinal],
    ];
    eventos.sort((a, b) => a[0] - b[0]);
    const inicio = performance.now();
    let ultimo = -1;
    const cuadro = (ahora: number) => {
      if (!activa || final) return;
      corre = requestAnimationFrame(cuadro);
      const seg = (ahora - inicio) / 1000;
      const paso = Math.floor(seg * PASOS);
      if (paso === ultimo) return;
      ultimo = paso;
      const q = paso / PASOS;
      while (eventos.length && eventos[0][0] <= q) eventos.shift()![1]();
      if (final) return;
      if (
        tramado.width !== s.lienzo.width ||
        tramado.height !== s.lienzo.height
      )
        igualarTramado();
      velo(Math.min(1, q / t.fundido), !t.pasos);
      if (t.paneo) {
        const k = Math.min(1, q / t.opciones);
        vista.paneo = -distancia * (1 - facil(k));
      }
      s.repintar();
    };
    velo(0, !t.pasos);
    vista.paneo = -distancia;
    s.repintar();
    corre = requestAnimationFrame(cuadro);
  }

  /** El jugador eligió: vuelve el resto de la pantalla */
  function resuelto() {
    if (!activa) return;
    clases("cine-resuelto");
    document.body.classList.remove("cine");
  }

  function detener() {
    cancelAnimationFrame(corre);
    cancelAnimationFrame(animando);
    animando = 0;
    for (const t of temporizadores) clearTimeout(t);
    temporizadores = [];
    observador?.disconnect();
    observador = null;
  }

  /** El diálogo se cerró: todo vuelve a como estaba */
  function cerrar() {
    if (!activa && !ventana.hasAttribute("data-cine")) return;
    detener();
    activa = false;
    final = false;
    delete ventana.dataset.cine;
    delete ventana.dataset.version;
    ventana.className = "";
    document.body.classList.remove("cine");
    uno("#m-evento-cabecera").hidden = true;
    intro.removeAttribute("aria-live");
    vista.paneo = 0;
    reserva = 0;
    s.reservar(null);
    s.repintar();
  }

  return {
    reproducir,
    saltar,
    resuelto,
    cerrar,
    /** Está corriendo y todavía no llegó a las opciones */
    reproduciendo: () => activa && !final,
    activa: () => activa,
  };
}
