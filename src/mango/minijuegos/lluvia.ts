/** Lluvia de monedas: 45 s, Mango atrapa monedas y esquiva cascotes. */
import type { Ropa } from "../ropero";
import { crearCargador } from "../ropero-ui";
import type { Accesorio } from "../tipos";
import { archivosDe, dibujarMango, precargar } from "../vestir";
import { H, SUELO, W, del, sprite, type Opciones, type Partida } from "./comun";
import { DURACION as T, nucleoLluvia } from "./lluvia-nucleo";

/** Lo que Mango lleva puesto; el fondo y el efecto no entran: tapan el juego */
export interface Vestimenta {
  ropa: Ropa;
  accesorios: Accesorio[];
}

export async function lluvia(
  el: HTMLElement,
  { reducido, semilla, alFin }: Opciones,
  vestimenta?: Vestimenta,
): Promise<Partida> {
  const ropa: Ropa = { ...vestimenta?.ropa };
  delete ropa.fondo;
  delete ropa.efecto;
  const vestido = !!vestimenta && Object.keys(ropa).length > 0;
  const cargar = crearCargador(() => {});
  const [fondo, moneda, cascote, estall, brillo] = await Promise.all([
    del("fondo-lluvia"),
    del("moneda"),
    del("cascote"),
    del("estallido"),
    del("brillo"),
    // Con ropa, las hojas de Mango se dibujan en capas: se espera a que estén
    vestido
      ? precargar(cargar, archivosDe(ropa, vestimenta!.accesorios), 2500)
      : null,
  ]);
  const [caminata, idle, expr] = vestido
    ? [null, null, null]
    : await Promise.all([
        sprite("caminata"),
        sprite("idle"),
        sprite("expresiones"),
      ]);
  const cv = el.querySelector("canvas")!;
  const g = cv.getContext("2d")!;
  cv.width = W;
  cv.height = H;
  g.imageSmoothingEnabled = false;
  const { s, paso: avanzar } = nucleoLluvia(reducido, semilla);
  // Celda de 80 × 80 con Mango en (10, 20): las prendas se salen de los 60 × 60
  const celda = document.createElement("canvas");
  celda.width = celda.height = 80;
  const cg = celda.getContext("2d")!;
  cg.imageSmoothingEnabled = false;

  const barra = el.querySelector<HTMLElement>(".mj-barra i")!;
  const pts = el.querySelector(".mj-pts")!;
  const seg = el.querySelector(".mj-seg")!;
  const fin = el.querySelector<HTMLElement>(".mj-fin")!;
  const velo = el.querySelector<HTMLElement>(".mj-velo")!;
  const campo = el.querySelector<HTMLElement>(".mj-campo")!;

  function paso(dt: number) {
    if (avanzar(dt)) {
      pinta();
      fin.hidden = false;
      activo = false;
      limpiar();
      // El cobro es ahora; la pantalla de resultado espera un momento
      alFin({
        puntaje: s.pts,
        segundos: T / 1000,
        espera: reducido ? 0 : 900,
        reducido,
      });
    }
  }

  function mango(top: number) {
    let hoja: "idle" | "caminata" | "expresiones" = "idle";
    let n = 0;
    if (s.aturdido > 0) {
      hoja = "expresiones";
      n = 2;
    } else if (s.mov) {
      hoja = "caminata";
      n = Math.floor(s.t / 90) % 8;
    } else if (s.alegre > 0) {
      hoja = "expresiones";
      n = 0;
    }
    const izquierda = s.dir < 0 && hoja === "caminata";
    g.save();
    if (vestido) {
      cg.clearRect(0, 0, 80, 80);
      cg.save();
      cg.translate(10, 20);
      dibujarMango(cg, cargar, {
        hoja,
        n,
        ropa,
        accesorios: vestimenta!.accesorios,
        t: 0,
      });
      cg.restore();
      if (izquierda) {
        g.translate(Math.round(s.x) + 30, 0);
        g.scale(-1, 1);
        g.drawImage(celda, -10, top - 20);
      } else g.drawImage(celda, Math.round(s.x) - 40, top - 20);
    } else {
      const img =
        hoja === "idle" ? idle! : hoja === "caminata" ? caminata! : expr!;
      if (izquierda) {
        g.translate(Math.round(s.x) + 30, 0);
        g.scale(-1, 1);
        g.drawImage(img, n * 60, 0, 60, 60, 0, top, 60, 60);
      } else
        g.drawImage(img, n * 60, 0, 60, 60, Math.round(s.x) - 30, top, 60, 60);
    }
    g.restore();
  }

  function pinta() {
    g.drawImage(fondo, 0, 0);
    // Mango va atrás: monedas y cascotes siempre se ven por encima de la ropa
    const top = SUELO - 57;
    mango(top);
    for (const m of s.monedas)
      g.drawImage(moneda, Math.round(m.x - 8), Math.round(m.y - 8));
    for (const r of s.rocas)
      g.drawImage(cascote, Math.round(r.x - 7), Math.round(r.y - 7));
    for (const p of s.polvo)
      g.drawImage(
        estall,
        Math.min(2, Math.floor((p.t ?? 0) / 120)) * 16,
        0,
        16,
        16,
        Math.round(p.x - 8),
        p.y - 14,
        16,
        16,
      );
    if (!reducido && s.aturdido > 0)
      for (let k = 0; k < 3; k++) {
        const a = s.t / 120 + k * 2.1;
        g.fillStyle = "#ffd95a";
        g.fillRect(
          Math.round(s.x + Math.cos(a) * 12),
          top + 6 + Math.round(Math.sin(a) * 3),
          2,
          2,
        );
      }
    for (const c of s.chispas)
      g.drawImage(
        brillo,
        Math.min(5, Math.floor((c.t ?? 0) / 60)) * 12,
        0,
        12,
        12,
        Math.round(c.x - 6),
        Math.round(c.y - 6),
        12,
        12,
      );
    barra.style.transform = `scaleX(${Math.max(0, 1 - s.t / T)})`;
    seg.textContent = String(Math.max(0, Math.ceil((T - s.t) / 1000)));
    pts.textContent = String(s.pts);
  }

  let ult = 0;
  let raf = 0;
  let activo = false;
  function bucle(ahora: number) {
    if (!activo) return;
    const dt = Math.min(50, ahora - ult);
    ult = ahora;
    paso(dt);
    pinta();
    if (!s.fin) raf = requestAnimationFrame(bucle);
  }
  const aX = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * W;
  };
  const mover = (e: PointerEvent) => {
    if (activo) s.meta = Math.max(14, Math.min(W - 14, aX(e)));
  };
  const abajo = (e: PointerEvent) => mover(e);
  const mueve = (e: PointerEvent) => {
    if (e.buttons || e.pointerType === "touch" || e.pointerType === "mouse")
      mover(e);
  };
  campo.addEventListener("pointerdown", abajo);
  campo.addEventListener("pointermove", mueve);
  const kd = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      s.teclas.add(e.key);
      if (activo) e.preventDefault();
    }
  };
  const ku = (e: KeyboardEvent) => s.teclas.delete(e.key);
  addEventListener("keydown", kd);
  addEventListener("keyup", ku);
  // Si la pestaña se oculta, la partida termina
  const oculta = () => {
    if (document.hidden && activo && !s.fin) {
      s.fin = true;
      activo = false;
      limpiar();
      alFin({ puntaje: s.pts, segundos: s.t / 1000, oculta: true, reducido });
    }
  };
  document.addEventListener("visibilitychange", oculta);
  function limpiar() {
    cancelAnimationFrame(raf);
    removeEventListener("keydown", kd);
    removeEventListener("keyup", ku);
    document.removeEventListener("visibilitychange", oculta);
    campo.removeEventListener("pointerdown", abajo);
    campo.removeEventListener("pointermove", mueve);
  }
  pinta();
  return {
    empezar() {
      velo.hidden = true;
      fin.hidden = true;
      // El botón desaparece: el foco pasa al campo
      campo.tabIndex = -1;
      campo.focus({ preventScroll: true });
      activo = true;
      ult = performance.now();
      raf = requestAnimationFrame(bucle);
    },
    salir() {
      activo = false;
      s.fin = true;
      limpiar();
    },
  };
}
