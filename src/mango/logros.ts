/**
 * Logros (economia-v3.md §3.5): una vez cada uno, sin azar y sin depender de
 * eventos sensibles. Nunca se pierden. Los premios entran bajo el tope del día.
 */
import { completas, premiar } from "./colecciones";
import { cobrarPendiente, diaDe } from "./economia";
import type { Estado } from "./guardado";
import type { Accesorio, Logro } from "./tipos";

/** Tramos de §1.3, por año de inicio */
export const TRAMOS = [1580, 1650, 1700, 1750];
/** Los destinos del menú Viajar (espejo de `DESTINOS` en travesia.ts) */
const DESTINOS_MENU = [...TRAMOS, 1800, 1850, 1900, 1950, 1984, 2001];
export const tramoDeAnio = (anio: number) =>
  anio < 1580 || anio > 1799
    ? null
    : TRAMOS.filter((d) => anio >= d).length - 1;

/** Un lugar de la zona jugable (`manifest.json › escenas`): es un «tramo» del juego */
export interface TramoDeZona {
  id: string;
  desde: number;
  hasta: number;
}
// En 1976–1983 todas las historias son sensibles y ninguna cuenta para premios.
export const tramosConLogro = <T extends TramoDeZona>(escenas: T[]) =>
  escenas.filter((s) => s.id !== "buenos-aires-1976");

export const hitoDeEscena = (id: string) => `escena-${id}`;

/** Anota el tramo de la zona donde se jugó una historia */
export function anotarEscena(
  estado: Estado,
  anio: number,
  escenas: TramoDeZona[],
) {
  const tramo = escenas.find((s) => anio >= s.desde && anio <= s.hasta);
  if (tramo) anotar(estado, hitoDeEscena(tramo.id));
}

/**
 * Los tramos de la zona donde ya se jugó. Antes de este registro se contaban
 * cuatro tramos de 1580 a 1799: esos también cuentan, por el lugar que les toca.
 */
export const tramosJugados = (estado: Estado, escenas: TramoDeZona[]) =>
  tramosConLogro(escenas).filter(
    (s) =>
      estado.hitos.includes(hitoDeEscena(s.id)) ||
      estado.tramos.some((i) => TRAMOS[i] >= s.desde && TRAMOS[i] <= s.hasta),
  ).length;

/** Capicúa solo de cuatro cifras en adelante: antes casi todo lo es (1, 11, 101…) */
export const esCapicua = (anio: number) =>
  anio >= 1001 && String(anio) === [...String(anio)].reverse().join("");

export const DIAS_SIN_VOLVER = 14;
export const TOQUES_EN_SILENCIO = 10;
export const SIN_SUERTE_SEGUIDOS = 5;

export interface Contexto {
  accesorios: Accesorio[];
  /** Cuántas frases tiene cada personalidad */
  frases: Record<string, number>;
  /** Los tramos de la zona jugable (del manifiesto); para el logro de jugarlos todos */
  escenas?: TramoDeZona[];
  /** Hora confirmada por el servidor; sin ella no se dan premios por días */
  real?: number | null;
}

const bits = (n: number) => n.toString(2).replace(/0/g, "").length;
const mayor = (lista: number[]) => Math.max(0, ...lista);

/** Anota algo que pasó una vez; los logros "hito" usan su propio id */
export function anotar(estado: Estado, hito: string) {
  if (!estado.hitos.includes(hito)) estado.hitos.push(hito);
}

