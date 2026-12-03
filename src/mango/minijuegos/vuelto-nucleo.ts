/**
 * Reglas de El vuelto, sin pantalla: sirve para el juego y para medir los
 * umbrales de medalla con jugadores simulados.
 * Cada cliente paga con un billete y hay que darle el vuelto justo con monedas
 * de 1, 5 y 10. Cada vez hay menos tiempo por cliente. Es de cuentas, no de
 * reflejos: sirve para quien no puede jugar los otros.
 */
import { rng } from "./comun";

export const DURACION_VUELTO = 60_000;
/** Entre un cliente y el siguiente */
export const PAUSA_VUELTO_MS = 600;
export const MONEDAS = [1, 5, 10] as const;
export type Moneda = (typeof MONEDAS)[number];
/** Con la pausa y al menos un toque por cliente, nadie llega a más */
export const TOPE_VUELTO = Math.floor(
  DURACION_VUELTO / (PAUSA_VUELTO_MS + 150),
);

export interface Cliente {
  cuenta: number;
  pago: number;
  vuelto: number;
}

/** Cuántas monedas hacen falta como mínimo (para medir y para probar) */
export function monedasMinimas(vuelto: number) {
  return Math.floor(vuelto / 10) + Math.floor((vuelto % 10) / 5) + (vuelto % 5);
}

export function nucleoVuelto(reducido: boolean, semilla: number) {
  const R = rng(semilla);
  const s = {
    t: 0,
    aciertos: 0,
    fallos: 0,
    cliente: null as Cliente | null,
    /** Lo que se le dio hasta ahora */
    dado: [] as Moneda[],
    suma: 0,
    /** ms que le quedan al cliente */
    resta: 0,
    total: 0,
    fase: "pausa" as "atiende" | "pausa",
    pausa: 0,
    ultimo: null as "ok" | "mal" | "tarde" | null,
    fin: false,
  };

  /** Tiempo por cliente: baja con los aciertos hasta un piso */
  const tiempo = () =>
    Math.round(Math.max(3500, 7500 - 220 * s.aciertos) * (reducido ? 1.5 : 1));

  function nuevoCliente(): Cliente {
    const n = s.aciertos + s.fallos;
    const [a, b] = n < 3 ? [3, 14] : n < 8 ? [6, 24] : [9, 39];
    const vuelto = a + Math.floor(R() * (b - a + 1));
    const billetes = [20, 50, 100, 200];
    // El billete más chico que alcanza, con al menos 5 de cuenta
    const pago = billetes.find((p) => p >= vuelto + 5) ?? 200;
    return { cuenta: pago - vuelto, pago, vuelto };
  }

  function atender() {
    s.cliente = nuevoCliente();
    s.dado = [];
    s.suma = 0;
    s.total = s.resta = tiempo();
    s.fase = "atiende";
  }
  const cerrar = (ultimo: "ok" | "mal" | "tarde") => {
    if (ultimo === "ok") s.aciertos++;
    else s.fallos++;
    s.ultimo = ultimo;
    s.fase = "pausa";
    s.pausa = PAUSA_VUELTO_MS;
  };
  atender();

  /** Da una moneda; se cierra sola al llegar al vuelto o pasarse */
  function dar(moneda: Moneda) {
    if (s.fin || s.fase !== "atiende" || !s.cliente) return false;
    s.dado.push(moneda);
    s.suma += moneda;
    if (s.suma === s.cliente.vuelto) cerrar("ok");
    else if (s.suma > s.cliente.vuelto) cerrar("mal");
    return true;
  }
  /** Saca todo lo que se había puesto */
  function vaciar() {
    if (s.fin || s.fase !== "atiende") return false;
    s.dado = [];
    s.suma = 0;
    return true;
  }

  function paso(dt: number) {
    if (s.fin) return false;
    s.t += dt;
    if (s.fase === "atiende") {
      s.resta -= dt;
      if (s.resta <= 0) cerrar("tarde");
    } else {
      s.pausa -= dt;
      if (s.pausa <= 0) atender();
    }
    if (s.t >= DURACION_VUELTO) {
      s.fin = true;
      return true;
    }
    return false;
  }

  return { s, paso, dar, vaciar };
}
