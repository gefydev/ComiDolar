/**
 * Monedas (economia.md, aprobada). No se compran ni valen fuera del juego.
 * Los números viven en `contenido/economia.json`.
 */
import reglas from "./contenido/economia.json";
import type { Estado } from "./guardado";

export const ECONOMIA = reglas;

export type Fuente =
  "evento" | "bono" | "racha" | "acumulado" | "logro" | "minijuego";

/** Día calendario de Buenos Aires (UTC-3, sin horario de verano). */
export const diaDe = (ms: number) =>
  Math.floor((ms - 3 * 3_600_000) / 86_400_000);

/**
 * Contadores del día. Solo avanzan: con el reloj atrasado se sigue usando el
 * último día cobrado, así no se vuelve a abrir el tope.
 */
export function hoyDe(estado: Estado, ahora: number) {
  const dia = diaDe(ahora);
  if (!estado.hoy || dia > estado.hoy.dia) {
    estado.ayer = estado.hoy ?? estado.ayer;
    estado.hoy = {
      dia,
      ganado: 0,
      jugados: 0,
      acumulados: 0,
      partidas: 0,
      minijuego: 0,
      bonoJuego: false,
      fuentes: {},
    };
  }
  return estado.hoy;
}

const lugar = (estado: Estado) =>
  Math.max(0, reglas.saldoMaximo - estado.monedas);

/** Suma respetando tope diario y saldo máximo. Devuelve lo que entró. */
export function cobrar(
  estado: Estado,
  monto: number,
  ahora: number,
  fuente: Fuente,
) {
  const hoy = hoyDe(estado, ahora);
  const entra = Math.max(
    0,
    Math.min(monto, reglas.topeDiario - hoy.ganado, lugar(estado)),
  );
  hoy.ganado += entra;
  if (entra) hoy.fuentes[fuente] = (hoy.fuentes[fuente] ?? 0) + entra;
  estado.monedas += entra;
  return entra;
}

/** Premios de logros que no entraron: no se pierden. */
export function cobrarPendiente(estado: Estado, ahora: number) {
  const entra = cobrar(estado, estado.porCobrar, ahora, "logro");
  estado.porCobrar -= entra;
  return entra;
}

/** Una vez por partida y fuera del tope diario. */
export function bienvenida(estado: Estado) {
  if (estado.bienvenida || !estado.tutorial) return 0;
  const entra = Math.min(reglas.bienvenida, lugar(estado));
  estado.monedas += entra;
  estado.bienvenida = true;
  return entra;
}

/**
 * Si el equipo tuvo la fecha adelantada, los contadores quedan en el futuro.
 * Con la hora confirmada por el servidor (`real`) se vuelven a hoy, sin reabrir
 * el tope: mañana se cobra normal. Solo con la hora del equipo no se hace,
 * porque atrasar y volver serviría para cobrar de nuevo.
 */
export function corregirFechas(estado: Estado, real: number) {
  const dia = diaDe(real);
  if (estado.hoy && estado.hoy.dia - dia > 1) estado.hoy.dia = dia;
  if (estado.racha && estado.racha.dia - dia > 1) estado.racha.dia = dia;
  if (estado.principal && estado.principal.dia - dia > 1)
    estado.principal.dia = dia;
}

/** Eventos que pasaron con la página cerrada: pago fijo, sin azar. */
export function pagarAcumulados(
  estado: Estado,
  cuantos: number,
  ahora: number,
) {
  const hoy = hoyDe(estado, ahora);
  const { monedas, maximoPorDia } = reglas.acumulado;
  const pagables = Math.max(
    0,
    Math.min(cuantos, maximoPorDia - hoy.acumulados),
  );
  hoy.acumulados += pagables;
  return cobrar(estado, pagables * monedas, ahora, "acumulado");
}

/**
 * Paso del ciclo de 7 días. Faltar la deja en pausa: al volver sigue en el
 * mismo escalón, sin perder nada (faltar no quita; volver rinde).
 */
export function contarDia(racha: Estado["racha"], ahora: number) {
  const dia = diaDe(ahora);
  if (racha && dia <= racha.dia) return racha;
  const dias = (racha?.dias ?? 0) + 1;
  return {
    dia,
    dias,
    paso: ((racha?.paso ?? 0) % reglas.racha.length) + 1,
    mejor: Math.max(racha?.mejor ?? 0, dias),
  };
}
