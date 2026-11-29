/**
 * Solo para el build (lo importa la página, nunca el navegador): junta el
 * contenido, lo valida y deja afuera lo no publicable.
 */
import manifiesto from "./contenido/manifest.json";
import accesorios from "./contenido/accesorios.json";
import tutorial from "./contenido/tutorial.json";
import logros from "./contenido/logros.json";
import marcas from "./contenido/marcas.json";
import pampa from "./contenido/escenas/pampa-1650.json";
import estancia from "./contenido/escenas/estancia-1740.json";
import mvp from "./contenido/eventos/mvp.json";
import e1810 from "./contenido/eventos/1810.json";
import e1976 from "./contenido/eventos/1976.json";
import chanta from "./contenido/frases/chanta.json";
import tanguero from "./contenido/frases/tanguero.json";
import gaucho from "./contenido/frases/gaucho.json";
import sabelotodo from "./contenido/frases/sabelotodo.json";
import quejoso from "./contenido/frases/quejoso.json";
import optimista from "./contenido/frases/optimista.json";
import turro from "./contenido/frases/turro.json";
import cheto from "./contenido/frases/cheto.json";
import type { Datos, Evento } from "./tipos";
import { validar } from "./validar";

export const contenido = {
  manifiesto,
  accesorios,
  tutorial,
  logros,
  marcas,
  escenas: [pampa, estancia],
  eventos: [...mvp, ...e1810, ...e1976],
  frases: {
    chanta,
    tanguero,
    gaucho,
    sabelotodo,
    quejoso,
    optimista,
    turro,
    cheto,
  },
} as unknown as Omit<Datos, "eventos"> & { eventos: Evento[] };

export function datosPublicos(): Datos {
  const errores = validar(contenido);
  if (errores.length)
    throw new Error(`Contenido de Mango inválido:\n${errores.join("\n")}`);

  const [desde, hasta] = contenido.manifiesto.zona;
  const enZona = (e: Evento) => {
    const [a, b] = e.rango ?? [e.decada, e.decada + 9];
    return a <= hasta && b >= desde;
  };
  return {
    ...contenido,
    eventos: contenido.eventos
      .filter((e) => e.publicable && enZona(e))
      .map((e) => ({
        id: e.id,
        decada: e.decada,
        rango: e.rango,
        titulo: e.titulo,
        intro: e.intro,
        opciones: e.opciones,
        accesorio: e.accesorio,
        marca: e.marca,
        sensible: e.sensible,
        sinAzar: e.sinAzar,
      })),
  };
}
