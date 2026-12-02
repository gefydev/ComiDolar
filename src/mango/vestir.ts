/**
 * Mango vestido, en capas (Diseño: diseno/accesorios). Sirve para el tablero y
 * para la vista previa del ropero. Coordenadas: celda de Mango de 60 × 60.
 * Las piezas sin dibujo todavía se ven como una forma provisoria.
 */
import anclajes from "./contenido/anclajes.json";
import piezas from "./contenido/piezas.json";
import { mezcla, type Espacio, type Ropa } from "./ropero";
import type { Accesorio } from "./tipos";

export type Hoja =
  "base-frente" | "base-perfil" | "idle" | "caminata" | "expresiones";
type Punto = number[];
interface Cuadro {
  cabeza: Punto;
  cuello: Punto;
  cuerpo: Punto;
  ala: Punto;
  espalda: Punto;
  /** [izquierdo o lejano, derecho o cercano] */
  pies: Punto[];
}

type Lado = "frente" | "perfil";

/** Lo que Diseño declara de cada pieza dibujada (diseno/accesorios) */
export interface Pieza {
  sinCopete?: boolean;
  /** "delante": la de espalda va por delante de Mango */
  capa?: string | null;
  vistas?: Record<Lado, { archivos: string[]; cubreAla?: boolean }>;
  /** Imagen de 64 × 64 para el ropero */
  icono?: string;
  /** Efecto y fondo: un solo archivo; el efecto, hoja de celdas de 80 */
  archivo?: string;
  cuadros?: number;
  ms?: number;
}
export const PIEZAS = piezas as Record<string, Pieza>;

/** Devuelve la imagen cuando está cargada; null mientras tanto */
export type Cargar = (ruta: string) => HTMLImageElement | null;

export interface Vestido {
  hoja: Hoja;
  n: number;
  ropa: Ropa;
  accesorios: Accesorio[];
  /** Reloj en ms, para los efectos; 0 con movimiento reducido */
  t: number;
}

const COLORES = [
  "#c0392b",
  "#2e6da4",
  "#6b8e23",
  "#8e44ad",
  "#d98b0f",
  "#0f8b8d",
  "#8b5a2b",
  "#3d3d4f",
];
export const colorDe = (id: string) => COLORES[mezcla(id) % COLORES.length];

/** Forma provisoria de cada espacio: [dx, dy, ancho, alto] desde su punto */
const FORMA: Record<Exclude<Espacio, "efecto" | "fondo">, number[][]> = {
  cabeza: [
    [-9, -4, 18, 3],
    [-6, -9, 12, 5],
  ],
  cuello: [
    [-9, -2, 18, 3],
    [-2, 1, 4, 4],
  ],
  cuerpo: [[-11, -2, 22, 9]],
  ala: [
    [-1, -9, 3, 12],
    [-3, -12, 7, 4],
  ],
  espalda: [[-13, -6, 26, 18]],
  pies: [[-4, -1, 7, 4]],
};

function provisorio(
  g: CanvasRenderingContext2D,
  a: Accesorio,
  puntos: Punto[],
) {
  const forma = FORMA[a.espacio as keyof typeof FORMA];
  for (const [x, y] of puntos)
    for (const [dx, dy, w, h] of forma) {
      g.fillStyle = "#141414";
      g.fillRect(x + dx - 1, y + dy - 1, w + 2, h + 2);
      g.fillStyle = colorDe(a.id);
      g.fillRect(x + dx, y + dy, w, h);
    }
}

/** Chispas alrededor del cuerpo, mientras no haya hoja del efecto */
function chispas(
  g: CanvasRenderingContext2D,
  a: Accesorio,
  [x, y]: Punto,
  t: number,
) {
  g.fillStyle = colorDe(a.id);
  for (let i = 0; i < 6; i++) {
    const angulo = (i / 6) * Math.PI * 2 + t / 900;
    g.fillRect(
      Math.round(x + Math.cos(angulo) * 25) - 1,
      Math.round(y - 6 + Math.sin(angulo) * 21) - 1,
      3,
      3,
    );
  }
}

/** Dibuja el fondo (96 × 96) con la esquina de Mango en (18, 26) */
export function dibujarFondo(
  g: CanvasRenderingContext2D,
  cargar: Cargar,
  ropa: Ropa,
  accesorios: Accesorio[],
) {
  const a = accesorios.find((x) => x.id === ropa.fondo);
  if (!a) return;
  const pieza = PIEZAS[a.id];
  if (pieza) {
    const img = cargar(`accesorios/${pieza.archivo}`);
    if (img) g.drawImage(img, -18, -26);
    return;
  }
  g.fillStyle = colorDe(a.id);
  g.globalAlpha = 0.35;
  g.fillRect(-18, -26, 96, 96);
  g.globalAlpha = 1;
  g.fillRect(-18, 52, 96, 18);
}

/** Todas las imágenes que hacen falta para dibujar a Mango con esa ropa */
export function archivosDe(ropa: Ropa, accesorios: Accesorio[]) {
  const rutas = new Set<string>();
  const hojas: Hoja[] = ["idle", "caminata", "expresiones"];
  for (const hoja of hojas) {
    rutas.add(`sprites/${hoja}.png`);
    rutas.add(`sprites/${hoja}-sin-copete.png`);
    rutas.add(`accesorios/${hoja}-ala.png`);
  }
  for (const id of Object.values(ropa)) {
    const a = accesorios.find((x) => x.id === id);
    if (!a) continue;
    if (a.sprite)
      for (const lado of ["frente", "perfil"])
        rutas.add(`sprites/${a.sprite}-${lado}.png`);
    for (const lado of Object.values(PIEZAS[a.id]?.vistas ?? {}))
      for (const archivo of lado.archivos) rutas.add(`accesorios/${archivo}`);
  }
  return [...rutas];
}

