/**
 * Misiones, cofres y regreso (economia-v3.md §3 quater; textos-fase2.md §3 y
 * §5.3). Faltar nunca quita nada: lo que no se hizo vence sin avisar. Las
 * misiones no dan monedas: dan barro, sellos y cofres. Funciones puras: el
 * reloj y el azar entran por parámetro.
 */
import { diaDe } from "./economia";
import type { Estado } from "./guardado";
import { DIAS_SIN_VOLVER, anotar, tramoDeAnio } from "./logros";
import { semanaDe } from "./ropero";
import type { Accesorio } from "./tipos";

export const DIARIAS_POR_DIA = 3;
export const DIAS_PARA_REGRESO = 3;
export const DIAS_ENTRE_REGRESOS = 30;
export const BARRO_SIN_PIEZAS = 10;
export const DIAS_SEGUIDOS = 3;
export const DIAS_DE_LA_SEMANA = 5;

export type Cofre = "semanal" | "regreso";

/** Lo que pasó en el juego y puede cumplir una misión */
export type Hecho =
  | { tipo: "evento"; anio: number; voz: string }
  | {
      tipo: "minijuego";
      /** Partida paga: solo esas cuentan para las medallas */
      paga: boolean;
      medalla: "oro" | "plata" | "bronce" | "nada";
    }
  | {
      tipo:
        | "ropero"
        | "probar"
        | "toque"
        | "frase"
        | "monedas"
        | "canje"
        | "viaje"
        | "conjunto"
        | "pronostico"
        | "libreta"
        | "mate";
    }
  | {
      tipo: "pagina";
      nueva: boolean;
    };

interface Plantilla {
  id: string;
  texto: string;
  /** Todavía no existe lo que pide: no se ofrece */
  pronto?: boolean;
}

/** Las 20 de textos-fase2.md §3.1 */
export const DIARIAS: Plantilla[] = [
  { id: "d01", texto: "Jugá un evento de hoy." },
  { id: "d02", texto: "Jugá dos eventos." },
  { id: "d03", texto: "Jugá un minijuego." },
  { id: "d04", texto: "Mirá la libreta de viaje." },
  { id: "d05", texto: "Probá otra personalidad por un evento." },
  { id: "d06", texto: "Cebale un mate a Mango." },
  { id: "d07", texto: "Mirá el mapa de épocas.", pronto: true },
  { id: "d08", texto: "Revisá tu ropero." },
  { id: "d09", texto: "Probá un accesorio distinto." },
  { id: "d10", texto: "Leé una entrada de la libreta." },
  { id: "d11", texto: "Mirá cuántas monedas tenés." },
  { id: "d12", texto: "Jugá un evento de los 1600." },
  { id: "d13", texto: "Jugá un evento de los 1700." },
  { id: "d14", texto: "Hacé tu pronóstico de ¿Sube o baja?" },
  { id: "d15", texto: "Sacá una medalla de bronce en un minijuego." },
  { id: "d16", texto: "Llegá a una medalla de plata en un minijuego." },
  { id: "d17", texto: "Leé la frase de la personalidad de hoy." },
  { id: "d18", texto: "Tocá a Mango una vez." },
  { id: "d19", texto: "Compartí la imagen de tu Mango.", pronto: true },
  { id: "d20", texto: "Mirá la carta de la semana.", pronto: true },
];

/** Las 8 de textos-fase2.md §3.2 */
export const SEMANALES: Plantilla[] = [
  { id: "s1", texto: "Jugá un evento en 5 de los 7 días." },
  { id: "s2", texto: "Completá tus misiones diarias tres días seguidos." },
  { id: "s3", texto: "Sacá una medalla de oro en un minijuego." },
  { id: "s4", texto: "Jugá un evento de cada destino." },
  { id: "s5", texto: "Leé una página nueva de la libreta." },
  { id: "s6", texto: "Canjeá una pieza del ropero." },
  { id: "s7", texto: "Viajá en el tiempo una vez." },
  { id: "s8", texto: "Armá un conjunto guardado." },
];

