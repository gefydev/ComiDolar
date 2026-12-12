/**
 * Solo para el build (lo importa la página, nunca el navegador): junta el
 * contenido, lo valida y deja afuera lo no publicable.
 */
import manifiesto from "./contenido/manifest.json";
import accesorios from "./contenido/accesorios.json";
import tutorial from "./contenido/tutorial.json";
import logros from "./contenido/logros.json";
import marcas from "./contenido/marcas.json";
import eroma_imperial from "./contenido/escenas/roma-imperial.json";
import econstantinopla_330 from "./contenido/escenas/constantinopla-330.json";
import eravena_425 from "./contenido/escenas/ravena-425.json";
import eaquisgran_800 from "./contenido/escenas/aquisgran-800.json";
import ecordoba_califal_950 from "./contenido/escenas/cordoba-califal-950.json";
import etoledo_1075 from "./contenido/escenas/toledo-1075.json";
import eparis_1163 from "./contenido/escenas/paris-1163.json";
import eruan_1250 from "./contenido/escenas/ruan-1250.json";
import eparis_1348 from "./contenido/escenas/paris-1348.json";
import eflorencia_1450 from "./contenido/escenas/florencia-1450.json";
import esevilla_1503 from "./contenido/escenas/sevilla-1503.json";
import esanlucar_1510 from "./contenido/escenas/sanlucar-1510.json";
import evalle_calchaqui_tambo from "./contenido/escenas/valle-calchaqui-tambo.json";
import erio_plata_antes_1580 from "./contenido/escenas/rio-plata-antes-1580.json";
import pampa from "./contenido/escenas/pampa-1650.json";
import estancia from "./contenido/escenas/estancia-1740.json";
import buenosAires from "./contenido/escenas/buenos-aires-1810.json";
import buenosAires1850 from "./contenido/escenas/buenos-aires-1850.json";
import buenosAires1900 from "./contenido/escenas/buenos-aires-1900.json";
import buenosAires1950 from "./contenido/escenas/buenos-aires-1950.json";
import buenosAires1976 from "./contenido/escenas/buenos-aires-1976.json";
import plazaMadres from "./contenido/escenas/plaza-de-mayo-madres.json";
import malvinas from "./contenido/escenas/malvinas-homenaje.json";
import buenosAires1984 from "./contenido/escenas/buenos-aires-1984.json";
import buenosAires2001 from "./contenido/escenas/buenos-aires-2001.json";
import juicio from "./contenido/escenas/juicio-a-las-juntas.json";
import mvp from "./contenido/eventos/mvp.json";
import e1810 from "./contenido/eventos/1810.json";
import e1976 from "./contenido/eventos/1976.json";
import t0 from "./contenido/eventos/tramos/0.json";
import t200 from "./contenido/eventos/tramos/200.json";
import t300 from "./contenido/eventos/tramos/300.json";
import t400 from "./contenido/eventos/tramos/400.json";
import t500 from "./contenido/eventos/tramos/500.json";
import t600 from "./contenido/eventos/tramos/600.json";
import t700 from "./contenido/eventos/tramos/700.json";
import t800 from "./contenido/eventos/tramos/800.json";
import t900 from "./contenido/eventos/tramos/900.json";
import t1000 from "./contenido/eventos/tramos/1000.json";
import t1100 from "./contenido/eventos/tramos/1100.json";
import t1200 from "./contenido/eventos/tramos/1200.json";
import t1300 from "./contenido/eventos/tramos/1300.json";
import t1400 from "./contenido/eventos/tramos/1400.json";
import t1500 from "./contenido/eventos/tramos/1500.json";
import t1800 from "./contenido/eventos/tramos/1800.json";
import t1810 from "./contenido/eventos/tramos/1810.json";
import t1820 from "./contenido/eventos/tramos/1820.json";
import t1830 from "./contenido/eventos/tramos/1830.json";
import t1840 from "./contenido/eventos/tramos/1840.json";
import t1850 from "./contenido/eventos/tramos/1850.json";
import t1860 from "./contenido/eventos/tramos/1860.json";
import t1870 from "./contenido/eventos/tramos/1870.json";
import t1880 from "./contenido/eventos/tramos/1880.json";
import t1890 from "./contenido/eventos/tramos/1890.json";
import t1900 from "./contenido/eventos/tramos/1900.json";
import t1910 from "./contenido/eventos/tramos/1910.json";
import t1920 from "./contenido/eventos/tramos/1920.json";
import t1930 from "./contenido/eventos/tramos/1930.json";
import t1940 from "./contenido/eventos/tramos/1940.json";
import t1950 from "./contenido/eventos/tramos/1950.json";
import t1960 from "./contenido/eventos/tramos/1960.json";
import t1970 from "./contenido/eventos/tramos/1970.json";
import t1976 from "./contenido/eventos/tramos/1976-1983.json";
import t1984 from "./contenido/eventos/tramos/1984-2000.json";
import t2001 from "./contenido/eventos/tramos/2001-hoy.json";
import chanta from "./contenido/frases/chanta.json";
import tanguero from "./contenido/frases/tanguero.json";
import gaucho from "./contenido/frases/gaucho.json";
import sabelotodo from "./contenido/frases/sabelotodo.json";
import quejoso from "./contenido/frases/quejoso.json";
import optimista from "./contenido/frases/optimista.json";
import turro from "./contenido/frases/turro.json";
import cheto from "./contenido/frases/cheto.json";
import diseno from "./contenido/libreta.json";
import { createHash } from "node:crypto";
import type { ContenidoTramo, Datos, Evento } from "./tipos";
import { tramosConLogro } from "./logros";
import { validar } from "./validar";

