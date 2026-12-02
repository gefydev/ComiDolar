import datos from "../contenido/siluetas-lluvia.json";
import { SUELO } from "./comun";

export const MANGO_Y = SUELO - 57;
export const CELDA_VESTIDA = 80;
export const ANCHO_MANGO = 60;

/** Dos palabras por fila permiten comprobar hasta 60 píxeles en paralelo. */
function filas(base64: string, lado: number, espejo = false) {
  const bits = atob(base64);
  const filas = new Uint32Array(lado * 2);
  for (let y = 0; y < lado; y++)
    for (let x = 0; x < lado; x++) {
      const i = y * lado + x;
      if (!(bits.charCodeAt(i >> 3) & (1 << (i & 7)))) continue;
      const col = espejo ? lado - 1 - x : x;
      filas[y * 2 + (col >> 5)] |= 1 << (col & 31);
    }
  return filas;
}

function cargarMango(mascaras: typeof datos.mango) {
  const cargar = (base64: string) => [
    filas(base64, ANCHO_MANGO),
    filas(base64, ANCHO_MANGO, true),
  ];
  return {
    idle: mascaras.idle.map(cargar),
    caminata: mascaras.caminata.map(cargar),
    expresiones: mascaras.expresiones.map(cargar),
  };
}

const cuerpos = [cargarMango(datos.mango), cargarMango(datos.sinCopete)];
const objetos = {
  moneda: { lado: 16, mascara: filas(datos.moneda, 16) },
  cascote: { lado: 14, mascara: filas(datos.cascote, 14) },
};

interface Movimiento {
  x: number;
  dir: number;
  t: number;
  mov: boolean;
  alegre: number;
  aturdido: number;
}

export function poseDe(s: Movimiento) {
  if (s.aturdido > 0) return { hoja: "expresiones", n: 2 } as const;
  if (s.mov) return { hoja: "caminata", n: Math.floor(s.t / 90) % 8 } as const;
  if (s.alegre > 0) return { hoja: "expresiones", n: 0 } as const;
  return { hoja: "idle", n: 0 } as const;
}

/** Contacto entre píxeles opacos en las mismas coordenadas que el canvas. */
export function tocaMango(
  s: Movimiento,
  tipo: keyof typeof objetos,
  x: number,
  y: number,
  sinCopete = false,
) {
  const { lado, mascara } = objetos[tipo];
  const dx = Math.round(x - lado / 2) - (Math.round(s.x) - ANCHO_MANGO / 2);
  const dy = Math.round(y - lado / 2) - MANGO_Y;
  if (
    dx >= ANCHO_MANGO ||
    dx + lado <= 0 ||
    dy >= ANCHO_MANGO ||
    dy + lado <= 0
  )
    return false;

  const { hoja, n } = poseDe(s);
  const cuerpo =
    cuerpos[Number(sinCopete)][hoja][hoja === "expresiones" ? n / 2 : n][
      Number(s.dir < 0)
    ];
  for (let y = Math.max(0, -dy); y < Math.min(lado, ANCHO_MANGO - dy); y++) {
    const pixeles = mascara[y * 2];
    // La fila del objeto puede quedar a caballo de ambas palabras del cuerpo.
    const izquierda = dx < 0 ? pixeles >>> -dx : dx < 32 ? pixeles << dx : 0;
    const derecha =
      dx >= 32 ? pixeles << (dx - 32) : dx > 0 ? pixeles >>> (32 - dx) : 0;
    const fila = (dy + y) * 2;
    if (cuerpo[fila] & izquierda || cuerpo[fila + 1] & derecha) return true;
  }
  return false;
}
