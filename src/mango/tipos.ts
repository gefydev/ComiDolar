/** Esquema de datos de Mango. El contenido vive en `contenido/*.json`. */
import type { Espacio } from "./ropero";
import type disenoLibreta from "./contenido/libreta.json";
import type { PaginaLibreta } from "./libreta";
export interface Opcion {
  texto: string;
  /** Desenlace con suerte; en los eventos sin azar, el único */
  desenlace: string;
  /** null: el evento no tiene azar */
  sinSuerte: string | null;
  /** Idea de juego, no hecho histórico */
  creativa: boolean;
}

export interface Evento {
  id: string;
  /** Década de origen; un evento histórico solo aparece en ella */
  decada: number;
  anio: number | null;
  tipo: "historico" | "cotidiano" | "inventado";
  /** Años (inclusive) en los que puede salir, si no es solo su década */
  rango: [number, number] | null;
  titulo: string;
  intro: string;
  opciones: Opcion[];
  /** Homenaje común a todas las opciones, después del desenlace. */
  cierre?: string;
  accesorio: string | null;
  /** Marca permanente que deja el evento: no se compra, no se canjea ni cuenta */
  marca: string | null;
  accesorioPropuesto?: string;
  /** Sin frases de personalidad, sin festejo y sin destacarlo en el resumen */
  sensible: boolean;
  /** Un solo desenlace por opción: ni suerte ni (cuando existan) monedas */
  sinAzar: boolean;
  /**
   * Azar sin monedas ni premio. "mango": batallas, sensibles; el azar decide
   * solo lo que le pasa a Mango y el hecho histórico (la intro) es el mismo en
   * todas las ramas. "suave": pandemia y trueque, no sensibles.
   */
  azar?: "mango" | "suave";
  /**
   * Escena (id) sobre la que se ve esta historia, en vez de la del año: «Mientras
   * tanto, en el Río de la Plata». Vale mientras la historia está pendiente.
   */
  escena?: string;
  /**
   * Cinemática con que arranca la historia (sin botón): completa (con paneo y
   * disolución), sobria (completa, sin efectos) o corta (~3 s). Sin valor, la
   * historia sigue con «¡Pasó algo! Ver».
   */
  cine?: "completa" | "sobria" | "corta";
  /** Por qué no se publica, si hay texto y fuente pero está retenido */
  motivo?: string;
  /** `url` null: la cita completa está en el título */
  fuentes: { titulo: string; url: string | null }[];
  estadoFuente: string;
  /** false mientras la fuente esté pendiente: no llega al navegador */
  publicable: boolean;
}

export const MOMENTOS = [
  "volver",
  "evento",
  "desenlace",
  "sinSuerte",
  "accesorio",
  "epoca",
] as const;
export type Momento = (typeof MOMENTOS)[number];
export type Frases = { nombre: string } & Record<Momento, string[]>;

export interface Accesorio {
  id: string;
  nombre: string;
  espacio: Espacio;
  rareza: "comun" | "epoca" | "especial" | "legendario";
  /** Cómo se consigue: evento, canje, viaje, logro, minijuego… */
  vias: string[];
  /** Años (inclusive) de su época; null: no es de un destino */
  destino: number[] | null;
  /** Monedas del canje; null: no se canjea */
  precio: number | null;
  /** Historia que la da; null: ninguna */
  evento: string | null;
  /** Dibujo en `public/mango`; null: todavía no está (se ve un provisorio) */
  sprite: string | null;
}

export interface Logro {
  id: string;
  nombre: string;
  categoria: string;
  /** Qué hay que hacer; vacío en los secretos (no se muestra) */
  condicion: string;
  /** Lo que dice Mango una vez conseguido */
  descripcion: string;
  /** Premio; 0: solo insignia */
  monedas: number;
  secreto: boolean;
  pista?: string;
  tipo:
    | "jugados"
    | "racha"
    | "siglos"
    | "historias"
    | "acarette"
    | "casas"
    | "tramos"
    | "caminado"
    | "extremos"
    | "canjes"
    | "puestas"
    | "piezas"
    | "dias"
    | "voces"
    | "mismaVoz"
    | "frases"
    | "lista"
    | "destino"
    | "destinosPuestos"
    | "oros"
    | "nido"
    | "orosLluvia"
    | "aciertos"
    | "misiones"
    | "semanales"
    | "viajes"
    | "viajesSinNada"
    | "destinosViajados"
    | "hito"
    /** Depende de algo que todavía no existe */
    | "pronto";
  meta: number;
  /** Historias que cuentan (tipo "lista" y fundaciones) */
  eventos?: string[];
  /** Pieza que se gana con el logro */
  pieza?: string;
}