export const contenido = {
  manifiesto,
  accesorios,
  tutorial,
  logros,
  marcas,
  escenas: [
    eroma_imperial,
    econstantinopla_330,
    eravena_425,
    eaquisgran_800,
    ecordoba_califal_950,
    etoledo_1075,
    eparis_1163,
    eruan_1250,
    eparis_1348,
    eflorencia_1450,
    esevilla_1503,
    esanlucar_1510,
    erio_plata_antes_1580,
    evalle_calchaqui_tambo,
    pampa,
    estancia,
    buenosAires,
    buenosAires1850,
    buenosAires1900,
    buenosAires1950,
    buenosAires1976,
    plazaMadres,
    malvinas,
    buenosAires1984,
    juicio,
    buenosAires2001,
  ],
  eventos: [
    ...mvp,
    ...e1810,
    ...e1976,
    ...t0,
    ...t200,
    ...t300,
    ...t400,
    ...t500,
    ...t600,
    ...t700,
    ...t800,
    ...t900,
    ...t1000,
    ...t1100,
    ...t1200,
    ...t1300,
    ...t1400,
    ...t1500,
    ...t1800,
    ...t1810,
    ...t1820,
    ...t1830,
    ...t1840,
    ...t1850,
    ...t1860,
    ...t1870,
    ...t1880,
    ...t1890,
    ...t1900,
    ...t1910,
    ...t1920,
    ...t1930,
    ...t1940,
    ...t1950,
    ...t1960,
    ...t1970,
    ...t1976,
    ...t1984,
    ...t2001,
  ],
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
} as unknown as Omit<Datos, "eventos" | "libreta" | "tramos"> & {
  eventos: Evento[];
};

const publico = (e: Evento): Datos["eventos"][number] => ({
  id: e.id,
  decada: e.decada,
  rango: e.rango,
  titulo: e.titulo,
  intro: e.intro,
  opciones: e.opciones,
  ...(e.cierre ? { cierre: e.cierre } : {}),
  accesorio: e.accesorio,
  marca: e.marca,
  sensible: e.sensible,
  sinAzar: e.sinAzar,
  ...(e.azar ? { azar: e.azar } : {}),
  ...(e.escena ? { escena: e.escena } : {}),
  ...(e.cine ? { cine: e.cine } : {}),
});

/**
 * Qué archivo lleva a un evento: de 1800 en adelante, su década; antes de
 * 1580, el siglo en que empieza (los de varios siglos van con el primero y el
 * `alcance` del tramo cubre todos sus años)
 */
const claveDeTramo = (e: Evento) =>
  String(
    e.decada >= 1800
      ? e.decada
      : Math.floor((e.rango?.[0] ?? e.decada) / 100) * 100,
  );

/** Un solo armado por build: la página y los archivos de los tramos salen de acá */
let armado: {
  datos: Datos;
  tramos: Map<string, ContenidoTramo>;
} | null = null;

