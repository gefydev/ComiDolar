/** Colecciones y cofres: cuánto falta para cada una y qué trae un cofre (DOM). */
import { COLECCIONES, completa, tenidas } from "./colecciones";
import type { Estado } from "./guardado";
import { posibles } from "./misiones";
import type { Accesorio } from "./tipos";

interface Opciones {
  estado: () => Estado;
  accesorios: Accesorio[];
  /** Archivo del ícono de la pieza, si lo tiene */
  icono: (id: string) => string | undefined;
  abrir: () => void;
  /** Abre la lista de misiones, donde se abren los cofres */
  abrirCofres: () => void;
}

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

const cuantas = (n: number, tipo: string) =>
  n
    ? `una de ${n} ${n === 1 ? "pieza" : "piezas"} ${tipo} que te ${n === 1 ? "falta" : "faltan"}`
    : `ya no queda ninguna pieza ${tipo} para sacar`;

export function crearColecciones({
  estado,
  accesorios,
  icono,
  abrir,
  abrirCofres,
}: Opciones) {
  const dialogo = document.getElementById("m-colecciones") as HTMLDialogElement;
  const cuerpo = document.getElementById("m-col-cuerpo")!;
  const nombre = (id: string) =>
    accesorios.find((a) => a.id === id)?.nombre ?? id;

  function pieza(id: string, tiene: boolean) {
    const li = elemento("li", "", tiene ? "tenida" : "");
    const arte = icono(id);
    if (arte) {
      const img = elemento("img");
      img.src = `/mango/accesorios/${arte}`;
      img.alt = "";
      img.width = img.height = 32;
      img.loading = "lazy";
      // Lo que falta se ve apagado, no se esconde
      if (!tiene) img.style.opacity = "0.35";
      li.append(img);
    }
    li.append(
      elemento("span", nombre(id)),
      elemento("small", tiene ? "Tenida" : "Falta"),
    );
    return li;
  }

  function pintar() {
    const e = estado();
    const hijos: Node[] = [];
    for (const c of COLECCIONES) {
      const sec = elemento("section", "", "coleccion");
      const lista = completa(e, c);
      const n = tenidas(e, c);
      const titulo = elemento("h3", c.nombre);
      sec.append(
        titulo,
        elemento("p", c.descripcion, "suave"),
        elemento(
          "p",
          lista
            ? "Completa"
            : `${n} de ${c.piezas.length} piezas${c.nido ? ` · nido nivel ${Math.min(e.nido, c.nido)} de ${c.nido}` : ""}`,
          "avance",
        ),
      );
      const ul = elemento("ul", "", "piezas-coleccion");
      ul.append(...c.piezas.map((id) => pieza(id, e.accesorios.includes(id))));
      sec.append(
        ul,
        elemento(
          "p",
          e.accesorios.includes(c.legendario)
            ? `Premio conseguido: ${nombre(c.legendario)}.`
            : `Premio: ${nombre(c.legendario)} y una insignia. Nunca monedas.`,
        ),
      );
      hijos.push(sec);
    }
    // Cofres: solo se ganan; la lista de lo que puede salir es visible
    const cofres = elemento("section", "", "coleccion");
    const ganados = e.cofres.length;
    const comunes = posibles(e, "regreso", accesorios);
    const deEpoca = posibles(e, "semanal", accesorios);
    cofres.append(
      elemento("h3", "Cofres"),
      elemento(
        "p",
        "Solo se ganan (misión de la semana, volver después de unos días). No se compran con nada.",
        "suave",
      ),
      elemento(
        "p",
        ganados
          ? `Tenés ${ganados} ${ganados === 1 ? "cofre" : "cofres"} sin abrir.`
          : "No tenés cofres sin abrir.",
        "avance",
      ),
    );
    if (ganados) {
      const boton = elemento("button", "Abrir cofres", "boton verde ancho");
      boton.type = "button";
      boton.onclick = () => {
        dialogo.close();
        abrirCofres();
      };
      cofres.append(boton);
    }
    const detalle = elemento("details");
    detalle.append(
      elemento("summary", "Qué puede salir"),
      elemento(
        "p",
        `Cofre de regreso: ${cuantas(comunes.length, "comunes")}. Cofre de la semana: ${cuantas(deEpoca.length, "comunes o de época")}. Nunca repite; si ya no queda ninguna, Mango te deja 10 de barro.`,
      ),
    );
    cofres.append(detalle);
    hijos.push(cofres);
    cuerpo.replaceChildren(...hijos);
  }

  return Object.assign(
    () => {
      if (dialogo.open) return;
      pintar();
      abrir();
    },
    {
      /** Repinta el panel abierto, por ejemplo si cambia el ropero */
      refrescar() {
        if (dialogo.open) pintar();
      },
    },
  );
}
