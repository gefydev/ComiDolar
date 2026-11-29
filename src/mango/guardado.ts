/** Partida local: `localStorage` con versión. Nunca lanza. */
import type { Casa } from "@/lib/cotizaciones";

export const CLAVE = "mango.v1";

export const CASAS_MANGO = [
  "oficial",
  "blue",
  "bolsa",
  "contadoconliqui",
  "tarjeta",
  "cripto",
] as const satisfies readonly Casa[];
export type CasaMango = (typeof CASAS_MANGO)[number];

export const NOMBRES_MANGO: Record<CasaMango, string> = {
  oficial: "Oficial",
  blue: "Blue",
  bolsa: "MEP",
  contadoconliqui: "CCL",
  tarjeta: "Tarjeta",
  cripto: "Cripto",
};

export interface Estado {
  v: 1;
  casa: CasaMango;
  personalidad: string;
  tutorial: boolean;
  checkpoint: {
    casa: CasaMango;
    venta: number;
    anio: number;
    momento: number;
  } | null;
  /** Reloj de eventos: es uno solo, cambiar de cotización no lo reinicia */
  ultimo: number;
  pendiente: { id: string; anio: number } | null;
  vistos: { id: string; t: number }[];
  jugados: number;
  acumulados: number;
  accesorios: string[];
  puesto: string | null;
}

export const nuevo = (): Estado => ({
  v: 1,
  casa: "oficial",
  personalidad: "optimista",
  tutorial: false,
  checkpoint: null,
  ultimo: 0,
  pendiente: null,
  vistos: [],
  jugados: 0,
  acumulados: 0,
  accesorios: [],
  puesto: null,
});

const objeto = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
const numero = (v: unknown, si: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : si;
const cadena = (v: unknown, si: string) => (typeof v === "string" ? v : si);
const casa = (v: unknown): CasaMango =>
  CASAS_MANGO.find((c) => c === v) ?? "oficial";

/** Lee campo por campo: una copia rota o vieja no rompe el juego. */
export function interpretar(crudo: string | null): Estado {
  let d: Record<string, unknown>;
  try {
    d = objeto(JSON.parse(crudo ?? "null"));
  } catch {
    return nuevo();
  }
  if (d.v !== 1) return nuevo();
  const base = nuevo();
  const cp = objeto(d.checkpoint);
  const p = objeto(d.pendiente);
  const accesorios = Array.isArray(d.accesorios)
    ? d.accesorios.filter((a): a is string => typeof a === "string")
    : [];
  return {
    v: 1,
    casa: casa(d.casa),
    personalidad: cadena(d.personalidad, base.personalidad),
    tutorial: d.tutorial === true,
    checkpoint:
      typeof cp.anio === "number" && typeof cp.venta === "number"
        ? {
            casa: casa(cp.casa),
            venta: cp.venta,
            anio: cp.anio,
            momento: numero(cp.momento, 0),
          }
        : null,
    ultimo: numero(d.ultimo, 0),
    pendiente:
      typeof p.id === "string" ? { id: p.id, anio: numero(p.anio, 0) } : null,
    vistos: Array.isArray(d.vistos)
      ? d.vistos
          .map(objeto)
          .filter((v) => typeof v.id === "string" && typeof v.t === "number")
          .map((v) => ({ id: v.id as string, t: v.t as number }))
          .slice(-200)
      : [],
    jugados: numero(d.jugados, 0),
    acumulados: numero(d.acumulados, 0),
    accesorios,
    puesto: accesorios.includes(d.puesto as string)
      ? (d.puesto as string)
      : null,
  };
}

/**
 * Cada cambio relee lo guardado antes de escribir, así dos pestañas no se
 * pisan. Si no hay `localStorage` (modo privado), queda en memoria.
 */
export function crearAlmacen(
  almacen: () => Pick<Storage, "getItem" | "setItem"> = () => localStorage,
) {
  let memoria = nuevo();
  let persiste = true;
  const leer = (): Estado => {
    try {
      if (persiste) memoria = interpretar(almacen().getItem(CLAVE));
    } catch {
      persiste = false;
    }
    return memoria;
  };
  return {
    leer,
    cambiar<T>(cambio: (estado: Estado) => T): T {
      const estado = leer();
      const resultado = cambio(estado);
      try {
        almacen().setItem(CLAVE, JSON.stringify(estado));
      } catch {
        persiste = false;
      }
      return resultado;
    },
    persiste: () => persiste,
  };
}