function armar() {
  if (armado) return armado;
  const errores = validar(contenido);
  if (errores.length)
    throw new Error(`Contenido de Mango inválido:\n${errores.join("\n")}`);

  const { zona, diferidos, diferidosAntes } = contenido.manifiesto;
  const [desde, hasta] = zona;
  const enZona = (e: Evento) => {
    const [a, b] = e.rango ?? [e.decada, e.decada + 9];
    return a <= hasta && b >= desde;
  };
  const eventos = contenido.eventos.filter((e) => e.publicable && enZona(e));
  const libreta = prepararLibreta(eventos);
  const diferido = (e: Evento) =>
    e.decada >= diferidos || e.decada < diferidosAntes;
  const lejos = new Set(eventos.filter(diferido).map((e) => e.id));

  const tramos = new Map<string, ContenidoTramo>();
  for (const e of eventos.filter(diferido)) {
    const clave = claveDeTramo(e);
    const t = tramos.get(clave) ?? { eventos: [], paginas: [] };
    t.eventos.push(publico(e));
    tramos.set(clave, t);
  }
  for (const pagina of libreta.paginas.filter((p) => lejos.has(p.id))) {
    const e = eventos.find((x) => x.id === pagina.id)!;
    tramos.get(claveDeTramo(e))!.paginas.push(pagina);
  }
  const lista = [...tramos.entries()]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([id, t]) => {
      const rangos = eventos
        .filter((e) => diferido(e) && claveDeTramo(e) === id)
        .map((e) => e.rango ?? [e.decada, e.decada + 9]);
      const hash = createHash("sha1")
        .update(JSON.stringify(t))
        .digest("hex")
        .slice(0, 10);
      return {
        id,
        alcance: [
          Math.min(...rangos.map((r) => r[0])),
          Math.max(...rangos.map((r) => r[1])),
        ] as [number, number],
        url: `/mango/tramos/${id}.json?v=${hash}`,
      };
    });

  const cantidad = tramosConLogro(contenido.manifiesto.escenas).length;
  armado = {
    tramos,
    datos: {
      ...contenido,
      // Jugar en todos los tramos: cuántos y de qué años sale del manifiesto
      logros: contenido.logros.map((l) => {
        const llenar = (t: string) =>
          t
            .replaceAll("{tramos}", String(cantidad))
            .replaceAll("{desde}", String(zona[0]))
            .replaceAll("{hasta}", String(zona[1]));
        return {
          ...l,
          nombre: llenar(l.nombre),
          condicion: llenar(l.condicion),
          descripcion: llenar(l.descripcion),
          meta: l.tipo === "tramos" ? cantidad : l.meta,
        };
      }),
      // El rango jugable sale de la zona del manifiesto, no del texto
      tutorial: contenido.tutorial.map((paso) => ({
        ...paso,
        texto: paso.texto
          .replaceAll("{desde}", String(zona[0]))
          .replaceAll("{hasta}", String(zona[1])),
      })),
      libreta: {
        ...libreta,
        paginas: libreta.paginas.filter((p) => !lejos.has(p.id)),
      },
      eventos: eventos.filter((e) => !diferido(e)).map(publico),
      tramos: lista,
    },
  };
  return armado;
}

export const datosPublicos = (): Datos => armar().datos;

/** Lo que baja el navegador cuando Mango llega a esa década */
export const contenidoDeTramo = (id: string) => armar().tramos.get(id);
export const idsDeTramos = () => [...armar().tramos.keys()];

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
        // Antes de 1580 también las escenas de tramo van a su época (por el
        // primer año); de 1580 en adelante, solo los hechos con año
        const anio = e.decada < 1580 ? (e.anio ?? e.rango![0]) : e.anio;
        const destino =
          anio === null || (e.tipo !== "historico" && e.decada >= 1580)
            ? "Otras"
            : (diseno.destinos.slice(0, -1).find((rango) => {
                const [desde, hasta] = rango.split("-").map(Number);
                return desde <= anio && anio <= hasta;
              }) ?? "Otras");
        const sensible = e.sensible;
        return {
          id: e.id,
          destino,
          fecha: ejemplo?.dia
            ? `${ejemplo.fecha} · ${ejemplo.dia}`
            : anio !== null
              ? String(anio)
              : ((e.rango && e.rango[0] === e.rango[1]
                  ? String(e.rango[0])
                  : e.rango?.join("–")) ?? `${e.decada}–${e.decada + 9}`),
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
