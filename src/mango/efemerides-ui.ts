/** Efemérides: el aviso del día, la pieza de temporada y el calendario (DOM). */
import {
  DURACION,
  FIESTAS,
  fiestasActivas,
  proximas,
  type Fiesta,
  type Sensible,
} from "./efemerides";
import type { Estado } from "./guardado";
import type { Accesorio } from "./tipos";

interface Opciones {
  estado: () => Estado;
  accesorios: Accesorio[];
  /** Hora confirmada por el servidor; null si todavía no hay */
  ahora: () => number | null;
  abrir: () => void;
}

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const elemento = <K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,
  texto = "",
  clase = "",
) => {
  const el = document.createElement(etiqueta);
  if (texto) el.textContent = texto;
  if (clase) el.className = clase;
  return el;
};

export function crearEfemerides({
  estado,
  accesorios,
  ahora,
  abrir,
}: Opciones) {
  const dialogo = document.getElementById("m-efemeride") as HTMLDialogElement;
  const titulo = document.getElementById("m-efe-titulo")!;
  const cuerpo = document.getElementById("m-efe-cuerpo")!;
  const cerrar = document.getElementById("m-efe-listo") as HTMLButtonElement;
  const nombre = (id: string) =>
    accesorios.find((a) => a.id === id)?.nombre ?? id;

  function ver(nuevoTitulo: string, hijos: Node[], boton: string) {
    titulo.textContent = nuevoTitulo;
    cuerpo.replaceChildren(...hijos);
    cerrar.textContent = boton;
    if (!dialogo.open) abrir();
    dialogo.scrollTop = 0;
    titulo.focus();
  }

  const cuando = (falta: number) =>
    falta === 0 ? "hoy" : falta === 1 ? "mañana" : `en ${falta} días`;

  function fiesta(f: Fiesta, dia: number, nueva: string | null) {
    const resto = DURACION - dia - 1;
    const hijos: Node[] = [
      elemento("p", f.texto),
      elemento(
        "p",
        nueva
          ? `Ganaste una pieza de temporada: ${nombre(nueva)}.`
          : estado().accesorios.includes(f.pieza)
            ? `La pieza de temporada, ${nombre(f.pieza)}, ya es tuya.`
            : "",
        "avance",
      ),
      elemento(
        "p",
        resto > 0
          ? `Dura ${resto === 1 ? "un día más" : `${resto} días más`}. Vuelve cada año.`
          : "Hoy es el último día. Vuelve cada año.",
        "suave",
      ),
    ];
    ver(f.nombre, hijos, "Seguir");
  }

  /** Fecha sensible: un texto sobrio, sin premios ni nada más */
  function sensible(s: Sensible) {
    ver(s.nombre, [elemento("p", s.texto)], "Seguir");
  }

  function calendario() {
    const real = ahora();
    if (real === null) {
      return ver(
        "Efemérides",
        [
          elemento(
            "p",
            "Para saber qué fecha es hace falta conexión. Probá de nuevo en un rato.",
          ),
        ],
        "Listo",
      );
    }
    const hijos: Node[] = [];
    for (const activa of fiestasActivas(real)) {
      const resto = DURACION - activa.dia - 1;
      hijos.push(
        elemento("h3", `Ahora: ${activa.fiesta.nombre}`),
        elemento("p", activa.fiesta.texto),
        elemento(
          "p",
          `${estado().accesorios.includes(activa.fiesta.pieza) ? "Pieza de temporada ya tuya" : "Pieza de temporada"}: ${nombre(activa.fiesta.pieza)}. ${resto > 0 ? `Quedan ${resto} días.` : "Es el último día."}`,
          "avance",
        ),
      );
    }
    const lista = elemento("ul", "", "piezas-coleccion");
    for (const { fiesta: f, falta, fecha } of proximas(real, 4)) {
      const li = elemento("li");
      li.append(
        elemento(
          "span",
          `${fecha.dia} de ${MESES[fecha.mes - 1]} · ${f.nombre}`,
        ),
        elemento("small", cuando(falta)),
      );
      lista.append(li);
    }
    hijos.push(
      elemento("h3", "Las próximas"),
      lista,
      // Las fiestas que se mueven cada año explican cuándo caen
      ...FIESTAS.filter((f) => f.nota).map((f) =>
        elemento("p", f.nota!, "suave"),
      ),
      elemento(
        "p",
        `Cada fiesta dura ${DURACION} días, vuelve todos los años y deja una pieza de temporada. Perderse una no quita nada: vuelve el año que viene.`,
        "suave",
      ),
    );
    ver("Efemérides", hijos, "Listo");
  }

  return { fiesta, sensible, calendario, abierto: () => dialogo.open };
}
