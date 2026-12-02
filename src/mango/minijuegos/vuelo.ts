/** Vuelo del hornero: tocar para aletear y pasar entre las ramas. */
import { SUELO, del, type Opciones, type Partida } from "./comun";
import { bucleDePartida, prepararLienzo } from "./campo";
import {
  ANCHO_RAMA,
  DURACION_VUELO,
  PLUMAS,
  X_MANGO,
  nucleoVuelo,
} from "./vuelo-nucleo";

export async function vuelo(
  el: HTMLElement,
  { reducido, semilla, alFin }: Opciones,
): Promise<Partida> {
  const fondo = await del("fondo-lluvia");
  const { g, campo, velo, fin } = prepararLienzo(el);
  const { s, V, paso, aletear } = nucleoVuelo(reducido, semilla);
  const barra = el.querySelector<HTMLElement>(".mj-barra i")!;
  const pts = el.querySelector(".mj-pts")!;
  const seg = el.querySelector(".mj-seg")!;
  const plumas = [...el.querySelectorAll<HTMLElement>(".mj-plumas i")];
  const estado = el.querySelector(".mj-plumas")!;
  let vistas = PLUMAS;

  /** Una rama de arriba y otra de abajo, con el hueco entre las dos */
  function rama(x: number, y: number) {
    const arriba = y - V.hueco / 2;
    const abajo = y + V.hueco / 2;
    for (const [desde, hasta] of [
      [0, arriba],
      [abajo, SUELO],
    ]) {
      g.fillStyle = "#4a2e15";
      g.fillRect(x - 1, desde, ANCHO_RAMA + 2, hasta - desde);
      g.fillStyle = "#8a5a2b";
      g.fillRect(x, desde, ANCHO_RAMA, hasta - desde);
      g.fillStyle = "#a06a35";
      g.fillRect(x + 2, desde, 3, hasta - desde);
    }
    // Hojas en la punta de cada rama, para que se vea dónde está el hueco
    g.fillStyle = "#3f9a4a";
    g.fillRect(x - 3, arriba - 3, ANCHO_RAMA + 6, 4);
    g.fillRect(x - 3, abajo - 1, ANCHO_RAMA + 6, 4);
  }

  function hornero() {
    const y = Math.round(s.y);
    // Parpadea mientras está protegido
    if (s.protegido > 0 && Math.floor(s.t / 90) % 2 === 0) return;
    const sube = s.vy < -20;
    const ala = reducido ? 0 : sube ? -3 : 2;
    // Cuerpo, panza clara, copete, pico y ojo
    g.fillStyle = "#a0643a";
    g.fillRect(X_MANGO - 7, y - 4, 13, 9);
    g.fillStyle = "#f1e3c4";
    g.fillRect(X_MANGO - 5, y + 1, 9, 4);
    g.fillStyle = "#7a4a26";
    g.fillRect(X_MANGO - 8, y - 6, 3, 3);
    g.fillRect(X_MANGO - 4, y - 7, 3, 3);
    g.fillStyle = "#e0a63c";
    g.fillRect(X_MANGO + 6, y - 1, 4, 2);
    g.fillStyle = "#10200f";
    g.fillRect(X_MANGO + 2, y - 2, 2, 2);
    // Ala
    g.fillStyle = "#7a4a26";
    g.fillRect(X_MANGO - 6, y - 1 + ala, 8, 3);
  }

  function pinta() {
    g.drawImage(fondo, 0, 0);
    for (const r of s.ramas) rama(Math.round(r.x), Math.round(r.y));
    hornero();
    barra.style.transform = `scaleX(${Math.max(0, 1 - s.t / DURACION_VUELO)})`;
    seg.textContent = String(
      Math.max(0, Math.ceil((DURACION_VUELO - s.t) / 1000)),
    );
    pts.textContent = String(s.pts);
    if (s.plumas !== vistas) {
      vistas = s.plumas;
      plumas.forEach((p, i) => p.classList.toggle("gastada", i >= s.plumas));
      estado.setAttribute("aria-label", `Plumas: ${s.plumas} de ${PLUMAS}`);
    }
  }
  plumas.forEach((p) => p.classList.remove("gastada"));
  estado.setAttribute("aria-label", `Plumas: ${PLUMAS} de ${PLUMAS}`);

  return bucleDePartida({
    campo,
    velo,
    fin,
    alFin,
    reducido,
    paso,
    pinta,
    accion: () => void aletear(),
    teclas: [" ", "ArrowUp", "Enter"],
    final: (oculta) => ({
      puntaje: s.pts,
      segundos: s.t / 1000,
      oculta: oculta || undefined,
      reducido,
    }),
    espera: 900,
  });
}
