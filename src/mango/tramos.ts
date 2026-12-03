/**
 * Los eventos y las páginas de la libreta de las épocas lejanas no vienen en
 * la página: se bajan por década cuando Mango llega a esos años (o abre su
 * libreta). Agrega lo que baja a `datos`, así el resto del juego no se entera.
 */
import type { PaginaLibreta } from "./libreta";
import type { ContenidoTramo, Datos, Tramo } from "./tipos";

type Traer = (url: string) => Promise<ContenidoTramo>;

const traerDeLaRed: Traer = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`tramo ${url}: ${r.status}`);
  return (await r.json()) as ContenidoTramo;
};

/** Tramos que hacen falta para jugar en esos años (inclusive) */
export const tramosDe = (
  tramos: Tramo[],
  desde: number,
  hasta: number,
): Tramo[] => {
  const [a, b] = desde <= hasta ? [desde, hasta] : [hasta, desde];
  return tramos.filter((t) => t.alcance[0] <= b && t.alcance[1] >= a);
};

/** La década de una historia, por su id («1810-08»); null si el id no lleva año */
export const decadaDeId = (id: string) => {
  const anio = /^(\d{4})/.exec(id)?.[1];
  return anio ? Math.floor(Number(anio) / 10) * 10 : null;
};

export function crearTramos(datos: Datos, traer: Traer = traerDeLaRed) {
  const bajados = new Set<string>();
  const enCurso = new Map<string, Promise<boolean>>();
  const ids = new Set(datos.eventos.map((e) => e.id));
  const paginas = new Set(datos.libreta.paginas.map((p) => p.id));
  // Las páginas de la libreta van siempre en el mismo orden, sin importar
  // qué tramo termine de bajar primero: las de la página, y luego las de los
  // tramos en orden cronológico
  const propias = [...datos.libreta.paginas];
  const delTramo = new Map<string, PaginaLibreta[]>();

  function guardar(t: Tramo, contenido: ContenidoTramo) {
    for (const e of contenido.eventos)
      if (!ids.has(e.id)) {
        ids.add(e.id);
        datos.eventos.push(e);
      }
    const nuevas = contenido.paginas.filter((p) => !paginas.has(p.id));
    for (const p of nuevas) paginas.add(p.id);
    delTramo.set(t.id, nuevas);
    datos.libreta.paginas.splice(
      0,
      datos.libreta.paginas.length,
      ...propias,
      ...datos.tramos.flatMap((x) => delTramo.get(x.id) ?? []),
    );
  }

  /** false si no se pudo bajar (sin conexión): se vuelve a intentar al pedirlo */
  function bajar(t: Tramo): Promise<boolean> {
    if (bajados.has(t.id)) return Promise.resolve(true);
    let pedido = enCurso.get(t.id);
    if (!pedido) {
      pedido = traer(t.url).then(
        (contenido) => {
          guardar(t, contenido);
          bajados.add(t.id);
          enCurso.delete(t.id);
          return true;
        },
        () => {
          enCurso.delete(t.id);
          return false;
        },
      );
      enCurso.set(t.id, pedido);
    }
    return pedido;
  }

  const faltan = (desde: number, hasta: number) =>
    tramosDe(datos.tramos, desde, hasta).filter((t) => !bajados.has(t.id));

  return {
    /** ¿Están ya los eventos de esos años? */
    listo: (desde: number, hasta = desde) => !faltan(desde, hasta).length,
    /** Baja lo que falta; true si quedó todo */
    async cargar(desde: number, hasta = desde) {
      const lista = await Promise.all(faltan(desde, hasta).map(bajar));
      return lista.every(Boolean);
    },
    /** Todo lo de una libreta (páginas de todas las décadas lejanas) */
    async cargarTodo() {
      const lista = await Promise.all(
        datos.tramos.filter((t) => !bajados.has(t.id)).map(bajar),
      );
      return lista.every(Boolean);
    },
    /** La historia de un id suelto (un evento pendiente, un viaje) */
    cargarDe(id: string) {
      const decada = decadaDeId(id);
      // Un id sin año («ROM-79») no dice dónde está: se baja todo (solo revisión)
      return decada === null
        ? this.cargarTodo()
        : this.cargar(decada, decada + 9);
    },
    /** Para adelantarse: sin esperar ni avisar si falla */
    precargar(desde: number, hasta = desde) {
      void Promise.all(faltan(desde, hasta).map(bajar));
    },
    /** Ya bajados, para las pruebas */
    bajados: () => [...bajados],
  };
}
export type Tramos = ReturnType<typeof crearTramos>;
