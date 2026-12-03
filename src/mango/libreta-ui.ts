import { diaDe } from "./economia";
import type { Estado } from "./guardado";
import { animoDe, cebarMate, paginasJugadas } from "./libreta";
import type { Hecho } from "./misiones";
import type { Datos } from "./tipos";

const ARTE = "/mango/libreta/";
const REINTENTO_MS = 4000;

interface Opciones {
  datos: Datos["libreta"];
  /** Baja las páginas de las épocas que no vienen con la página */
  cargarTodo: () => Promise<boolean>;
  estado: () => Estado;
  hora: () => number | null;
  abrir: () => void;
  /** Guarda la lectura sin depender de la hora; dice si la página era nueva */
  anotarPagina: (id: string) => Promise<boolean>;
  registrar: (
    hecho: Hecho | ((estado: Estado, ahora: number) => Hecho | null),
  ) => Promise<boolean>;
}

export function crearLibreta({
  datos,
  cargarTodo,
  estado,
  hora,
  abrir,
  anotarPagina,
  registrar,
}: Opciones) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(`m-lib-${id}`) as T;
  const destino = $<HTMLSelectElement>("destino");
  const dialogo = document.getElementById("m-libreta") as HTMLDialogElement;
  const hoja = $("hoja");
  const anterior = $<HTMLButtonElement>("anterior");
  const siguiente = $<HTMLButtonElement>("siguiente");
  const mate = $<HTMLButtonElement>("mate");
  let indice = 0;
  let sesion = 0;
  let cebando = false;

  function jugadas(e: Estado) {
    return new Set([...paginasJugadas(e)].map((id) => datos.alias[id] ?? id));
  }

  function pintarPagina(leer = false, mover = 0) {
    const e = estado();
    const hechas = jugadas(e);
    const todas = datos.paginas.filter((p) => p.destino === destino.value);
    const llenas = todas.filter((p) => hechas.has(p.id));
    const total = Math.max(1, todas.length);
    indice = Math.min(indice, total - 1);
    const pagina = llenas[indice];
    const completa = todas.length > 0 && llenas.length === todas.length;
    $("sellos").textContent = String(e.sellos);
    $("completa").hidden = !completa;
    $("fecha").textContent = pagina?.fecha ?? "Página en blanco";
    $("titulo").textContent = pagina?.titulo ?? destino.selectedOptions[0].text;
    $("nota").textContent = pagina
      ? `“${pagina.nota}”`
      : destino.value === "Otras"
        ? "Se llena cuando juegues otra historia."
        : "Se llena cuando juegues una historia de esta época.";
    $<HTMLImageElement>("dibujo").src =
      ARTE + (pagina?.dibujo ?? "dibujos/en-blanco.png");
    $("sello").hidden = !pagina;
    const fuentes = $("fuentes");
    fuentes.replaceChildren(
      ...(pagina?.fuentes ?? []).map(({ titulo, url }) => {
        const item = document.createElement("li");
        if (url && /^https?:\/\//i.test(url)) {
          const enlace = document.createElement("a");
          enlace.href = url;
          enlace.target = "_blank";
          enlace.rel = "noopener noreferrer";
          enlace.textContent = titulo;
          item.append(enlace);
        } else item.textContent = titulo;
        return item;
      }),
    );
    $("fuentes-bloque").hidden = !fuentes.childElementCount;
    $("pos").textContent = `Página ${indice + 1} de ${total}`;
    $("lectura").textContent =
      `${$("pos").textContent}. ${pagina?.titulo ?? "Página en blanco"}.`;
    anterior.setAttribute("aria-disabled", String(indice === 0));
    siguiente.setAttribute("aria-disabled", String(indice >= total - 1));
    hoja.classList.remove("pagina-anterior", "pagina-siguiente");
    if (mover) {
      void hoja.offsetWidth;
      hoja.classList.add(mover > 0 ? "pagina-siguiente" : "pagina-anterior");
    }
    if (leer && pagina)
      void anotarPagina(pagina.id)
        .then(() =>
          // Con la hora confirmada, la lectura pendiente cuenta como nueva
          registrar((e) => {
            const nueva = e.paginasSinCobrar.includes(pagina.id);
            e.paginasSinCobrar = e.paginasSinCobrar.filter(
              (id) => id !== pagina.id,
            );
            return { tipo: "pagina", nueva };
          }),
        )
        .then(() => {
          $("sellos").textContent = String(estado().sellos);
          if (!$("panel-animo").hidden) pintarAnimo();
        });
  }

  function pintarAnimo() {
    const e = estado();
    const hechas = jugadas(e);
    const completo = datos.destinos.some((d) => {
      const p = datos.paginas.filter((p) => p.destino === d);
      return p.length > 0 && p.every(({ id }) => hechas.has(id));
    });
    const animo = animoDe(e, e.paginasLeidas.length, completo);
    const { imagen, frases } = datos.animos[animo];
    const ahora = hora();
    const dia = ahora === null ? null : diaDe(ahora);
    const retrato = $<HTMLImageElement>("retrato");
    retrato.src = ARTE + imagen;
    retrato.hidden = !$("gesto").hidden;
    $("animo-nombre").textContent = `Mango está ${animo}`;
    const n = (e.jugados + e.paginasLeidas.length) % frases.length;
    $("frase").textContent = `“${frases[n]}”`;
    mate.hidden = e.sinMate || (dia !== null && e.mateDia >= dia);
    mate.disabled = cebando || dia === null;
    $("mate-nota").textContent = e.sinMate
      ? "El gesto del mate está apagado en Ajustes."
      : dia === null
        ? "El mate se habilita cuando se confirme la hora."
        : e.mateDia >= dia && $("gesto").hidden
          ? "Hoy ya compartieron un mate."
          : "";
  }

  function mostrar(animo: boolean) {
    $("pestana-libro").setAttribute("aria-pressed", String(!animo));
    $("pestana-animo").setAttribute("aria-pressed", String(animo));
    $("panel-libro").hidden = animo;
    $("panel-animo").hidden = !animo;
    if (animo) pintarAnimo();
    else pintarPagina(true);
  }

  function pasar(paso: number, boton: HTMLButtonElement) {
    if (boton.getAttribute("aria-disabled") === "true") return;
    indice += paso;
    pintarPagina(true, paso);
  }

  $("pestana-libro").onclick = () => mostrar(false);
  $("pestana-animo").onclick = () => mostrar(true);
  destino.onchange = () => {
    indice = 0;
    pintarPagina(true);
  };
  anterior.onclick = () => pasar(-1, anterior);
  siguiente.onclick = () => pasar(1, siguiente);
  mate.onclick = async () => {
    if (cebando) return;
    cebando = true;
    mate.disabled = true;
    const mia = sesion;
    try {
      const hecho = await registrar((e, ahora) =>
        cebarMate(e, ahora) ? { tipo: "mate" } : null,
      );
      if (hecho && mia === sesion && dialogo.open) {
        $("gesto").hidden = false;
        $("gesto-texto").textContent = datos.gesto.texto;
        if (!$("panel-animo").hidden) $("gesto").focus();
      }
    } finally {
      cebando = false;
      if (dialogo.open && !$("panel-animo").hidden) pintarAnimo();
    }
  };

  const abrirLibreta = () => {
    if (dialogo.open) return;
    sesion += 1;
    $("gesto").hidden = true;
    $("gesto-texto").textContent = "";
    mostrar(false);
    abrir();
    // Las páginas de las épocas lejanas llegan después: se repinta al bajarlas.
    // Sin conexión se reintenta mientras la libreta siga abierta
    const mia = sesion;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const traer = () => {
      clearTimeout(espera);
      void cargarTodo().then((ok) => {
        if (!dialogo.open || mia !== sesion) return;
        if (!ok) {
          espera = setTimeout(traer, REINTENTO_MS);
          return;
        }
        if ($("panel-animo").hidden) pintarPagina();
        else pintarAnimo();
      });
    };
    traer();
    window.addEventListener("online", traer, { once: true });
    void registrar({ tipo: "libreta" }).then(() => {
      $("sellos").textContent = String(estado().sellos);
    });
  };
  return Object.assign(abrirLibreta, {
    /** Repinta el panel abierto, por ejemplo al confirmarse la hora */
    refrescar() {
      if (dialogo.open && !$("panel-animo").hidden) pintarAnimo();
    },
  });
}