export const ofrecibles = (lista: Plantilla[]) =>
  lista.filter((p) => !p.pronto);
export const diariaDe = (id: string) => DIARIAS.find((p) => p.id === id);
export const semanalDe = (id: string) => SEMANALES.find((p) => p.id === id);

export interface Diaria {
  id: string;
  hecha: boolean;
  /** Avance (eventos jugados) */
  n: number;
  /** Personalidad que tenía al recibirla, para "probá otra" */
  base: string;
}
export interface Semanal {
  id: string;
  hecha: boolean;
  /** Días o destinos distintos ya anotados, según la misión */
  marcas: number[];
}
export interface Misiones {
  dia: number;
  diarias: Diaria[];
  /** Ya cambió una hoy */
  cambio: boolean;
  semana: number;
  semanal: Semanal | null;
}

export const sinMisiones = (): Misiones => ({
  dia: -1,
  diarias: [],
  cambio: false,
  semana: -1,
  semanal: null,
});

const elegir = <T>(lista: T[], azar: () => number) =>
  lista[Math.floor(azar() * lista.length)];

function nuevaDiaria(
  estado: Estado,
  evitar: string[],
  azar: () => number,
): Diaria {
  const libres = ofrecibles(DIARIAS).filter(
    (p) => !evitar.includes(p.id) && (!estado.sinMate || p.id !== "d06"),
  );
  return {
    id: elegir(libres, azar).id,
    hecha: false,
    n: 0,
    base: estado.personalidad,
  };
}

/** Pone las de hoy y la de esta semana si todavía no están. Solo avanza. */
export function asegurar(
  estado: Estado,
  ahora: number,
  azar: () => number = Math.random,
) {
  const m = estado.misiones;
  const dia = diaDe(ahora);
  const semana = semanaDe(ahora);
  if (dia > m.dia) {
    m.dia = dia;
    m.cambio = false;
    m.diarias = [];
    while (m.diarias.length < DIARIAS_POR_DIA)
      m.diarias.push(
        nuevaDiaria(
          estado,
          m.diarias.map((d) => d.id),
          azar,
        ),
      );
  }
  if (semana > m.semana) {
    m.semana = semana;
    m.semanal = {
      id: elegir(ofrecibles(SEMANALES), azar).id,
      hecha: false,
      marcas: [],
    };
  }
  return m;
}

/** Al apagar el mate, reemplaza la diaria del mate pendiente sin gastar el cambio del día */
export function quitarMate(estado: Estado, azar: () => number = Math.random) {
  const m = estado.misiones;
  let cambio = false;
  m.diarias.forEach((d, i) => {
    if (d.id !== "d06" || d.hecha) return;
    m.diarias[i] = nuevaDiaria(
      estado,
      m.diarias.map((x) => x.id),
      azar,
    );
    cambio = true;
  });
  return cambio;
}

/** Cambia una diaria pendiente por otra; una vez por día */
export function cambiar(
  estado: Estado,
  indice: number,
  ahora: number,
  azar: () => number = Math.random,
) {
  const m = asegurar(estado, ahora, azar);
  const actual = m.diarias[indice];
  if (!actual || actual.hecha || m.cambio) return false;
  m.diarias[indice] = nuevaDiaria(
    estado,
    m.diarias.map((d) => d.id),
    azar,
  );
  m.cambio = true;
  return true;
}

export interface Cumplida {
  tipo: "diaria" | "semanal";
  id: string;
  texto: string;
}

