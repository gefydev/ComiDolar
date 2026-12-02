/** El vuelto: 60 s, dar el vuelto justo con monedas de 1, 5 y 10. */
import type { Opciones, Partida } from "./comun";
import {
  DURACION_VUELTO,
  MONEDAS,
  nucleoVuelto,
  type Moneda,
} from "./vuelto-nucleo";

const mensajes = {
  ok: "¡Justo!",
  mal: "Te pasaste.",
  tarde: "Se cansó de esperar.",
};

export function vuelto(
  el: HTMLElement,
  { reducido, semilla, alFin }: Opciones,
): Partida {
  const { s, paso, dar, vaciar } = nucleoVuelto(reducido, semilla);
  const q = <T extends HTMLElement = HTMLElement>(sel: string) =>
    el.querySelector<T>(sel)!;
  const barra = q(".mj-barra i");
  const seg = q(".mj-seg");
  const aciertos = q(".mj-pts");
  const velo = q(".mj-velo");
  const cuenta = q(".mj-vt-cuenta");
  const cli = q(".mj-vt-cli");
  const dado = q(".mj-vt-dado");
  const estado = q(".mj-vt-estado");
  const espera = q(".mj-vt-espera i");
  const botones = [...el.querySelectorAll<HTMLButtonElement>("[data-moneda]")];
  const sacar = q<HTMLButtonElement>(".mj-vt-sacar");
  let activo = false;
  let terminada = false;
  let reloj = 0;
  let ult = 0;
  let cliente = s.cliente;
  /** Cuántos clientes pasaron: cada tres, la misma ave */
  let numero = 0;
  const ave = (cara: number) => {
    cli.style.setProperty("--a", String(numero % 3));
    cli.style.setProperty("--c", String(cara));
  };
  let fase = s.fase;
  let ultimo = s.ultimo;

  const hay = () => activo && s.fase === "atiende";
  function pinta() {
    barra.style.transform = `scaleX(${Math.max(0, 1 - s.t / DURACION_VUELTO)})`;
    seg.textContent = String(
      Math.max(0, Math.ceil((DURACION_VUELTO - s.t) / 1000)),
    );
    aciertos.textContent = String(s.aciertos);
    espera.style.transform = `scaleX(${s.fase === "atiende" ? Math.max(0, s.resta / s.total) : 0})`;
    dado.textContent = `Le diste: $${s.suma}`;
    for (const b of botones) b.setAttribute("aria-disabled", String(!hay()));
    sacar.setAttribute("aria-disabled", String(!hay() || s.suma === 0));
    if (s.cliente !== cliente) {
      cliente = s.cliente;
      numero++;
      ave(0);
      if (s.cliente)
        cuenta.textContent = `La cuenta es $${s.cliente.cuenta}. Paga con $${s.cliente.pago}.`;
    }
    if (s.fase !== fase || s.ultimo !== ultimo) {
      fase = s.fase;
      ultimo = s.ultimo;
      // Solo se avisa el resultado del cliente que se fue
      estado.textContent =
        s.fase === "pausa" && s.ultimo ? mensajes[s.ultimo] : "";
      // Contento si acertó; molesto si se pasó o se fue
      if (s.fase === "pausa" && s.ultimo) ave(s.ultimo === "ok" ? 1 : 2);
    }
  }
  function termina(oculta: boolean) {
    if (terminada) return;
    terminada = true;
    activo = false;
    limpiar();
    pinta();
    alFin({
      puntaje: s.aciertos,
      segundos: oculta ? s.t / 1000 : DURACION_VUELTO / 1000,
      oculta: oculta || undefined,
      espera: reducido || oculta ? 0 : 700,
      reducido,
    });
  }
  function tic() {
    const ahora = performance.now();
    const dt = Math.min(100, ahora - ult);
    ult = ahora;
    const fin = paso(dt);
    pinta();
    if (fin) termina(false);
  }
  const toca = (moneda: Moneda) => () => {
    if (hay() && dar(moneda)) pinta();
  };
  botones.forEach((b, i) => (b.onclick = toca(MONEDAS[i])));
  sacar.onclick = () => {
    if (hay() && vaciar()) pinta();
  };
  const tecla = (e: KeyboardEvent) => {
    if (!hay() || e.repeat) return;
    const i = { "1": 0, "5": 1, "0": 2 }[e.key];
    if (i === undefined) return;
    e.preventDefault();
    toca(MONEDAS[i])();
  };
  // Si la pestaña se oculta, la partida termina
  const oculta = () => {
    if (document.hidden && activo) termina(true);
  };
  function limpiar() {
    clearInterval(reloj);
    removeEventListener("keydown", tecla);
    document.removeEventListener("visibilitychange", oculta);
  }
  addEventListener("keydown", tecla);
  document.addEventListener("visibilitychange", oculta);
  cuenta.textContent = s.cliente
    ? `La cuenta es $${s.cliente.cuenta}. Paga con $${s.cliente.pago}.`
    : "";
  estado.textContent = "";
  ave(0);
  pinta();
  return {
    empezar() {
      velo.hidden = true;
      activo = true;
      ult = performance.now();
      reloj = window.setInterval(tic, 50);
      pinta();
      q<HTMLButtonElement>("[data-moneda]").focus({ preventScroll: true });
    },
    salir() {
      activo = false;
      terminada = true;
      limpiar();
    },
  };
}