export function progreso(logro: Logro, estado: Estado, contexto: Contexto) {
  const puestas = () =>
    Object.values(estado.ropa).map((id) =>
      contexto.accesorios.find((a) => a.id === id),
    );
  const cuanto = (): number => {
    switch (logro.tipo) {
      case "jugados":
        return estado.jugados;
      case "racha":
        return estado.racha?.mejor ?? 0;
      case "siglos":
        return estado.siglos.filter((s) => s === 16 || s === 17).length;
      case "historias":
        return estado.historias.length;
      case "acarette":
        return estado.historias.filter((id) => id.startsWith("B-")).length;
      case "casas":
        return estado.casas.length;
      case "tramos":
        return tramosJugados(estado, contexto.escenas ?? []);
      case "caminado":
        return estado.caminado;
      case "extremos":
        return ["visto-1580", "visto-1799"].filter((h) =>
          estado.hitos.includes(h),
        ).length;
      case "canjes":
        return estado.canjes;
      case "puestas":
        return Object.keys(estado.ropa).length;
      case "piezas":
        return estado.accesorios.length;
      case "dias":
        return estado.dias;
      case "voces":
        return Object.keys(estado.voces).length;
      case "mismaVoz":
        return mayor(Object.values(estado.voces));
      case "frases":
        return Object.entries(estado.leidas).some(
          ([voz, leidas]) => bits(leidas) >= (contexto.frases[voz] ?? Infinity),
        )
          ? 1
          : 0;
      case "lista":
        return estado.historias.filter((id) => logro.eventos!.includes(id))
          .length;
      case "destino":
        // El destino con más piezas de época propias
        return mayor(
          TRAMOS.map(
            (desde) =>
              contexto.accesorios.filter(
                (a) =>
                  a.rareza === "epoca" &&
                  a.destino?.[0] === desde &&
                  estado.accesorios.includes(a.id),
              ).length,
          ),
        );
      case "destinosPuestos":
        return new Set(
          puestas().flatMap((a) =>
            a?.destino
              ? [DESTINOS_MENU.filter((d) => a.destino![0] >= d).length]
              : [],
          ),
        ).size;
      case "nido":
        return estado.nido;
      case "oros":
        return estado.oroTotal;
      case "orosLluvia":
        return estado.oros.lluvia?.length ?? 0;
      case "aciertos":
        return estado.aciertos;
      case "misiones":
        return estado.misionesHechas;
      case "semanales":
        return estado.semanalesHechas;
      case "viajes":
        return estado.viajes;
      case "viajesSinNada":
        return estado.viajesSinNada;
      case "destinosViajados":
        return estado.destinosViajados.length;
      case "hito":
        return estado.hitos.includes(logro.id) ? 1 : 0;
      case "colecciones":
        return completas(estado);
      case "pronto":
        return 0;
    }
  };
  return Math.min(cuanto(), logro.meta);
}

/** Los que dependen de la fecha o del saldo de este momento */
function hitosDeAhora(estado: Estado, ahora: number, real?: number | null) {
  // Fecha de Buenos Aires (UTC-3)
  const fecha = new Date(ahora - 3 * 3_600_000).toISOString().slice(5, 10);
  if (fecha === "05-25") anotar(estado, "dos-de-mayo");
  if (fecha === "07-09") anotar(estado, "julio-patrio");
  if (estado.monedas === 1000) anotar(estado, "numero-redondo");
  const { principal } = estado;
  // dia 0: partidas de antes de que existiera la principal
  // Con la hora del equipo alcanzaría con adelantarlo
  if (real && principal?.dia && diaDe(real) - principal.dia >= 7)
    anotar(estado, "fiel-a-una-cotizacion");
}

/** Anota los recién cumplidos, entrega sus premios y devuelve los nuevos. */
export function revisarLogros(
  estado: Estado,
  logros: Logro[],
  ahora: number,
  contexto: Contexto,
) {
  // Antes del tutorial no se da nada
  if (!estado.tutorial) return [];
  hitosDeAhora(estado, ahora, contexto.real);
  // El legendario de cada colección completa entra al ropero, sin ponerse
  premiar(estado);
  const nuevos = logros.filter(
    (l) =>
      l.tipo !== "pronto" &&
      !estado.logros.includes(l.id) &&
      progreso(l, estado, contexto) >= l.meta,
  );
  estado.logros.push(...nuevos.map((l) => l.id));
  estado.porCobrar += nuevos.reduce((total, l) => total + l.monedas, 0);
  // Todos los conseguidos, no solo los nuevos: así llega la pieza a quien
  // tenía el logro de antes. `sumar` no repite ni vuelve a poner la ropa.
  // Van al ropero sin ponerse: ponerlas solas cumpliría otros logros
  for (const l of logros) {
    if (!l.pieza || !estado.logros.includes(l.id)) continue;
    if (!estado.accesorios.includes(l.pieza)) estado.accesorios.push(l.pieza);
  }
  cobrarPendiente(estado, ahora);
  return nuevos;
}

/**
 * De los recién conseguidos, cuáles quedaron sin cobrar: lo que falta pagar
 * es lo último que se anotó.
 */
export function sinCobrar(nuevos: Logro[], porCobrar: number) {
  const ids = new Set<string>();
  let falta = porCobrar;
  for (const l of [...nuevos].reverse()) {
    if (falta <= 0) break;
    if (!l.monedas) continue;
    ids.add(l.id);
    falta -= l.monedas;
  }
  return ids;
}