export interface Marca {
  id: string;
  nombre: string;
  texto: string;
}

export interface PasoTutorial {
  titulo: string;
  texto: string;
  ejemplo: string | null;
  elegir: "cotizacion" | "personalidad" | null;
}

/** Formato de escenas entregado por Diseño (contrato de bordes `pampa-v1`). */
export interface Escena {
  id: string;
  ancho: number;
  alto: number;
  cielo: string;
  /** y de los pies de Mango */
  suelo: number;
  capas: { id: string; png: string; parallax: number }[];
  /** Se dibujan en el orden de la lista, sobre su capa */
  objetos: ObjetoEscena[];
}

export interface ObjetoEscena {
  id: string;
  png: string;
  /** Tamaño de cada cuadro de la hoja horizontal */
  cuadro: number[];
  cuadros: number;
  ms: number;
  secuencia?: number[];
  desfaseMs?: number;
  capa: string;
  /** "escena": dx/dy en la tira; "mango": desde sus pies; "vista": cruza */
  relativoA: string;
  dx: number;
  dy: number;
  /** Mismo sprite repetido: [dx, dy, desfaseMs] */
  instancias?: number[][];
  espejo?: boolean;
  vaiven?: { ax: number; ay: number; periodoMs: number };
  /** Solo cuenta en la capa del campo */
  delante: boolean;
  reemplazaMango: boolean;
  /** Accesorio que tiene que estar puesto */
  requiere: string | null;
  /** Años (inclusive) en los que se ve; sin esto, siempre */
  desde?: number;
  hasta?: number;
  /** Aparición al azar: de a una por vez */
  modo?: string;
  velocidad?: number;
  direccion?: number;
  azar?: { minS: number; maxS: number };
  /** Cuadro fijo con movimiento reducido; null: no se dibuja */
  reducido?: number | null;
}

export interface Manifiesto {
  /** Primer y último año jugables */
  zona: [number, number];
  /** Los eventos de esta década en adelante se bajan por tramos, al hacer falta */
  diferidos: number;
  /** Y los de décadas anteriores a esta (las épocas lejanas, 1–1579) */
  diferidosAntes: number;
  /** Escenas sueltas para los «Mientras tanto»: no dependen del año */
  fondos: { id: string; lugar: string }[];
  /** Qué escena se ve en cada tramo de años (inclusive) */
  escenas: { id: string; lugar: string; desde: number; hasta: number }[];
}

/** Un pedazo de la historia que se baja solo cuando Mango llega a esos años */
export interface Tramo {
  /** Nombre del archivo: la década (1800–1849) o el siglo de inicio (1–1579) */
  id: string;
  /** Años (inclusive) en los que sus eventos pueden salir */
  alcance: [number, number];
  url: string;
}

export type EventoPublico = Datos["eventos"][number];

/** Lo que baja cada tramo */
export interface ContenidoTramo {
  eventos: EventoPublico[];
  paginas: PaginaLibreta[];
}

/** Lo que la página manda al navegador. */
export interface Datos {
  /** Atajos de revisión (?anio, ?turno, ?evento): lo decide el build */
  atajos?: boolean;
  manifiesto: Manifiesto;
  escenas: Escena[];
  eventos: Pick<
    Evento,
    | "id"
    | "decada"
    | "rango"
    | "titulo"
    | "intro"
    | "opciones"
    | "cierre"
    | "accesorio"
    | "marca"
    | "sensible"
    | "sinAzar"
    | "azar"
    | "escena"
    | "cine"
  >[];
  /** Eventos y páginas de la libreta que no vienen en la página */
  tramos: Tramo[];
  frases: Record<string, Frases>;
  accesorios: Accesorio[];
  tutorial: PasoTutorial[];
  logros: Logro[];
  marcas: Marca[];
  libreta: Pick<typeof disenoLibreta, "destinos" | "animos" | "gesto"> & {
    paginas: PaginaLibreta[];
    alias: Record<string, string>;
  };
}
