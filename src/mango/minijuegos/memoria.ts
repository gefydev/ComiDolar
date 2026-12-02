/** Memoria de billetes: 6 parejas, hasta 60 s. Dibujos propios, no reproducciones. */
import { rng, type Opciones, type Partida } from "./comun";

const T = 60_000;
export const CARTAS: [string, string][] = [
  ["b100", "billete de 100"],
  ["b500", "billete de 500"],
  ["b1000", "billete de 1000"],
  ["m1", "moneda de 1"],
  ["m5", "moneda de 5"],
  ["m10", "moneda de 10"],
];

export function memoria(
  el: HTMLElement,
  { reducido, semilla, alFin }: Opciones,
): Partida {
  const R = rng(semilla);
  const baraja = CARTAS.flatMap((c) => [c, c]);
  for (let i = baraja.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [baraja[i], baraja[j]] = [baraja[j], baraja[i]];
  }
  const tab = el.querySelector<HTMLElement>(".mj-tablero")!;
  tab.replaceChildren();
  const st = {
    a: null as number | null,
    jugadas: 0,
    pares: 0,
    bloq: false,
    t0: 0,
    fin: false,
    tim: 0,
  };
  const seg = el.querySelector(".mj-seg")!;
  const jug = el.querySelector(".mj-jug")!;
  const par = el.querySelector(".mj-par")!;
  const barra = el.querySelector<HTMLElement>(".mj-barra i")!;
  const pendientes = new Set<number>();
  const btns = baraja.map((c, i) => {
    const b = document.createElement("button");
    b.className = "mj-carta";
    b.type = "button";
    b.style.setProperty("--img", `url(/mango/minijuegos/carta-${c[0]}.png)`);
    b.innerHTML = '<span class="cara"></span>';
    b.setAttribute("aria-label", `Carta ${i + 1}, boca abajo`);
    b.onclick = () => voltear(i);
    tab.append(b);
    return b;
  });
  const mostrar = (i: number, arriba: boolean) => {
    const b = btns[i];
    b.classList.toggle("mj-volteada", arriba);
    b.classList.remove("gira");
    void b.offsetWidth;
    if (!reducido) b.classList.add("gira");
    b.setAttribute(
      "aria-label",
      `Carta ${i + 1}${arriba ? ": " + baraja[i][1] : ", boca abajo"}`,
    );
  };
  function terminar(oculta = false) {
    if (st.fin) return;
    st.fin = true;
    clearInterval(st.tim);
    document.removeEventListener("visibilitychange", ocultaFn);
    for (const p of pendientes) clearTimeout(p);
    const completo = st.pares === 6;
    const segundos = st.t0 ? (performance.now() - st.t0) / 1000 : 0;
    // El cobro es ahora; la pantalla de resultado espera un momento
    alFin({
      puntaje: st.jugadas,
      completo,
      // Sin errores: 6 jugadas, todas aciertos
      perfecta: completo && st.jugadas === 6,
      segundos,
      oculta,
      espera: reducido || oculta ? 0 : 600,
    });
  }
  function voltear(i: number) {
    if (st.fin || st.bloq || btns[i].classList.contains("mj-volteada")) return;
    if (!st.t0) {
      st.t0 = performance.now();
      st.tim = window.setInterval(tic, 250);
    }
    mostrar(i, true);
    if (st.a === null) {
      st.a = i;
      return;
    }
    const a = st.a;
    st.a = null;
    st.jugadas++;
    jug.textContent = String(st.jugadas);
    if (baraja[a][0] === baraja[i][0]) {
      st.pares++;
      par.textContent = `${st.pares} de 6`;
      for (const k of [a, i]) {
        btns[k].classList.add("hecha");
        btns[k].setAttribute(
          "aria-label",
          `Carta ${k + 1}: ${baraja[k][1]}, pareja encontrada`,
        );
      }
      if (st.pares === 6) terminar();
    } else {
      st.bloq = true;
      const id = window.setTimeout(
        () => {
          pendientes.delete(id);
          mostrar(a, false);
          mostrar(i, false);
          st.bloq = false;
        },
        reducido ? 900 : 700,
      );
      pendientes.add(id);
    }
  }
  function tic() {
    const t = performance.now() - st.t0;
    barra.style.transform = `scaleX(${Math.max(0, 1 - t / T)})`;
    seg.textContent = String(Math.max(0, Math.ceil((T - t) / 1000)));
    if (t >= T) terminar();
  }
  // Si la pestaña se oculta, la partida termina
  const ocultaFn = () => {
    // También antes de dar vuelta la primera carta: la paga ya se descontó
    if (document.hidden && !st.fin) terminar(true);
  };
  document.addEventListener("visibilitychange", ocultaFn);
  barra.style.transform = "scaleX(1)";
  seg.textContent = "60";
  jug.textContent = "0";
  par.textContent = "0 de 6";
  return {
    salir() {
      st.fin = true;
      clearInterval(st.tim);
      for (const p of pendientes) clearTimeout(p);
      document.removeEventListener("visibilitychange", ocultaFn);
    },
  };
}
