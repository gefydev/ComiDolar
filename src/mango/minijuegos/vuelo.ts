/** Vuelo del hornero: tocar para aletear y pasar entre las ramas. */
import { SUELO, del, type Opciones, type Partida } from "./comun";
import { bucleDePartida, prepararLienzo } from "./campo";
import { DURACION_VUELO, PLUMAS, X_MANGO, nucleoVuelo } from "./vuelo-nucleo";

export async function vuelo(
  el: HTMLElement,
  { reducido, semilla, alFin }: Opciones,
): Promise<Partida> {
  const [fondo, tronco, puntaArriba, puntaAbajo, mango] = await Promise.all([
    del("fondo-vuelo"),
    del("vuelo-rama-tronco"),
    del("vuelo-rama-punta-arriba"),
    del("vuelo-rama-punta-abajo"),
    del("vuelo-mango"),
  ]);
  const { g, campo, velo, fin } = prepararLienzo(el);
  const { s, V, paso, aletear } = nucleoVuelo(reducido, semilla);
  const barra = el.querySelector<HTMLElement>(".mj-barra i")!;
  const pts = el.querySelector(".mj-pts")!;
  const seg = el.querySelector(".mj-seg")!;
  const plumas = [...el.querySelectorAll<HTMLImageElement>(".mj-plumas img")];
  const ruta = (gastada: boolean) =>
    `/mango/minijuegos/${gastada ? "pluma-gastada" : "pluma"}.png`;
  const estado = el.querySelector(".mj-plumas")!;
  let vistas = PLUMAS;

  /** Una rama de arriba y otra de abajo, con el hueco entre las dos */
  function rama(x: number, y: number) {
    const arriba = y - V.hueco / 2;
    const abajo = y + V.hueco / 2;
    // El tronco se repite en vertical y se corta el último tramo
    for (let yy = 0; yy < arriba - 9; yy += 8) {
      const h = Math.min(8, arriba - 9 - yy);
      g.drawImage(tronco, 0, 0, 16, h, x - 1, yy, 16, h);
    }
    for (let yy = abajo + 9; yy < SUELO; yy += 8) {
      const h = Math.min(8, SUELO - yy);
      g.drawImage(tronco, 0, 0, 16, h, x - 1, yy, 16, h);
    }
    // Hojas en la punta de cada rama, para que se vea dónde está el hueco
    g.drawImage(puntaArriba, x - 3, arriba - 9);
    g.drawImage(puntaAbajo, x - 3, abajo - 1);
  }

  function hornero() {
    // Parpadea mientras está protegido
    if (s.protegido > 0 && Math.floor(s.t / 90) % 2 === 0) return;
    // Ala arriba al subir, abajo al caer; quieta (cuadro medio) con movimiento reducido
    const cuadro = reducido ? 1 : s.vy < -20 ? 0 : 2;
    g.drawImage(
      mango,
      cuadro * 28,
      0,
      28,
      24,
      X_MANGO - 14,
      Math.round(s.y) - 12,
      28,
      24,
    );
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
      plumas.forEach((p, i) => (p.src = ruta(i >= s.plumas)));
      estado.setAttribute("aria-label", `Plumas: ${s.plumas} de ${PLUMAS}`);
    }
  }
  plumas.forEach((p) => (p.src = ruta(false)));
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
