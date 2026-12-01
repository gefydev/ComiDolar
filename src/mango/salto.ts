/**
 * El haz de luz de la ida y la vuelta (Diseño: diseno/viaje). Todo se dibuja en
 * función de `t`, sin estado. Coordenadas en píxeles lógicos del lienzo.
 */
import V from "./contenido/viaje.json";
import { dibujarMango, type Cargar } from "./vestir";
import type { Accesorio } from "./tipos";
import type { Ropa } from "./ropero";

type Hoja = keyof typeof V.hojas;
interface Clave {
  t: number;
  haz?: { abajo: number; ancho: number; aro: boolean };
  mango?: {
    dy: number;
    escalaX: number;
    escalaY: number;
    alfa: number;
    pose: "sorpresa" | "alegria";
  };
  trama?: number;
}
interface Fase {
  id: string;
  ms: number;
  cambiar?: number;
  claves: Clave[];
}
const FASES = V.fases as Fase[];

/** Segundos del haz con la ida o la vuelta; con movimiento reducido, un fundido */
export const duracion = (reducido: boolean) =>
  reducido ? V.reducido.ms : V.total_ms;
/** Instante en que se cambia de escena, con la pantalla tapada */
export const cambiaEn = (reducido: boolean) =>
  reducido ? V.reducido.cambiar : FASES[0].ms + (FASES[1].cambiar ?? 0);

const clave = (f: Fase, t: number) => {
  let k = f.claves[0];
  for (const c of f.claves) {
    if (c.t > t) break;
    k = c;
  }
  return k;
};

function faseEn(t: number): [Fase, number] | null {
  for (const f of FASES) {
    if (t < f.ms) return [f, t];
    t -= f.ms;
  }
  return null;
}

const cuadro = (hoja: Hoja, t: number) =>
  Math.floor(t / V.hojas[hoja].ms) % V.hojas[hoja].cuadros;

export const IMAGENES = [
  "haz",
  "haz-punta",
  "aro",
  "chispas",
  "trama",
] as const;

export interface Contexto {
  cargar: Cargar;
  ropa: Ropa;
  accesorios: Accesorio[];
}

function hoja(
  g: CanvasRenderingContext2D,
  c: Contexto,
  nombre: Hoja,
  i: number,
  x: number,
  y: number,
  w?: number,
  h?: number,
) {
  const img = c.cargar(`viaje/${nombre}.png`);
  if (!img) return;
  const [cw, ch] = V.hojas[nombre].cuadro;
  g.drawImage(
    img,
    i * cw,
    0,
    cw,
    ch,
    Math.round(x),
    Math.round(y),
    Math.round(w ?? cw),
    Math.round(h ?? ch),
  );
}

/** Mango con su ropa, de frente, en la pose de la animación */
function mango(
  g: CanvasRenderingContext2D,
  c: Contexto,
  k: NonNullable<Clave["mango"]>,
  x: number,
  y: number,
) {
  if (!k.alfa) return;
  const celda = document.createElement("canvas");
  celda.width = celda.height = 60;
  const cg = celda.getContext("2d")!;
  dibujarMango(cg, c.cargar, {
    hoja: "expresiones",
    n: k.pose === "sorpresa" ? 1 : 0,
    ropa: c.ropa,
    accesorios: c.accesorios,
    t: 0,
  });
  const w = 60 * k.escalaX;
  const h = 60 * k.escalaY;
  g.globalAlpha = k.alfa;
  g.drawImage(
    celda,
    Math.round(x - w / 2),
    Math.round(y + k.dy - 57 * k.escalaY),
    Math.round(w),
    Math.round(h),
  );
  g.globalAlpha = 1;
}

function trama(
  g: CanvasRenderingContext2D,
  c: Contexto,
  n: number,
  W: number,
  H: number,
) {
  const img = c.cargar("viaje/trama.png");
  if (n <= 0 || !img) return;
  const t = document.createElement("canvas");
  t.width = t.height = 4;
  t.getContext("2d")!.drawImage(img, (n - 1) * 4, 0, 4, 4, 0, 0, 4, 4);
  g.fillStyle = g.createPattern(t, "repeat")!;
  g.fillRect(0, 0, W, H);
}

/** x, y: los pies de Mango; W, H: el lienzo entero */
export function dibujarSalto(
  g: CanvasRenderingContext2D,
  c: Contexto,
  t: number,
  reducido: boolean,
  x: number,
  y: number,
  W: number,
  H: number,
) {
  if (reducido) {
    // Fundido: oscurece hasta el cambio y aclara después
    const m = V.reducido.cambiar;
    g.globalAlpha = Math.max(0, 1 - Math.abs(t - m) / m);
    g.fillStyle = V.reducido.color;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
    return;
  }
  const en = faseEn(t);
  if (!en) return;
  const [f, tf] = en;
  const k = clave(f, tf);
  if (f.id === "transicion") return trama(g, c, k.trama ?? 0, W, H);
  const haz = k.haz!;
  const ancho = Math.round(64 * haz.ancho);
  const punta = y + haz.abajo;
  if (ancho > 0) {
    const i = cuadro("haz", t);
    for (let yy = punta - 24 - 32; yy > -32; yy -= 32)
      hoja(g, c, "haz", i, x - ancho / 2, yy, ancho, 32);
    hoja(g, c, "haz-punta", i, x - ancho / 2, punta - 24, ancho, 24);
  }
  if (haz.aro) hoja(g, c, "aro", cuadro("aro", t), x - 48, y - 14);
  mango(g, c, k.mango!, x, y);
  if (haz.aro) hoja(g, c, "chispas", cuadro("chispas", t), x - 48, y - 104);
}
