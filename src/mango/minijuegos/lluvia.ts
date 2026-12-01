/** Lluvia de monedas: 45 s, Mango atrapa monedas y esquiva cascotes. */
import {
  H,
  SUELO,
  W,
  del,
  rng,
  sprite,
  type Opciones,
  type Partida,
} from "./comun";

const T = 45_000;

export async function lluvia(
  el: HTMLElement,
  { reducido, semilla, alFin }: Opciones,
): Promise<Partida> {
  const [fondo, moneda, cascote, estall, brillo, caminata, idle, expr] =
    await Promise.all([
      del("fondo-lluvia"),
      del("moneda"),
      del("cascote"),
      del("estallido"),
      del("brillo"),
      sprite("caminata"),
      sprite("idle"),
      sprite("expresiones"),
    ]);
  const cv = el.querySelector("canvas")!;
  const g = cv.getContext("2d")!;
  cv.width = W;
  cv.height = H;
  g.imageSmoothingEnabled = false;
  const R = rng(semilla);
  const V = reducido
    ? { mango: 70, moneda: 38, cascote: 48, cMs: 950, rMs: 2700, stun: 700 }
    : { mango: 115, moneda: 55, cascote: 72, cMs: 650, rMs: 1500, stun: 900 };
  interface Cosa {
    x: number;
    y: number;
    cogida?: boolean;
    rota?: boolean;
    t?: number;
  }
  const s = {
    t: 0,
    x: W / 2,
    meta: W / 2,
    dir: 1,
    mov: false,
    aturdido: 0,
    alegre: 0,
    monedas: [] as Cosa[],
    rocas: [] as Cosa[],
    polvo: [] as Cosa[],
    chispas: [] as Cosa[],
    pts: 0,
    fin: false,
    nc: V.cMs / 2,
    nr: 3000,
    teclas: new Set<string>(),
  };
  const barra = el.querySelector<HTMLElement>(".mj-barra i")!;
  const pts = el.querySelector(".mj-pts")!;
  const seg = el.querySelector(".mj-seg")!;
  const fin = el.querySelector<HTMLElement>(".mj-fin")!;
  const velo = el.querySelector<HTMLElement>(".mj-velo")!;
  const campo = el.querySelector<HTMLElement>(".mj-campo")!;

  function paso(dt: number) {
    if (s.fin) return;
    s.t += dt;
    if (s.aturdido > 0) s.aturdido -= dt;
    else {
      if (s.teclas.has("ArrowLeft")) s.meta = Math.max(14, s.x - 40);
      if (s.teclas.has("ArrowRight")) s.meta = Math.min(W - 14, s.x + 40);
      const d = s.meta - s.x;
      const st = (V.mango * dt) / 1000;
      s.mov = Math.abs(d) > 1;
      if (s.mov) {
        s.dir = d > 0 ? 1 : -1;
        s.x += Math.sign(d) * Math.min(Math.abs(d), st);
      }
    }
    if (s.alegre > 0) s.alegre -= dt;
    s.nc -= dt;
    if (s.nc <= 0) {
      s.nc += V.cMs * (0.7 + R() * 0.6);
      s.monedas.push({ x: 12 + R() * (W - 24), y: -16 });
    }
    if (s.t >= s.nr) {
      s.nr += V.rMs * (0.7 + R() * 0.6);
      s.rocas.push({ x: 12 + R() * (W - 24), y: -14 });
    }
    const v = reducido ? V.moneda : V.moneda + (s.t / 1000) * 0.6;
    for (const m of s.monedas) {
      m.y += (v * dt) / 1000;
      if (Math.abs(m.x - s.x) <= 18 && m.y > 138 && m.y < 176 && !m.cogida) {
        m.cogida = true;
        s.pts++;
        s.alegre = 300;
        if (!reducido) s.chispas.push({ x: m.x, y: m.y, t: 0 });
      }
    }
    for (const r of s.rocas) {
      r.y += (V.cascote * dt) / 1000;
      if (
        !r.rota &&
        s.aturdido <= 0 &&
        Math.abs(r.x - s.x) <= 13 &&
        r.y > 135 &&
        r.y < 182
      ) {
        r.rota = true;
        s.aturdido = V.stun;
        s.meta = s.x;
      }
      if (!r.rota && r.y >= SUELO - 12) {
        r.rota = true;
        s.polvo.push({ x: r.x, y: SUELO, t: 0 });
      }
    }
    s.monedas = s.monedas.filter((m) => !m.cogida && m.y < SUELO + 6);
    s.rocas = s.rocas.filter((r) => !r.rota);
    for (const p of s.polvo) p.t = (p.t ?? 0) + dt;
    for (const c of s.chispas) c.t = (c.t ?? 0) + dt;
    s.polvo = s.polvo.filter((p) => (p.t ?? 0) < 360);
    s.chispas = s.chispas.filter((c) => (c.t ?? 0) < 360);
    if (s.t >= T) {
      s.fin = true;
      pinta();
      fin.hidden = false;
      activo = false;
      limpiar();
      setTimeout(
        () => alFin({ puntaje: s.pts, segundos: T / 1000 }),
        reducido ? 0 : 900,
      );
    }
  }

  function pinta() {
    g.drawImage(fondo, 0, 0);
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
    const top = SUELO - 57;
    let hoja = idle;
    let n = 0;
    if (s.aturdido > 0) {
      hoja = expr;
      n = 2;
    } else if (s.mov) {
      hoja = caminata;
      n = Math.floor(s.t / 90) % 8;
    } else if (s.alegre > 0) {
      hoja = expr;
      n = 0;
    }
    g.save();
    if (s.dir < 0 && hoja === caminata) {
      g.translate(Math.round(s.x) + 30, 0);
      g.scale(-1, 1);
      g.drawImage(hoja, n * 60, 0, 60, 60, 0, top, 60, 60);
    } else
      g.drawImage(hoja, n * 60, 0, 60, 60, Math.round(s.x) - 30, top, 60, 60);
    g.restore();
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
      alFin({ puntaje: s.pts, segundos: s.t / 1000, oculta: true });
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