/** ¿Este hecho cumple la diaria? `n` ya incluye el hecho. */
function cumpleDiaria(d: Diaria, hecho: Hecho) {
  const evento = hecho.tipo === "evento" ? hecho : null;
  switch (d.id) {
    case "d01":
      return !!evento;
    case "d02":
      return !!evento && d.n >= 2;
    case "d03":
      return hecho.tipo === "minijuego" || hecho.tipo === "pronostico";
    case "d14":
      return hecho.tipo === "pronostico";
    case "d15":
      return (
        hecho.tipo === "minijuego" &&
        hecho.paga &&
        ["bronce", "plata", "oro"].includes(hecho.medalla)
      );
    case "d16":
      return (
        hecho.tipo === "minijuego" &&
        hecho.paga &&
        ["plata", "oro"].includes(hecho.medalla)
      );
    case "d04":
      return hecho.tipo === "libreta";
    case "d06":
      return hecho.tipo === "mate";
    case "d10":
      return hecho.tipo === "pagina";
    case "d05":
      return !!evento && evento.voz !== d.base;
    case "d08":
      return hecho.tipo === "ropero";
    case "d09":
      return hecho.tipo === "probar";
    case "d11":
      return hecho.tipo === "monedas";
    case "d12":
      return !!evento && evento.anio >= 1600 && evento.anio <= 1699;
    case "d13":
      return !!evento && evento.anio >= 1700 && evento.anio <= 1799;
    case "d17":
      return hecho.tipo === "frase";
    case "d18":
      return hecho.tipo === "toque";
    default:
      return false;
  }
}

function avanzaSemanal(
  s: Semanal,
  hecho: Hecho,
  dia: number,
  completaronHoy: boolean,
) {
  const sumar = (n: number) => {
    if (!s.marcas.includes(n)) s.marcas.push(n);
  };
  switch (s.id) {
    case "s1":
      if (hecho.tipo === "evento") sumar(dia);
      return s.marcas.length >= DIAS_DE_LA_SEMANA;
    case "s2": {
      if (completaronHoy) sumar(dia);
      return masSeguidos(s.marcas) >= DIAS_SEGUIDOS;
    }
    case "s3":
      return (
        hecho.tipo === "minijuego" && hecho.paga && hecho.medalla === "oro"
      );
    case "s4":
      if (hecho.tipo === "evento") {
        const tramo = tramoDeAnio(hecho.anio);
        if (tramo !== null) sumar(tramo);
      }
      return s.marcas.length >= 4;
    case "s5":
      return hecho.tipo === "pagina" && hecho.nueva;
    case "s6":
      return hecho.tipo === "canje";
    case "s7":
      return hecho.tipo === "viaje";
    case "s8":
      return hecho.tipo === "conjunto";
    default:
      return false;
  }
}

/**
 * Anota lo que pasó, cobra las misiones que se cumplan (1 barro y 1 sello cada
 * diaria; 1 cofre la semanal) y devuelve cuáles fueron.
 */
export function registrar(
  estado: Estado,
  hecho: Hecho,
  ahora: number,
  azar: () => number = Math.random,
): Cumplida[] {
  if (!estado.tutorial) return [];
  const m = asegurar(estado, ahora, azar);
  const cumplidas: Cumplida[] = [];
  for (const d of m.diarias) {
    if (d.hecha) continue;
    if (hecho.tipo === "evento") d.n += 1;
    if (!cumpleDiaria(d, hecho)) continue;
    d.hecha = true;
    estado.sellos += 1;
    estado.barro += 1;
    estado.misionesHechas += 1;
    cumplidas.push({
      tipo: "diaria",
      id: d.id,
      texto: diariaDe(d.id)?.texto ?? "",
    });
  }
  const s = m.semanal;
  if (s && !s.hecha) {
    const completaronHoy = m.diarias.every((d) => d.hecha);
    if (avanzaSemanal(s, hecho, m.dia, completaronHoy)) {
      s.hecha = true;
      estado.cofres.push("semanal");
      estado.semanalesHechas += 1;
      cumplidas.push({
        tipo: "semanal",
        id: s.id,
        texto: semanalDe(s.id)?.texto ?? "",
      });
    }
  }
  return cumplidas;
}

