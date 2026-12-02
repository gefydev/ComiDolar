/** Pantalla común de los minijuegos, partida y resultado (DOM). */
import type { crearAlmacen } from "./guardado";
import {
  BARRO_POR_PARTIDA,
  BONO_DEL_DIA,
  JUEGOS,
  MEDALLAS,
  NOMBRES,
  PARTIDAS_POR_DIA,
  empezar,
  hayMinijuegos,
  juegoDelDia,
  quedan,
  terminar,
  type Final,
  type Juego,
  type Resultado,
} from "./minijuegos";
import { escala } from "./minijuegos/comun";
import { lluvia } from "./minijuegos/lluvia";
import { memoria } from "./minijuegos/memoria";
import { nido } from "./minijuegos/nido";
import { vuelo } from "./minijuegos/vuelo";
import { vuelto } from "./minijuegos/vuelto";
import type { Partida } from "./minijuegos/comun";
import { crearSubeBaja } from "./subebaja-ui";
import type { Datos } from "./tipos";

const BASE = "/mango/minijuegos/";

export function crearMinijuegos(o: {
  almacen: ReturnType<typeof crearAlmacen>;
  datos: Datos;
  abrir: () => void;
  /** Hora del servidor; null si todavía no se confirmó */
  hora: () => number | null;
  calmo: () => boolean;
  monto: (valor: number | string) => Node;
  /** Lee, cambia y guarda con el bloqueo entre pestañas */
  exclusivo: <T>(accion: () => T) => Promise<T>;
  medir: (evento: string, datos?: object) => void;
  /** Terminó una partida: misiones y logros */
  alTerminar: (juego: Juego, r: Resultado, practica: boolean) => void;
  /** ¿Sube o baja?: hizo un pronóstico, o se resolvió alguno */
  alPronosticar: () => void;
  alResolver: () => void;
}) {
  const { almacen, datos } = o;
  const dialogo = document.getElementById("m-minijuegos") as HTMLDialogElement;
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) =>
    dialogo.querySelector<T>(sel)!;
  const secciones = [...dialogo.querySelectorAll<HTMLElement>("[data-mj]")];
  let partida: Partida | null = null;
  let actual: Juego | null = null;
  let jugando = false;
  /** Cada partida y cada vuelta a la lista tienen el suyo: lo que llega tarde se descarta */
  let sesion = 0;

  const ver = (nombre: string, foco?: string) => {
    for (const s of secciones) s.hidden = s.dataset.mj !== nombre;
    if (!dialogo.open) o.abrir();
    dialogo.scrollTop = 0;
    const objetivo = foco ? $(foco) : $(`[data-mj=${nombre}] h2`);
    objetivo.focus();
    objetivo.scrollIntoView({ block: "nearest" });
  };

  const subeBaja = crearSubeBaja({
    dialogo,
    almacen,
    hora: o.hora,
    calmo: o.calmo,
    monto: o.monto,
    exclusivo: o.exclusivo,
    medir: o.medir,
    ver,
    sesion: () => sesion,
    nueva: () => {
      partida?.salir();
      partida = null;
      jugando = false;
      return ++sesion;
    },
    alPronosticar: o.alPronosticar,
    alResolver: o.alResolver,
    casaInicial: () => almacen.leer().casa,
  });

  const cortar = () => {
    subeBaja.detener();
    sesion++;
    partida?.salir();
    partida = null;
    jugando = false;
  };
  dialogo.addEventListener("close", cortar);

  function elegir() {
    cortar();
    const estado = almacen.leer();
    const hora = o.hora();
    // Sin la hora del servidor se usa la del equipo, solo para este aviso
    const hay = hayMinijuegos(estado, hora ?? Date.now());
    const quedaN = hora === null ? 0 : quedan(estado, hora);
    $("#m-mj-cupo").textContent = `Te quedan ${quedaN} de ${PARTIDAS_POR_DIA}`;
    $("#m-mj-pips").replaceChildren(
      ...Array.from({ length: PARTIDAS_POR_DIA }, (_, i) => {
        const p = document.createElement("i");
        p.className = i < quedaN ? "on" : "";
        return p;
      }),
    );
    $("#m-mj-nota").textContent =
      hora === null
        ? "Para jugar por premios necesito la hora del servidor. Podés practicar."
        : quedaN > 0
          ? "Se descuenta al empezar."
          : "Ya jugaste las 3 de hoy. Podés practicar, pero sin premio.";
    const esperan = subeBaja.pendientes();
    const nota = $("#m-sb-pendientes");
    nota.hidden = esperan === 0;
    nota.textContent =
      esperan === 1
        ? "Tenés 1 pronóstico esperando su resultado."
        : `Tenés ${esperan} pronósticos esperando su resultado.`;
    $<HTMLElement>(".mj-sb-tarjeta").hidden = !hay;
    $("#m-mj-sensible").hidden = hay;
    $("#m-mj-lista").hidden = !hay;
    const delDia = hora === null ? null : juegoDelDia(hora);
    for (const j of JUEGOS) {
      $(`#m-mj-dia-${j}`).hidden =
        j !== delDia || estado.hoy?.bonoJuego === true;
    }
    ver("elegir");
  }

  async function jugar(juego: Juego) {
    if (jugando) return;
    jugando = true;
    const hora = o.hora();
    let paga = false;
    if (hora !== null) {
      const r = await o.exclusivo(() =>
        almacen.cambiar((e) => empezar(e, hora)),
      );
      // Hoy ya no hay minijuegos (un evento sensible, en otra pestaña)
      if (!r) {
        jugando = false;
        return elegir();
      }
      paga = r.paga;
    }
    actual = juego;
    const mia = ++sesion;
    const semilla = (Date.now() + Math.floor(Math.random() * 1e6)) % 1e6;
    const final = (f: Final) => void terminarPartida(juego, f, paga, hora, mia);
    const reducido = o.calmo();
    const opciones = { reducido, semilla, alFin: final };
    if (juego === "memoria") {
      ver("memoria");
      partida = memoria($("[data-mj=memoria]"), opciones);
      return;
    }
    const seccion = $(`[data-mj=${juego}]`);
    const boton = juego === "lluvia" ? "#m-mj-empezar" : `#m-${juego}-empezar`;
    // Si toca «Empezar» antes de que carguen las imágenes, arranca al estar lista
    let quiere = false;
    $(boton).onclick = () => (partida ? partida.empezar?.() : (quiere = true));
    if (juego === "vuelto") {
      // Es de botones y no necesita el lienzo
      ver("vuelto", boton);
      $(`[data-mj=vuelto] .mj-velo`).hidden = false;
      partida = vuelto(seccion, opciones);
    } else {
      ajustar(juego);
      $(`[data-mj=${juego}] .mj-fin`).hidden = true;
      $(`[data-mj=${juego}] .mj-velo`).hidden = false;
      ver(juego, boton);
      const { ropa } = almacen.leer();
      const nueva = await (juego === "lluvia"
        ? lluvia(seccion, opciones, { ropa, accesorios: datos.accesorios })
        : juego === "nido"
          ? nido(seccion, opciones)
          : vuelo(seccion, opciones));
      // Salió o cerró mientras cargaba: no se vuelve a abrir
      if (mia !== sesion) return nueva.salir();
      partida = nueva;
      ver(juego, boton);
      if (quiere) partida.empezar?.();
    }
  }

  /** El lienzo se agranda de a enteros según la pantalla */
  function ajustar(juego: Juego) {
    const s = escala(innerWidth - 56, innerHeight - 260);
    const campo = $<HTMLElement>(`[data-mj=${juego}] .mj-campo`);
    campo.style.width = `${160 * s}px`;
    campo.style.height = `${200 * s}px`;
  }

  async function terminarPartida(
    juego: Juego,
    f: Final,
    paga: boolean,
    hora: number | null,
    mia: number,
  ) {
    // El cobro no depende de la pantalla: si ya salió, igual se cobra lo jugado
    const abierta = mia === sesion;
    if (abierta) {
      partida = null;
      jugando = false;
    }
    const r = await o.exclusivo(() =>
      almacen.cambiar((e) =>
        terminar(
          e,
          juego,
          f,
          paga && hora !== null,
          hora ?? Date.now(),
          datos.accesorios,
        ),
      ),
    );
    o.medir("minijuego", {
      juego,
      paga,
      medalla: r.medalla,
      duracion: Math.round(f.segundos),
      monedas: r.monedas + r.bono,
      anulada: r.anulada,
    });
    o.alTerminar(juego, r, !paga);
    // La pantalla de resultado espera un momento y solo si sigue en esta partida
    setTimeout(
      () => mia === sesion && dialogo.open && resultado(juego, f, r),
      f.espera ?? 0,
    );
  }

  function resultado(juego: Juego, f: Final, r: Resultado) {
    const img = $<HTMLImageElement>("#m-mj-medalla");
    img.src = `${BASE}medalla-${r.medalla}.png`;
    $("#m-mj-r-titulo").textContent = r.anulada
      ? "Partida cortada"
      : r.medalla === "nada"
        ? "Sin medalla esta vez"
        : r.medalla === "oro"
          ? "¡Oro!"
          : r.medalla === "plata"
            ? "Plata"
            : "Bronce";
    $("#m-mj-r-sub").textContent =
      juego === "lluvia"
        ? `${f.puntaje} monedas atrapadas.`
        : juego === "nido"
          ? `${f.puntaje} ${f.puntaje === 1 ? "capa" : "capas"} de barro en el nido.`
          : juego === "vuelto"
            ? `${f.puntaje} ${f.puntaje === 1 ? "vuelto justo" : "vueltos justos"}.`
            : juego === "vuelo"
              ? `${f.puntaje} ${f.puntaje === 1 ? "rama pasada" : "ramas pasadas"}.`
              : f.completo
                ? `Las 6 parejas en ${f.puntaje} jugadas.`
                : "No alcanzó el tiempo para las 6 parejas.";
    const premios = $("#m-mj-premios");
    premios.replaceChildren();
    if (!r.paga) {
      const p = document.createElement("p");
      p.className = "suave";
      p.textContent = r.anulada ? "Sin premio." : "Práctica: sin premio.";
      premios.append(p);
    } else {
      const linea = (...hijos: (string | Node)[]) => {
        const p = document.createElement("p");
        p.append(...hijos);
        premios.append(p);
      };
      if (r.monedas + r.bono > 0)
        linea("Ganaste ", o.monto(`+${r.monedas + r.bono}`), ".");
      else if (r.medalla !== "nada")
        linea("Hoy ya juntaste el máximo de monedas de los minijuegos.");
      if (r.bono) linea(`Incluye +${BONO_DEL_DIA} por el juego del día.`);
      if (r.barro) linea(`+${BARRO_POR_PARTIDA} de barro.`);
      if (r.pieza) {
        const nombre = datos.accesorios.find((a) => a.id === r.pieza)?.nombre;
        linea(`¡Cinco oros en días distintos! Nueva pieza: ${nombre}.`);
      }
    }
    const n = quedan(almacen.leer(), o.hora() ?? Date.now());
    $("#m-mj-r-cupo").textContent =
      o.hora() === null
        ? ""
        : n > 0
          ? n === 1
            ? "Te queda 1 partida paga hoy."
            : `Te quedan ${n} partidas pagas hoy.`
          : "Ya no te quedan partidas pagas hoy.";
    ver("resultado", "#m-mj-otra");
  }

  for (const b of dialogo.querySelectorAll<HTMLButtonElement>("[data-juego]"))
    b.onclick = () => void jugar(b.dataset.juego as Juego);
  for (const b of dialogo.querySelectorAll<HTMLButtonElement>("[data-salir]"))
    b.onclick = () => elegir();
  $("#m-sb-abrir").onclick = () => void subeBaja.abrir();
  $("#m-mj-otra").onclick = () => actual && void jugar(actual);
  $("#m-mj-volver").onclick = () => elegir();
  addEventListener(
    "resize",
    () =>
      dialogo.open &&
      actual &&
      actual !== "memoria" &&
      actual !== "vuelto" &&
      ajustar(actual),
  );

  return {
    abrir: elegir,
    NOMBRES,
    MEDALLAS,
  };
}
