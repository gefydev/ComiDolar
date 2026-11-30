/**
 * Monedas ganadas (Diseño: diseno/premios/premios.js). Todo en función de t,
 * sin estado. Se dibuja en un canvas propio puesto dentro del `<dialog>`;
 * 1 px nativo = 3 px CSS.
 */
export type Variante = "evento" | "bono" | "resumen";
export interface Vuelo {
  variante: Variante;
  cantidad: number;
  desde: [number, number];
  hasta: [number, number];
  reducido: boolean;
}
export type Imagenes = Record<
  "moneda-giro" | "brillo" | "numeros",
  CanvasImageSource
>;

const ESCALA = 3;
const REDUCIDO = 700;
const V = {
  evento: { n: 6, salida: 60, vuelo: 640, espera: 120 },
  bono: { n: 8, salida: 55, vuelo: 760, espera: 260 },
  resumen: { n: 8, salida: 75, vuelo: 520, espera: 80 },
};

export function ajustarLienzo(lienzo: HTMLCanvasElement) {
  lienzo.width = Math.ceil(lienzo.clientWidth / ESCALA);
  lienzo.height = Math.ceil(lienzo.clientHeight / ESCALA);
  const g = lienzo.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  return g;
}

export function puntoDe(lienzo: HTMLElement, el: Element): [number, number] {
  const a = lienzo.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  return [
    Math.round((b.left + b.width / 2 - a.left) / ESCALA),
    Math.round((b.top + b.height / 2 - a.top) / ESCALA),
  ];
}

const cuantas = (o: Vuelo) =>
  Math.min(V[o.variante].n, Math.max(1, o.cantidad));

/** Milisegundo en que llega cada moneda */
export const llegadas = (o: Vuelo) => {
  const v = V[o.variante];
  return o.reducido
    ? [0]
    : Array.from(
        { length: cuantas(o) },
        (_, i) => v.espera + i * v.salida + v.vuelo,
      );
};

export const duracion = (o: Vuelo) =>
  o.reducido ? REDUCIDO : llegadas(o).at(-1)! + 250;

/** Cuánto sumar al contador en `t` */
export const valorEn = (t: number, o: Vuelo) => {
  const l = llegadas(o);
  return Math.round((o.cantidad * l.filter((x) => t >= x).length) / l.length);
};

function numero(
  g: CanvasRenderingContext2D,
  img: Imagenes,
  texto: string,
  x: number,
  y: number,
) {
  let px = Math.round(x - (texto.length * 7) / 2);
  for (const ch of texto) {
    const i = "0123456789+".indexOf(ch);
    g.drawImage(img.numeros, i * 8, 0, 8, 12, px, Math.round(y), 8, 12);
    px += 7;
  }
}

const mezcla = (a: number, b: number, u: number) => a + (b - a) * u;
const dentro = (v: number, max: number) => Math.max(8, Math.min(max - 8, v));

/** Salto (o caída) hasta un punto intermedio y vuelo al contador */
function punto(o: Vuelo, i: number, u: number, ancho: number) {
  const [x0, y0] = o.desde;
  const [x1, y1] = o.hasta;
  const k = i / (cuantas(o) - 1 || 1) - 0.5;
  if (o.variante === "resumen") {
    const e = u * u;
    return [
      mezcla(x0, x1, e) + Math.sin(u * Math.PI) * 14 * (i % 2 ? 1 : -1),
      mezcla(y0, y1, e),
    ];
  }
  const abre = Math.min(90, ancho * 0.5);
  const mx = dentro(x0 + k * abre, ancho);
  const my =
    o.variante === "bono"
      ? y0
      : Math.max(8, y0 - Math.min(34 + (i % 3) * 10, y0 * 0.7));
  if (u < 0.45) {
    const a = u / 0.45;
    return o.variante === "bono"
      ? [
          dentro(mezcla(x0 + k * abre * 1.3, mx, a), ancho),
          mezcla(-16, my, a * a),
        ]
      : [mezcla(x0, mx, a), mezcla(y0, my, 1 - (1 - a) * (1 - a))];
  }
  const b = (u - 0.45) / 0.55;
  return [mezcla(mx, x1, b * b), mezcla(my, y1, b * b)];
}

export function dibujarMonedas(
  g: CanvasRenderingContext2D,
  img: Imagenes,
  t: number,
  o: Vuelo,
) {
  const v = V[o.variante];
  const [x0, y0] = o.desde;
  if (t >= duracion(o)) return;
  if (o.reducido)
    return numero(g, img, `+${o.cantidad}`, x0, Math.max(2, y0 - 30));
  for (let i = 0; i < cuantas(o); i++) {
    const tv = t - v.espera - i * v.salida;
    if (tv < 0) continue;
    if (tv < v.vuelo) {
      const [x, y] = punto(o, i, tv / v.vuelo, g.canvas.width);
      const cuadro = (Math.floor(tv / 60) + i) % 8;
      g.drawImage(
        img["moneda-giro"],
        cuadro * 16,
        0,
        16,
        16,
        Math.round(x - 8),
        Math.round(y - 8),
        16,
        16,
      );
    } else if (tv < v.vuelo + 240) {
      g.drawImage(
        img.brillo,
        Math.floor((tv - v.vuelo) / 40) * 12,
        0,
        12,
        12,
        Math.round(o.hasta[0] - 6 + ((i % 3) - 1) * 4),
        Math.round(o.hasta[1] - 6 + (i % 2) * 3),
        12,
        12,
      );
    }
  }
  const sube = Math.min(1, t / 320);
  numero(g, img, `+${o.cantidad}`, x0, Math.max(2, y0 - 30 - sube * 14));
}