/** Espera (hasta `ms`) a que estén cargadas; sigue igual si alguna falla */
export function precargar(cargar: Cargar, rutas: string[], ms: number) {
  return new Promise<void>((listo) => {
    const limite = performance.now() + ms;
    const revisar = () => {
      const faltan = rutas.filter((r) => !cargar(r));
      if (!faltan.length || performance.now() > limite) return listo();
      setTimeout(revisar, 60);
    };
    revisar();
  });
}

const PRENDAS = [
  "cabeza",
  "cuello",
  "cuerpo",
  "ala",
  "espalda",
  "pies",
] as const;

const tapaCopete = (a: Accesorio, espacio: Espacio) =>
  PIEZAS[a.id] ? PIEZAS[a.id].sinCopete : espacio === "cabeza";

export function usaHojaSinCopete(ropa: Ropa, accesorios: Accesorio[]) {
  return PRENDAS.some((espacio) => {
    const a = accesorios.find((a) => a.id === ropa[espacio]);
    return !!a && tapaCopete(a, espacio);
  });
}

/** Mango con todo puesto. El (0, 0) es la esquina de su celda. */
export function dibujarMango(
  g: CanvasRenderingContext2D,
  cargar: Cargar,
  { hoja, n, ropa, accesorios, t }: Vestido,
) {
  const vista =
    hoja === "caminata" || hoja === "base-perfil" ? "perfil" : "frente";
  const cuadros = anclajes.cuadros as Record<Hoja, Cuadro[]>;
  const puntos = cuadros[hoja][n];
  const base = cuadros[`base-${vista}`][0];
  const puesta = (espacio: Espacio) =>
    accesorios.find((a) => a.id === ropa[espacio]);

  /** Una imagen de pieza (80 × 80), corrida como se movió su punto */
  const estampar = (archivo: string, desde: Punto, hasta: Punto, sx = 0) => {
    const img = cargar(`accesorios/${archivo}`);
    if (img)
      g.drawImage(
        img,
        sx,
        0,
        80,
        80,
        hasta[0] - desde[0] - 10,
        hasta[1] - desde[1] - 20,
        80,
        80,
      );
  };
  /** Los archivos de la pieza en esta vista; null: sin dibujo todavía */
  const archivos = (a: Accesorio) => PIEZAS[a.id]?.vistas?.[vista].archivos;

  const vestir = (espacio: Exclude<Espacio, "efecto" | "fondo">) => {
    const a = puesta(espacio);
    if (!a) return;
    // Los tres sombreros del principio: 48 × 36 con pivote
    if (a.sprite) {
      const img = cargar(`sprites/${a.sprite}-${vista}.png`);
      const [px, py] = anclajes.sombrero.pivote;
      const [cx, cy] = puntos.cabeza;
      if (img) g.drawImage(img, cx - px, cy - py + 4);
      return;
    }
    const suyos = archivos(a);
    const donde = espacio === "pies" ? puntos.pies : [puntos[espacio]];
    if (!suyos) return provisorio(g, a, donde);
    if (espacio === "pies")
      puntos.pies.forEach((p, i) => {
        const archivo = `${a.id}-${vista}-${i + 1}.png`;
        if (suyos.includes(archivo)) estampar(archivo, base.pies[i], p);
      });
    else {
      const archivo = `${a.id}-${vista}.png`;
      if (suyos.includes(archivo))
        estampar(archivo, base[espacio], puntos[espacio]);
    }
  };

  const efecto = puesta("efecto");
  const pintarEfecto = (delante: boolean) => {
    if (!efecto) return;
    const pieza = PIEZAS[efecto.id];
    if (!pieza?.archivo) {
      if (delante) chispas(g, efecto, puntos.cuerpo, t);
      return;
    }
    if ((pieza.capa === "delante") !== delante) return;
    const cuadro = Math.floor(t / (pieza.ms ?? 160)) % (pieza.cuadros ?? 1);
    estampar(pieza.archivo, base.cuerpo, puntos.cuerpo, cuadro * 80);
  };

  const puestas = PRENDAS.flatMap((espacio) => {
    const a = puesta(espacio);
    return a ? [{ a, espacio }] : [];
  });
  const espalda = puesta("espalda");
  const espaldaDelante = !!espalda && PIEZAS[espalda.id]?.capa === "delante";

  pintarEfecto(false);
  // Partes de una pieza que quedan detrás de Mango
  for (const { a, espacio } of puestas) {
    const atras = `${a.id}-${vista}-atras.png`;
    if (espacio !== "pies" && archivos(a)?.includes(atras))
      estampar(atras, base[espacio], puntos[espacio]);
  }
  if (!espaldaDelante) vestir("espalda");

  // Con sombrero (también el provisorio) va la hoja sin copete
  const sinCopete = puestas.some(({ a, espacio }) => tapaCopete(a, espacio));
  const cuerpoDe = cargar(
    `sprites/${hoja}${sinCopete ? "-sin-copete" : ""}.png`,
  );
  if (cuerpoDe) g.drawImage(cuerpoDe, n * 60, 0, 60, 60, 0, 0, 60, 60);

  vestir("pies");
  vestir("cuerpo");
  vestir("cuello");
  // El ala vuelve a ir encima de la ropa, salvo que una prenda la cubra
  if (!puestas.some(({ a }) => PIEZAS[a.id]?.vistas?.[vista].cubreAla)) {
    const plumas = cargar(`accesorios/${hoja}-ala.png`);
    if (plumas) g.drawImage(plumas, n * 60, 0, 60, 60, 0, 0, 60, 60);
  }
  if (espaldaDelante) vestir("espalda");
  vestir("ala");
  vestir("cabeza");
  pintarEfecto(true);
}
