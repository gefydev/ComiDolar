/** Partida local: `localStorage` con versión. Nunca lanza. */
import type { Casa } from "@/lib/cotizaciones";
import { ECONOMIA } from "./economia";
import { normalizarCodigo } from "./respaldo/codigo";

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
  /** Ids de eventos distintos jugados (sin los sensibles) */
  historias: string[];
  /** Siglos en los que jugó: 16 = los 1600 */
  siglos: number[];
  casas: CasaMango[];
  racha: { dia: number; dias: number; paso: number; mejor: number } | null;
  monedas: number;
  /** Premios de logros que todavía no entraron por tope o saldo */
  porCobrar: number;
  bienvenida: boolean;
  /** Lo cobrado en el día (de Buenos Aires) */
  hoy: {
    dia: number;
    ganado: number;
    jugados: number;
    acumulados: number;
  } | null;
  logros: string[];
  marcas: string[];
  /** Última frase dicha en cada momento, para no repetirla */
  dichas: Record<string, string>;
  /** Copia anónima en la nube. No viaja dentro de la propia copia. */
  respaldo: {
    codigo: string | null;
    rev: number;
    /** Resumen de lo último subido */
    huella: string;
    /** La persona borró su copia: no se vuelve a crear sola */
    apagado: boolean;
    /** Resúmenes enviados sin respuesta: la copia puede ser una de estas */
    enviadas: string[];
    /** Código de la partida que había antes de cargar otra */
    anterior: string | null;
  };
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
  historias: [],
  siglos: [],
  casas: [],
  racha: null,
  monedas: 0,
  porCobrar: 0,
  bienvenida: false,
  hoy: null,
  logros: [],
  marcas: [],
  dichas: {},
  respaldo: {
    codigo: null,
    rev: 0,
    huella: "",
    apagado: false,
    enviadas: [],
    anterior: null,
  },
});

const objeto = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
const numero = (v: unknown, si: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : si;
const cadena = (v: unknown, si: string) => (typeof v === "string" ? v : si);
const casa = (v: unknown): CasaMango =>
  CASAS_MANGO.find((c) => c === v) ?? "oficial";

const textos = (v: unknown) =>
  Array.isArray(v)
    ? [...new Set(v.filter((a): a is string => typeof a === "string"))]
    : [];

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
  const accesorios = textos(d.accesorios);
  const r = objeto(d.racha);
  const h = objeto(d.hoy);
  const copia = objeto(d.respaldo);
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
    historias: textos(d.historias),
    siglos: Array.isArray(d.siglos)
      ? d.siglos.filter((s): s is number => typeof s === "number")
      : [],
    casas: textos(d.casas).filter((c): c is CasaMango =>
      (CASAS_MANGO as readonly string[]).includes(c),
    ),
    racha:
      typeof r.dia === "number" && typeof r.dias === "number"
        ? {
            dia: r.dia,
            dias: r.dias,
            paso: numero(r.paso, 1),
            mejor: numero(r.mejor, r.dias),
          }
        : null,
    monedas: Math.min(numero(d.monedas, 0), ECONOMIA.saldoMaximo),
    porCobrar: numero(d.porCobrar, 0),
    bienvenida: d.bienvenida === true,
    hoy:
      typeof h.dia === "number"
        ? {
            dia: h.dia,
            ganado: numero(h.ganado, 0),
            jugados: numero(h.jugados, 0),
            acumulados: numero(h.acumulados, 0),
          }
        : null,
    logros: textos(d.logros),
    marcas: textos(d.marcas),
    respaldo: {
      codigo: normalizarCodigo(copia.codigo),
      rev: numero(copia.rev, 0),
      huella: cadena(copia.huella, ""),
      apagado: copia.apagado === true,
      enviadas: textos(copia.enviadas).slice(0, 5),
      anterior: normalizarCodigo(copia.anterior),
    },
    dichas: Object.fromEntries(
      Object.entries(objeto(d.dichas)).filter(
        (par): par is [string, string] => typeof par[1] === "string",
      ),
    ),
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
