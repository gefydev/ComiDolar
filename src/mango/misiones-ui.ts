/** Misiones, cofres y saludo al volver (DOM). */
import type { crearAlmacen } from "./guardado";
import {
  BARRO_SIN_PIEZAS,
  DIARIAS,
  avanceSemanal,
  diariaDe,
  posibles,
  semanalDe,
  type Apertura,
  type Cofre,
  type Regreso,
} from "./misiones";
import type { Datos } from "./tipos";

export function crearMisiones(o: {
  almacen: ReturnType<typeof crearAlmacen>;
  datos: Datos;
  abrir: () => void;
  ahora: () => number;
  /** Abre ese cofre, con el bloqueo entre pestañas; null si ya no está */
  abrirCofre: (tipo: Cofre, visto: number) => Promise<Apertura | null>;
  /** Hay hora del servidor: sin ella no se cambia ninguna misión */
  confirmada: () => boolean;
  /** Cambia una diaria bajo el bloqueo entre pestañas */
  cambiarDiaria: (indice: number) => Promise<boolean>;
  /** Cambió algo que se ve afuera (insignia del botón) */
  alCambiar: () => void;
  medir: (evento: string, datos?: object) => void;
  /** Cambió la opción de avisos */
  alAvisos: () => void;
}) {
  const { almacen, datos } = o;
  const dialogo = document.getElementById("m-misiones") as HTMLDialogElement;
  const cuerpo = document.getElementById("m-misiones-cuerpo")!;
  const titulo = document.getElementById("m-misiones-titulo")!;

  const crear = <K extends keyof HTMLElementTagNameMap>(
    etiqueta: K,
    texto = "",
    clase = "",
  ) => {
    const el = document.createElement(etiqueta);
    el.textContent = texto;
    if (clase) el.className = clase;
    return el;
  };
  const boton = (texto: string, clase: string, accion: () => void) => {
    const el = crear("button", texto, clase);
    el.type = "button";
    el.onclick = accion;
    return el;
  };
  const cerrar = () => dialogo.close();
  const nombreDe = (id: string) =>
    datos.accesorios.find((a) => a.id === id)?.nombre ?? id;

  function ver(nombre: string, hijos: Node[], foco: HTMLElement | "titulo") {
    titulo.textContent = nombre;
    cuerpo.replaceChildren(...hijos);
    if (!dialogo.open) o.abrir();
    dialogo.scrollTop = 0;
    (foco === "titulo" ? titulo : foco).focus();
  }

  /** Pendientes de hoy y de la semana, para el botón */
  function pendientes() {
    const e = almacen.leer();
    const m = e.misiones;
    return (
      m.diarias.filter((d) => !d.hecha).length +
      (m.semanal?.hecha === false ? 1 : 0)
    );
  }

  function lista() {
    const e = almacen.leer();
    const m = e.misiones;
    const resumen = crear("p");
    resumen.append(
      `Sellos: ${e.sellos} · Barro: ${e.barro}`,
      ...(e.cofres.length ? [` · Cofres: ${e.cofres.length}`] : []),
    );
    const hoy = crear("ul", "", "misiones");
    m.diarias.forEach((d, i) => {
      const texto = diariaDe(d.id)?.texto ?? "";
      const li = crear("li", "", d.hecha ? "ganado" : "");
      const t = crear("div");
      t.append(
        crear("strong", texto),
        crear("small", d.hecha ? "Hecha" : "Pendiente · 1 barro y 1 sello"),
      );
      li.append(t);
      if (!d.hecha && !m.cambio && o.confirmada()) {
        const c = boton("Cambiar", "chip", async () => {
          if (await o.cambiarDiaria(i))
            o.medir("mision", { tipo: "diaria", id: d.id, cambiada: true });
          o.alCambiar();
          lista();
          // Después de redibujar, el foco vuelve a la lista
          (cuerpo.querySelector("[data-foco]") as HTMLElement | null)?.focus();
        });
        c.setAttribute("aria-label", `Cambiar la misión: ${texto}`);
        c.dataset.foco = "cambiar";
        li.append(c);
      }
      hoy.append(li);
    });
    const semana = crear("ul", "", "misiones");
    if (m.semanal) {
      const s = m.semanal;
      const li = crear("li", "", s.hecha ? "ganado" : "");
      const t = crear("div");
      const avance = avanceSemanal(s);
      t.append(
        crear("strong", semanalDe(s.id)?.texto ?? ""),
        crear(
          "small",
          s.hecha
            ? "Hecha"
            : `${avance ? `${avance[0]} de ${avance[1]} · ` : ""}Premio: 1 cofre`,
        ),
      );
      li.append(t);
      semana.append(li);
    }
    const hijos: Node[] = [
      resumen,
      crear("h3", "Hoy"),
      hoy,
      crear("h3", "Esta semana"),
      semana,
    ];
    let foco: HTMLElement | "titulo" = "titulo";
    if (e.cofres.length) {
      const abrir = boton(
        e.cofres.length === 1 ? "Abrir el cofre" : "Abrir un cofre",
        "boton verde ancho",
        () => cofre(),
      );
      hijos.push(abrir);
      foco = "titulo";
    }
    const avisos = crear("label", "", "campo");
    const marca = crear("input");
    marca.type = "checkbox";
    marca.checked = !e.sinAvisos;
    marca.onchange = () => {
      almacen.cambiar((x) => (x.sinAvisos = !marca.checked));
      o.alAvisos();
    };
    avisos.append(marca, " Mostrar avisos de misiones y saludos");
    hijos.push(
      crear(
        "p",
        "Faltar nunca quita nada: lo que no hiciste simplemente vence.",
        "suave",
      ),
      avisos,
      boton("Listo", "boton verde ancho", cerrar),
    );
    ver("Misiones", hijos, foco);
  }

  /** Muestra lo que puede salir antes de abrir (la lista es visible) */
  function cofre(pedido?: Cofre) {
    const e = almacen.leer();
    const tipo = pedido && e.cofres.includes(pedido) ? pedido : e.cofres[0];
    if (!tipo) return lista();
    const posibles_ = posibles(e, tipo, datos.accesorios);
    const detalle = crear("details");
    detalle.append(
      crear("summary", `Puede salir una de ${posibles_.length} piezas`),
      crear("p", posibles_.map((a) => a.nombre).join(", ") || "Ninguna"),
    );
    // Este botón abre justo el cofre que se muestra; una sola vez
    const visto = e.cofresAbiertos;
    const abrir = boton("Abrir", "boton verde entero", () => {
      abrir.disabled = true;
      void abrirYMostrar(tipo, visto);
    });
    const no = boton("Ahora no", "boton entero", () => lista());
    const menu = crear("div", "", "menu");
    menu.append(abrir, no);
    ver(
      tipo === "regreso" ? "Cofre de regreso" : "Cofre de la semana",
      [
        crear(
          "p",
          posibles_.length
            ? "Trae una pieza que no tengas, sin repetidos."
            : `Ya tenés todo lo que estaba guardado. Mango te deja ${BARRO_SIN_PIEZAS} de barro.`,
        ),
        detalle,
        menu,
      ],
      abrir,
    );
  }

  async function abrirYMostrar(tipo: Cofre, visto: number) {
    const r = await o.abrirCofre(tipo, visto);
    // Otra pestaña ya lo abrió: se muestra lo que queda, no se abre otro
    if (!r) return lista();
    o.medir("cofre", { origen: tipo, pieza: r.pieza });
    o.alCambiar();
    const seguir = boton("Seguir", "boton verde ancho", () =>
      almacen.leer().cofres.length ? lista() : cerrar(),
    );
    const texto = r.pieza
      ? `Abrí el cofre: ${nombreDe(r.pieza)}.`
      : `Ya tenés todo lo que estaba guardado. Mango te deja ${r.barro} de barro.`;
    ver(
      r.pieza ? "¡Una pieza nueva!" : "Cofre abierto",
      [crear("p", texto), seguir],
      seguir,
    );
  }

  /** Saludo al volver después de unos días */
  function regreso(r: Regreso) {
    // Primero la lista de lo que puede salir, como en cualquier cofre
    const abrir = boton("Ver el cofre", "boton verde ancho", () =>
      cofre("regreso"),
    );
    const mas = boton("Después", "boton ancho", cerrar);
    const hijos: Node[] = [
      crear("p", "Mango te guardó algo mientras no estabas."),
    ];
    if (r.primera)
      hijos.push(
        crear(
          "p",
          "Mango te guardó una valija. Es para que te acuerdes de volver.",
        ),
      );
    const menu = crear("div", "", "menu");
    menu.append(abrir, mas);
    hijos.push(menu);
    ver("¡Volviste!", hijos, abrir);
  }

  dialogo.addEventListener("close", () => cuerpo.replaceChildren());

  return {
    abrir: lista,
    regreso,
    pendientes,
    /** Número para el botón: pendientes y cofres por abrir */
    aviso() {
      const e = almacen.leer();
      return e.sinAvisos ? 0 : pendientes() + e.cofres.length;
    },
    /** Texto para el lector de pantalla */
    etiqueta() {
      const e = almacen.leer();
      const n = pendientes();
      return e.sinAvisos || (!n && !e.cofres.length)
        ? "Misiones"
        : `Misiones${n ? ` (${n})` : ""}${e.cofres.length ? " · Cofre" : ""}`;
    },
    DIARIAS,
  };
}