/** La racha más larga de días consecutivos entre los anotados */
export function masSeguidos(dias: number[]) {
  const orden = [...dias].sort((a, b) => a - b);
  let seguidos = 0;
  let mejor = 0;
  orden.forEach((d, i) => {
    seguidos = i && d === orden[i - 1] + 1 ? seguidos + 1 : 1;
    mejor = Math.max(mejor, seguidos);
  });
  return mejor;
}

/** Avance de la semanal para mostrar: [hecho, meta] */
export function avanceSemanal(s: Semanal): [number, number] | null {
  if (s.hecha) return null;
  if (s.id === "s1") return [s.marcas.length, DIAS_DE_LA_SEMANA];
  if (s.id === "s4") return [s.marcas.length, 4];
  if (s.id === "s2")
    return [Math.min(masSeguidos(s.marcas), DIAS_SEGUIDOS), DIAS_SEGUIDOS];
  return null;
}

// --- Cofres ---
/** Lo que puede salir: piezas que se pueden canjear y todavía no tenés */
export function posibles(
  estado: Pick<Estado, "accesorios">,
  cofre: Cofre,
  accesorios: Accesorio[],
) {
  return accesorios.filter(
    (a) =>
      a.precio !== null &&
      !estado.accesorios.includes(a.id) &&
      (a.rareza === "comun" || (cofre === "semanal" && a.rareza === "epoca")),
  );
}

export interface Apertura {
  pieza: string | null;
  barro: number;
}

/** Abre el primer cofre. Sin repetidos; si no queda nada, 10 de barro. */
export function abrirCofre(
  estado: Estado,
  accesorios: Accesorio[],
  azar: () => number = Math.random,
  /** El cofre que se mostró: si ya no está (otra pestaña), no se abre otro */
  tipo?: Cofre,
  /** Cuántos cofres se habían abierto cuando se mostró; si cambió, ya es otro */
  visto?: number,
): Apertura | null {
  if (visto !== undefined && estado.cofresAbiertos !== visto) return null;
  const lugar = tipo ? estado.cofres.indexOf(tipo) : 0;
  const cofre = lugar < 0 ? undefined : estado.cofres.splice(lugar, 1)[0];
  if (!cofre) return null;
  estado.cofresAbiertos += 1;
  const lista = posibles(estado, cofre, accesorios);
  if (!lista.length) {
    estado.barro += BARRO_SIN_PIEZAS;
    return { pieza: null, barro: BARRO_SIN_PIEZAS };
  }
  const pieza = elegir(lista, azar);
  // Entra al ropero sin ponerse
  estado.accesorios.push(pieza.id);
  return { pieza: pieza.id, barro: 0 };
}

// --- Regreso ---
export interface Regreso {
  ausente: number;
  /** Primera vez: además, la valija */
  primera: boolean;
}

/**
 * Cuenta la visita de hoy. Después de 3 días o más sin venir, un cofre común;
 * como mucho uno cada 30 días. Faltar no quita nada.
 */
export function visitar(estado: Estado, ahora: number): Regreso | null {
  if (!estado.tutorial) return null;
  const dia = diaDe(ahora);
  const antes = estado.visita;
  // Solo avanza: atrasar el reloj no cuenta como una vuelta
  if (dia > antes) estado.visita = dia;
  // Volver después de dos semanas es un logro, con o sin cofre
  if (antes && dia - antes >= DIAS_SIN_VOLVER) anotar(estado, "volviste");
  if (!antes || dia - antes < DIAS_PARA_REGRESO) return null;
  if (estado.ultimoRegreso && dia - estado.ultimoRegreso < DIAS_ENTRE_REGRESOS)
    return null;
  estado.cofres.push("regreso");
  estado.ultimoRegreso = dia;
  estado.regresos += 1;
  const primera = estado.regresos === 1;
  if (primera && !estado.accesorios.includes("a100"))
    estado.accesorios.push("a100");
  return { ausente: dia - antes, primera };
}
