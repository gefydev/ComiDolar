/**
 * Los eventos y las páginas de la libreta de las épocas lejanas no vienen en
 * la página: se bajan por década cuando Mango llega a esos años (o abre su
 * libreta). Agrega lo que baja a `datos`, así el resto del juego no se entera.
 */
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

/** La década de una historia, por su id («1810-08»), para pedirla por nombre */
export const decadaDeId = (id: string) => {
  const anio = /^(\d{4})/.exec(id)?.[1];
  return anio ? Math.floor(Number(anio) / 10) * 10 : null;
};

export function crearTramos(datos: Datos, traer: Traer = traerDeLaRed) {
  const bajados = new Set<number>();
  const enCurso = new Map<number, Promise<boolean>>();
  const ids = new Set(datos.eventos.map((e) => e.id));
  const paginas = new Set(datos.libreta.paginas.map((p) => p.id));

  function guardar(contenido: ContenidoTramo) {
    for (const e of contenido.eventos)
      if (!ids.has(e.id)) {
        ids.add(e.id);
        datos.eventos.push(e);
      }
    for (const p of contenido.paginas)
      if (!paginas.has(p.id)) {
        paginas.add(p.id);
        datos.libreta.paginas.push(p);
      }
  }

  /** false si no se pudo bajar (sin conexión): se vuelve a intentar al pedirlo */
  function bajar(t: Tramo): Promise<boolean> {
    if (bajados.has(t.decada)) return Promise.resolve(true);
    let pedido = enCurso.get(t.decada);
    if (!pedido) {
      pedido = traer(t.url).then(
        (contenido) => {
          guardar(contenido);
          bajados.add(t.decada);
          enCurso.delete(t.decada);
          return true;
        },
        () => {
          enCurso.delete(t.decada);
          return false;
        },
      );
      enCurso.set(t.decada, pedido);
    }
    return pedido;
  }

  const faltan = (desde: number, hasta: number) =>
    tramosDe(datos.tramos, desde, hasta).filter((t) => !bajados.has(t.decada));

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
        datos.tramos.filter((t) => !bajados.has(t.decada)).map(bajar),
      );
      return lista.every(Boolean);
    },
    /** La historia de un id suelto (un evento pendiente, un viaje) */
    cargarDe(id: string) {
      const decada = decadaDeId(id);
      return decada === null
        ? Promise.resolve(true)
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
