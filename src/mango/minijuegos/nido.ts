/** El nido del hornero: 60 s, soltar bolitas de barro justo sobre el nido. */
import { SUELO, del, type Opciones, type Partida } from "./comun";
import { bucleDePartida, prepararLienzo } from "./campo";
import {
  CAIDA_MS,
  CENTRO,
  DURACION_NIDO,
  TOLERANCIA,
  nucleoNido,
} from "./nido-nucleo";

const Y_BOLITA = 26;
const PALO = 16;
/** Alto del nido: crece con los aciertos, pero sin pasar de aquí */
const alto = (capas: number) => Math.min(84, 6 + Math.round(capas * 2.4));

export async function nido(
  el: HTMLElement,
  { reducido, semilla, alFin }: Opciones,
): Promise<Partida> {
  const [fondo, barro] = await Promise.all([del("fondo-lluvia"), del("barro")]);
  const { g, campo, velo, fin } = prepararLienzo(el);
  const { s, paso, soltar } = nucleoNido(reducido, semilla);
  const barra = el.querySelector<HTMLElement>(".mj-barra i")!;
  const pts = el.querySelector(".mj-pts")!;
  const seg = el.querySelector(".mj-seg")!;
  /** Chispas y salpicaduras, solo con movimiento normal */
  let efecto: { x: number; y: number; ok: boolean; t: number } | null = null;
  let vistoUltimo = s.ultimo;

  function pinta() {
    g.drawImage(fondo, 0, 0);
    const tope = SUELO - PALO - alto(s.pts);
    // Palo
    g.fillStyle = "#5b3a1c";
    g.fillRect(CENTRO - 3, SUELO - PALO, 6, PALO);
    // Nido: capas de barro, cada una un poco más angosta que la de abajo
    const n = Math.max(1, Math.round(alto(s.pts) / 3));
    for (let i = 0; i < n; i++) {
      const y = SUELO - PALO - (i + 1) * 3;
      const ancho = Math.round(34 - (i / n) * 12 + (i % 2));
      const tuerce = s.capas[i] ? Math.sign(s.capas[i]) : 0;
      g.fillStyle = i % 2 ? "#8a5a2b" : "#a06a35";
      g.fillRect(CENTRO - ancho / 2 + tuerce, y, ancho, 3);
      g.fillStyle = "#5b3a1c";
      g.fillRect(CENTRO - ancho / 2 + tuerce, y + 2, ancho, 1);
    }
    // La zona donde cuenta: dos marcas sobre el nido
    g.fillStyle = "#fff";
    for (const dx of [-TOLERANCIA, TOLERANCIA])
      g.fillRect(CENTRO + dx - 1, tope - 14, 2, 4);
    // Bolita
    let y = Y_BOLITA;
    let x = s.x;
    if (s.estado === "cae") {
      const k = Math.min(1, s.desde / CAIDA_MS);
      x = s.suelta;
      y = Y_BOLITA + (tope - 6 - Y_BOLITA) * k * k;
    } else if (s.estado === "pausa") {
      x = -20;
    }
    g.drawImage(barro, Math.round(x - 6), Math.round(y - 6));
    // Rastro que muestra de dónde cae
    if (s.estado === "espera") {
      g.fillStyle = "rgba(255,255,255,.35)";
      for (let k = 1; k < 6; k++)
        g.fillRect(Math.round(s.x), Y_BOLITA + 8 + k * 10, 1, 4);
    }
    if (efecto) {
      const a = efecto.t / 360;
      g.fillStyle = efecto.ok ? "#ffd95a" : "#8a5a2b";
      for (let k = 0; k < 6; k++) {
        const ang = k * 1.05 + 0.4;
        const r = 4 + a * 14;
        g.fillRect(
          Math.round(efecto.x + Math.cos(ang) * r),
          Math.round(efecto.y + Math.sin(ang) * r * 0.6),
          2,
          2,
        );
      }
    }
    barra.style.transform = `scaleX(${Math.max(0, 1 - s.t / DURACION_NIDO)})`;
    seg.textContent = String(
      Math.max(0, Math.ceil((DURACION_NIDO - s.t) / 1000)),
    );
    pts.textContent = String(s.pts);
  }

  return bucleDePartida({
    campo,
    velo,
    fin,
    alFin,
    reducido,
    paso(dt) {
      const termino = paso(dt);
      if (s.ultimo !== vistoUltimo) {
        vistoUltimo = s.ultimo;
        if (s.ultimo && !reducido)
          efecto = {
            x: s.ultimo.x,
            y: SUELO - PALO - alto(s.pts) - 4,
            ok: s.ultimo.acierto,
            t: 0,
          };
      }
      if (efecto) {
        efecto.t += dt;
        if (efecto.t >= 360) efecto = null;
      }
      return termino;
    },
    pinta,
    accion: () => void soltar(),
    teclas: [" ", "Enter", "ArrowDown"],
    final: (oculta) => ({
      puntaje: s.pts,
      segundos: oculta ? s.t / 1000 : DURACION_NIDO / 1000,
      oculta: oculta || undefined,
      reducido,
    }),
    espera: 900,
  });
}
