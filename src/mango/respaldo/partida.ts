/**
 * Qué viaja al respaldo. La misma limpieza corre en el servidor: solo ids,
 * números y fechas, sin texto libre, para que nadie pueda alojar contenido.
 */
import { interpretar, sanearPronosticos, type Estado } from "../guardado";
import { esFecha } from "../subebaja";

export type Partida = Omit<Estado, "dichas" | "respaldo">;

/** Alcanza para la colección completa con todas las historias jugadas */
export const MAXIMO_BYTES = 32 * 1024;

const ID = /^[A-Za-z0-9-]{1,32}$/;
const ids = (lista: string[], tope: number) =>
  lista.filter((v) => ID.test(v)).slice(-tope);
const soloIds = (ropa: Estado["ropa"]) =>
  Object.fromEntries(Object.entries(ropa).filter(([, v]) => ID.test(v)));
/** Claves que son ids, y no más que unas pocas */
const porVoz = (v: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(v)
      .filter(([k]) => ID.test(k))
      .slice(0, 12),
  );
const id = (v: string, si: string) => (ID.test(v) ? v : si);

export function limpiar(entrada: unknown): Partida | null {
  if (typeof entrada !== "object" || entrada === null) return null;
  if ((entrada as { v?: unknown }).v !== 1) return null;
  const e: Partial<Estado> = interpretar(JSON.stringify(entrada));
  const completo = e as Estado;
  delete e.dichas;
  delete e.respaldo;
  return {
    ...(e as Partida),
    personalidad: id(completo.personalidad, "optimista"),
    pendiente:
      completo.pendiente && ID.test(completo.pendiente.id)
        ? completo.pendiente
        : null,
    vistos: completo.vistos.filter((v) => ID.test(v.id)).slice(-100),
    accesorios: ids(completo.accesorios, 231),
    // `interpretar` deja solo piezas propias; acá, además, solo ids
    ropa: soloIds(completo.ropa),
    conjuntos: completo.conjuntos.map((c) => c && soloIds(c)),
    // Lo que es solo para medir no viaja (sus claves serían texto libre)
    hoy: completo.hoy && { ...completo.hoy, fuentes: {} },
    // El día de un evento sensible va con la copia: no hay minijuegos ese día
    oros: Object.fromEntries(
      Object.entries(completo.oros).map(([j, d]) => [j, d?.slice(-30)]),
    ),
    // Sin repetidos ni basura: cada pronóstico paga una sola vez
    pronosticos: sanearPronosticos(completo.pronosticos),
    ultimoPronostico: esFecha(completo.ultimoPronostico)
      ? completo.ultimoPronostico
      : "",
    aciertos: Number.isInteger(completo.aciertos) ? completo.aciertos : 0,
    ayer: null,
    // El viaje en curso es de este dispositivo: no viaja
    travesia: null,
    destinosViajados: completo.destinosViajados.slice(0, 10),
    diasDeViaje: completo.diasDeViaje.slice(-10),
    historias: ids(completo.historias, 300),
    paginasJugadas: ids(completo.paginasJugadas, 300),
    paginasLeidas: ids(completo.paginasLeidas, 300),
    paginasSinCobrar: ids(completo.paginasSinCobrar, 300),
    nido: completo.nido,
    siglos: [...new Set(completo.siglos)].slice(-30),
    logros: ids(completo.logros, 100),
    marcas: ids(completo.marcas, 20),
    // Los logros de una vez más un hito por tramo de la zona (crece con las épocas)
    hitos: ids(completo.hitos, 120),
    // Qué cinemáticas ya vio: si no viaja, restaurar la copia las repite
    cines: ids(completo.cines, 300),
    efemerideVista: ids(completo.efemerideVista, 16),
    // La suscripción es de este dispositivo: no viaja en la copia
    avisos: [],
    voces: porVoz(completo.voces),
    leidas: porVoz(completo.leidas),
  };
}

/**
 * Resumen del progreso, para saber si hay algo nuevo que subir. No cuenta lo
 * que cambia solo (relojes y eventos vistos).
 */
export function huella(estado: Estado | Partida) {
  const texto = JSON.stringify([
    estado.casa,
    estado.personalidad,
    estado.tutorial,
    estado.checkpoint?.anio ?? null,
    estado.jugados,
    estado.monedas,
    estado.porCobrar,
    estado.accesorios,
    estado.ropa,
    estado.conjuntos,
    estado.principal?.casa ?? null,
    estado.historias,
    estado.casas,
    estado.logros,
    estado.marcas,
    estado.tramos,
    estado.caminado,
    estado.hitos,
    estado.cines,
    estado.canjes,
    estado.dias,
    estado.voces,
    estado.leidas,
    estado.viajes,
    estado.viajesSinNada,
    estado.sinNadaSeguidos,
    estado.destinosViajados,
    estado.diasDeViaje,
    estado.sellos,
    estado.barro,
    estado.misionesHechas,
    estado.semanalesHechas,
    estado.cofres,
    estado.cofresAbiertos,
    // Para que la copia no quede vieja: la visita y las misiones de hoy
    estado.visita,
    estado.ultimoRegreso,
    estado.misiones,
    estado.regresos,
    estado.oroTotal,
    // El cupo y los topes del día: si no, restaurar una copia vieja los reabre
    estado.hoy && [
      estado.hoy.dia,
      estado.hoy.ganado,
      estado.hoy.jugados,
      estado.hoy.acumulados,
      estado.hoy.partidas,
      estado.hoy.minijuego,
      estado.hoy.bonoJuego,
    ],
    estado.oros,
    estado.sensibleDia,
    // Los pronósticos y el último día jugado: si no, la copia pierde un cobro
    estado.pronosticos,
    estado.ultimoPronostico,
    estado.aciertos,
    estado.paginasJugadas,
    estado.paginasLeidas,
    estado.paginasSinCobrar,
    estado.sinMate,
    estado.nido,
    estado.efemerideVista,
    estado.avisosOfrecidos,
    estado.efemerideSensible,
    estado.mateDia,
    estado.sinAvisos,
    estado.racha,
  ]);
  // FNV-1a: alcanza para comparar, no es de seguridad
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++)
    h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}
