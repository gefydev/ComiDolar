/**
 * Lo que comparten los juegos de lienzo (Nido y Vuelo): el bucle, la partida que
 * se corta si la pestaña se oculta y la limpieza de los oyentes.
 */
import { H, W, type Opciones, type Partida } from "./comun";

export interface Campo {
  g: CanvasRenderingContext2D;
  cv: HTMLCanvasElement;
  campo: HTMLElement;
  velo: HTMLElement;
  fin: HTMLElement;
}

export function prepararLienzo(el: HTMLElement): Campo {
  const cv = el.querySelector("canvas")!;
  const g = cv.getContext("2d")!;
  cv.width = W;
  cv.height = H;
  g.imageSmoothingEnabled = false;
  return {
    g,
    cv,
    campo: el.querySelector<HTMLElement>(".mj-campo")!,
    velo: el.querySelector<HTMLElement>(".mj-velo")!,
    fin: el.querySelector<HTMLElement>(".mj-fin")!,
  };
}

type Final = Parameters<Opciones["alFin"]>[0];

/**
 * Corre una partida de lienzo. `paso(dt)` avanza las reglas y dice si
 * terminó; `pinta()` dibuja; `teclas` son las que se atienden mientras se juega.
 */
export function bucleDePartida(o: {
  campo: HTMLElement;
  velo: HTMLElement;
  fin: HTMLElement;
  alFin: Opciones["alFin"];
  reducido: boolean;
  paso: (dt: number) => boolean;
  pinta: () => void;
  /** Qué hacer con el toque principal en el campo */
  accion: () => void;
  teclas: string[];
  /** Lo que se cobra si termina, o se corta */
  final: (oculta: boolean) => Final;
  /** Cuánto esperar antes de mostrar el resultado */
  espera: number;
}): Partida {
  let activo = false;
  let terminada = false;
  let ult = 0;
  let raf = 0;

  const abajo = (e: PointerEvent) => {
    if (!activo || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    o.accion();
  };
  const tecla = (e: KeyboardEvent) => {
    if (!activo || e.repeat || !o.teclas.includes(e.key)) return;
    e.preventDefault();
    o.accion();
  };
  // Si la pestaña se oculta, la partida termina
  const oculta = () => {
    if (document.hidden && activo && !terminada) {
      terminada = true;
      activo = false;
      limpiar();
      o.alFin(o.final(true));
    }
  };
  function limpiar() {
    cancelAnimationFrame(raf);
    removeEventListener("keydown", tecla);
    document.removeEventListener("visibilitychange", oculta);
    o.campo.removeEventListener("pointerdown", abajo);
  }
  function bucle(ahora: number) {
    if (!activo) return;
    const dt = Math.min(50, ahora - ult);
    ult = ahora;
    const termino = o.paso(dt);
    o.pinta();
    if (termino) {
      terminada = true;
      activo = false;
      limpiar();
      o.fin.hidden = false;
      // El cobro es ahora; la pantalla de resultado espera un momento
      o.alFin({ ...o.final(false), espera: o.reducido ? 0 : o.espera });
    } else raf = requestAnimationFrame(bucle);
  }
  o.campo.addEventListener("pointerdown", abajo);
  addEventListener("keydown", tecla);
  document.addEventListener("visibilitychange", oculta);
  o.pinta();
  return {
    empezar() {
      o.velo.hidden = true;
      o.fin.hidden = true;
      // El botón desaparece: el foco pasa al campo
      o.campo.tabIndex = -1;
      o.campo.focus({ preventScroll: true });
      activo = true;
      ult = performance.now();
      raf = requestAnimationFrame(bucle);
    },
    salir() {
      activo = false;
      terminada = true;
      limpiar();
    },
  };
}
