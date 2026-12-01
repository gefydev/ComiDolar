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
import diseno from "./contenido/libreta.json";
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
} as unknown as Omit<Datos, "eventos" | "libreta"> & { eventos: Evento[] };

export function datosPublicos(): Datos {
  const errores = validar(contenido);
  if (errores.length)
    throw new Error(`Contenido de Mango inválido:\n${errores.join("\n")}`);

  const [desde, hasta] = contenido.manifiesto.zona;
  const enZona = (e: Evento) => {
    const [a, b] = e.rango ?? [e.decada, e.decada + 9];
    return a <= hasta && b >= desde;
  };
  const eventos = contenido.eventos.filter((e) => e.publicable && enZona(e));
  return {
    ...contenido,
    libreta: prepararLibreta(eventos),
    eventos: eventos.map((e) => ({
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

function prepararLibreta(eventos: Evento[]): Datos["libreta"] {
  const ids = new Set(eventos.map((e) => e.id));
  const alias = Object.fromEntries(
    Object.entries(diseno.eventos)
      .filter(
        ([, mapa]) =>
          "alias" in mapa &&
          typeof mapa.alias === "string" &&
          ids.has(mapa.alias),
      )
      .map(([id, mapa]) => [id, (mapa as { alias: string }).alias]),
  );
  const idsDiseno: Record<string, string> = {
    "1766-a": "1766-Bucareli",
    "1766-b": "1766-Censo",
  };
  const ejemploPorId: Record<string, string> = {
    "1580": "fundacion-1580",
    "1617": "cedula-1617",
    "1680": "colonia-1680",
    "1723": "cimarron-1723",
    "1766-a": "bucareli-1766",
    C1: "vaqueria",
    C2: "corpus",
    "1810-A": "cabildo-1810",
    "1810-B": "junta-1810",
    "R-1": "virreinato-1776",
  };
  return {
    destinos: diseno.destinos,
    animos: diseno.animos,
    gesto: diseno.gesto,
    alias,
    paginas: eventos
      .filter((e) => !alias[e.id])
      .map((e) => {
        const id = idsDiseno[e.id] ?? e.id;
        const mapa = diseno.eventos[id as keyof typeof diseno.eventos];
        const ejemplo = diseno.paginas.find((p) => p.id === ejemploPorId[e.id]);
        const anio = e.anio;
        const destino =
          e.tipo !== "historico" || anio === null
            ? "Otras"
            : (diseno.destinos.slice(0, -1).find((rango) => {
                const [desde, hasta] = rango.split("-").map(Number);
                return desde <= anio && anio <= hasta;
              }) ?? "Otras");
        const sensible = e.sensible || e.sinAzar;
        return {
          id: e.id,
          destino,
          fecha: ejemplo?.dia
            ? `${ejemplo.fecha} · ${ejemplo.dia}`
            : anio !== null
              ? String(anio)
              : (e.rango?.join("–") ?? `${e.decada}–${e.decada + 9}`),
          titulo: e.titulo,
          dibujo: sensible
            ? "dibujos/cat-sensible.png"
            : (mapa?.dibujo ?? "dibujos/cat-ciudad.png"),
          nota: sensible
            ? "Dejo esta página para recordar lo que pasó."
            : (ejemplo?.nota ?? "Me guardo esta historia en la libreta."),
          fuentes: e.fuentes,
        };
      }),
  };
}
