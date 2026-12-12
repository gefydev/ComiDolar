/** Reglas del juego. Funciones puras: el reloj y el azar entran por parámetro. */
import type { Datos } from "./tipos";
import type { Estado } from "./guardado";
import {
  ECONOMIA,
  cobrar,
  contarDia,
  diaDe,
  hoyDe,
  pagarAcumulados,
} from "./economia";
import {
  SIN_SUERTE_SEGUIDOS,
  anotar,
  anotarEscena,
  tramoDeAnio,
  type TramoDeZona,
} from "./logros";
import { piezaDeHistoria, sumar } from "./ropero";
import logros from "./contenido/logros.json";

export const CADA_MS = 15 * 60_000;
export const TOPE_TURNOS = 96; // 24 horas
export const SIN_REPETIR_MS = 2 * 60 * 60_000;
export const ANIO_MAXIMO = 2500;
export const SUERTE = ECONOMIA.suerte.aciertos / ECONOMIA.suerte.de;

const FUNDACIONES =
  logros.find((l) => l.id === "madrugador-del-cabildo")?.eventos ?? [];

export type EventoPublico = Datos["eventos"][number];

/** 1 peso = 1 año. */
export const anioDe = (venta: number) =>
  Math.min(ANIO_MAXIMO, Math.max(1, Math.floor(venta)));

export const enZona = (anio: number, [desde, hasta]: [number, number]) =>
  anio >= desde && anio <= hasta;

/** Eventos que pueden salir en un año: los de su década y los compartidos. */
export function pool(
  eventos: EventoPublico[],
  anio: number,
  zona: [number, number],
) {
  if (!enZona(anio, zona)) return [];
  const decada = Math.floor(anio / 10) * 10;
  return eventos.filter((e) =>
    e.rango ? anio >= e.rango[0] && anio <= e.rango[1] : e.decada === decada,
  );
}

/** Al azar entre los no vistos en las últimas 2 horas. */
export function sortear(
  candidatos: EventoPublico[],
  vistos: Estado["vistos"],
  momento: number,
  azar: () => number,
): EventoPublico | null {
  const libres = candidatos.filter(
    (e) =>
      !vistos.some(
        (v) => v.id === e.id && Math.abs(momento - v.t) < SIN_REPETIR_MS,
      ),
  );
  return libres[Math.floor(azar() * libres.length)] ?? null;
}

export interface Avance {
  /** Eventos que pasaron solos mientras no estabas */
  acumulados: { id: string; anio: number }[];
  monedas: number;
}

/**
 * Corre los turnos que correspondan hasta `ahora` (muta `estado`).
 * El último turno queda pendiente para jugar; los anteriores se resuelven
 * solos, con el año interpolado entre `desde` y `hasta`.
 */
export function avanzar(
  estado: Estado,
  ahora: number,
  opciones: {
    eventos: EventoPublico[];
    zona: [number, number];
    desde: number;
    hasta: number;
    azar?: () => number;
    cada?: number;
    /** Hora para el día de los cobros (la del servidor); por defecto `ahora` */
    cobro?: number;
  },
): Avance | null {
  const { eventos, zona, desde, hasta } = opciones;
  const azar = opciones.azar ?? Math.random;
  const cada = opciones.cada ?? CADA_MS;
  if (!estado.tutorial) return null;
  // Reloj atrasado: no suma turnos. Si la marca quedó a más de un día en el
  // futuro (reloj mal puesto), se vuelve a empezar la cuenta desde ahora.
  if (ahora < estado.ultimo) {
    if (estado.ultimo - ahora > cada * TOPE_TURNOS) estado.ultimo = ahora;
    return null;
  }
  const pasados = Math.floor((ahora - estado.ultimo) / cada);
  if (pasados < 1) return null;

  const cuantos = Math.min(pasados, TOPE_TURNOS);
  const inicio = estado.ultimo + (pasados - cuantos) * cada;
  estado.ultimo += pasados * cada;

  // Con un solo turno estabas ahí: no hay resumen que mostrar
  const ausente = cuantos > 1;
  const sinJugar = estado.pendiente;
  const acumulados: Avance["acumulados"] = [];
  // Si te fuiste, el que estaba sin jugar se da por resuelto
  if (ausente && sinJugar) {
    acumulados.push(sinJugar);
    estado.pendiente = null;
  }

  for (let i = 1; i <= cuantos; i++) {
    const momento = inicio + i * cada;
    const anio = Math.round(desde + ((hasta - desde) * i) / cuantos);
    const evento = sortear(
      pool(eventos, anio, zona),
      estado.vistos,
      momento,
      azar,
    );
    if (!evento) continue;
    estado.vistos.push({ id: evento.id, t: momento });
    if (i < cuantos) acumulados.push({ id: evento.id, anio });
    else {
      // El nuevo reemplaza al que nunca se abrió
      if (!ausente && sinJugar) estado.acumulados += 1;
      estado.pendiente = { id: evento.id, anio };
    }
  }
  // Si no salió ninguno nuevo, no queda esperando uno de antes de la ausencia
  estado.acumulados += acumulados.length;
  // Ni los eventos sin azar ni los de azar sin monedas pagan como acumulados
  const monedas = pagarAcumulados(
    estado,
    acumulados.filter((a) => {
      const e = eventos.find((x) => x.id === a.id);
      return !e?.sinAzar && !e?.azar;
    }).length,
    opciones.cobro ?? ahora,
  );
  estado.vistos = estado.vistos.filter(
    (v) => estado.ultimo - v.t < SIN_REPETIR_MS,
  );
  return { acumulados, monedas };
}

export interface Jugada {
  /** null en los eventos sin azar */
  suerte: boolean | null;
  accesorio: string | null;
  /** Lo que efectivamente entró */
  monedas: { evento: number; bono: number; racha: number };
}

/**
 * Marca el evento pendiente como jugado y sortea la suerte, que no depende de
 * la opción elegida. Con otra pestaña pudo haberse jugado ya: devuelve null y
 * no se vuelve a sortear ni a cobrar.
 */
export function jugar(
  estado: Estado,
  evento: EventoPublico,
  accesorios: Datos["accesorios"],
  azar: () => number = Math.random,
  ahora = Date.now(),
  /** Evento de un viaje en el tiempo: año y pieza ya sorteados al pagar */
  viaje?: { anio: number; pieza: string | null },
  /** Los tramos de la zona (del manifiesto), para el logro de jugarlos todos */
  escenas?: TramoDeZona[],
): Jugada | null {
  if (!viaje && estado.pendiente?.id !== evento.id) return null;
  const anio = viaje ? viaje.anio : estado.pendiente!.anio;
  if (!viaje) estado.pendiente = null;
  const monedas = { evento: 0, bono: 0, racha: 0 };
  if (evento.marca && !estado.marcas.includes(evento.marca))
    estado.marcas.push(evento.marca);
  // Tras un evento sensible, la pandemia o el trueque no hay minijuegos ese día
  if (evento.sensible || evento.azar === "suave")
    estado.sensibleDia = diaDe(ahora);
  // Las historias con azar ya se guardan en `historias`.
  if (evento.sinAzar && !estado.paginasJugadas.includes(evento.id))
    estado.paginasJugadas.push(evento.id);
  // Sin azar: no cuenta para monedas, bono, racha ni logros
  if (evento.sinAzar) return { suerte: null, accesorio: null, monedas };

  // Batallas, pandemia y trueque: hay dos desenlaces, pero nada paga monedas
  const sinPago = !!evento.azar;
  estado.jugados += 1;
  const suerte = azar() < SUERTE;
  estado.voces[estado.personalidad] =
    (estado.voces[estado.personalidad] ?? 0) + 1;
  estado.sinSuerte = suerte ? 0 : estado.sinSuerte + 1;
  if (estado.sinSuerte >= SIN_SUERTE_SEGUIDOS)
    anotar(estado, "sin-suerte-pero-con-estilo");
  const tramo = tramoDeAnio(anio);
  if (tramo !== null && !estado.tramos.includes(tramo))
    estado.tramos.push(tramo);
  if (escenas) anotarEscena(estado, anio, escenas);
  // 11 de junio en Buenos Aires, jugando una fundación
  const fecha = new Date(ahora - 3 * 3_600_000).toISOString().slice(5, 10);
  if (fecha === "06-11" && FUNDACIONES.includes(evento.id))
    anotar(estado, "madrugador-del-cabildo");
  if (sinPago) {
    if (!estado.historias.includes(evento.id)) estado.historias.push(evento.id);
    const siglo = Math.floor(anio / 100);
    if (!estado.siglos.includes(siglo)) estado.siglos.push(siglo);
    return { suerte, accesorio: null, monedas };
  }
  // Primero lo fijo: bono del primer evento del día y racha
  const hoy = hoyDe(estado, ahora);
  const previa = estado.racha;
  estado.racha = contarDia(previa, ahora);
  // Bono y racha solo por un día posterior al último cobrado
  if (!previa || estado.racha.dia > previa.dia) {
    estado.dias += 1;
    monedas.bono = cobrar(estado, ECONOMIA.bonoDelDia, ahora, "bono");
    monedas.racha = cobrar(
      estado,
      ECONOMIA.racha[estado.racha.paso - 1],
      ahora,
      "racha",
    );
  }
  const { eventosPlenos, monedasDespues } = ECONOMIA.evento;
  const paga =
    hoy.jugados < eventosPlenos ? ECONOMIA.evento.monedas : monedasDespues;
  hoy.jugados += 1;
  if (suerte) monedas.evento = cobrar(estado, paga, ahora, "evento");
  if (!estado.historias.includes(evento.id)) estado.historias.push(evento.id);
  const siglo = Math.floor(anio / 100);
  if (!estado.siglos.includes(siglo)) estado.siglos.push(siglo);

  if (evento.sensible) return { suerte, accesorio: null, monedas };
  // Una pieza por vez: la de esta historia o, la primera, el chambergo
  const nuevo = viaje
    ? accesorios.find(
        (a) => a.id === viaje.pieza && !estado.accesorios.includes(a.id),
      )
    : (piezaDeHistoria(estado, evento.id, anio, accesorios) ??
      accesorios.find(
        (a) =>
          a.vias.includes("primer-evento") && !estado.accesorios.includes(a.id),
      ));
  if (nuevo) sumar(estado, nuevo);
  return { suerte, accesorio: nuevo?.id ?? null, monedas };
}

/**
 * Momento del primer turno que va a traer algo. Con pocas historias en un
 * tramo, hay turnos vacíos hasta que pasan las 2 horas. null: nunca.
 */
export function proximoTurno(
  estado: Pick<Estado, "ultimo" | "vistos">,
  candidatos: EventoPublico[],
  ahora: number,
  cada = CADA_MS,
) {
  let momento =
    estado.ultimo +
    Math.max(1, Math.floor((ahora - estado.ultimo) / cada) + 1) * cada;
  // Después de la ventana de repetición ya está todo libre otra vez
  const tope = momento + SIN_REPETIR_MS + cada;
  for (; momento <= tope; momento += cada)
    if (sortear(candidatos, estado.vistos, momento, () => 0)) return momento;
  return null;
}

/** Una frase al azar, nunca la misma que la anterior. */
export function elegirFrase(
  lista: string[],
  anterior: string | undefined,
  azar: () => number = Math.random,
) {
  const libres = lista.length > 1 ? lista.filter((f) => f !== anterior) : lista;
  return libres[Math.floor(azar() * libres.length)] ?? "";
}

export function reloj(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const dos = (n: number) => String(n).padStart(2, "0");
  const horas = Math.floor(s / 3600);
  const resto = `${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`;
  return horas ? `${horas}:${resto}` : resto;
}

/**
 * Recorrido desde el checkpoint hasta el año actual. Hasta 30 años camina todo;
 * más lejos sale caminando, salta en el tiempo y llega caminando.
 */
export function recorrido(desde: number, hasta: number) {
  const distancia = Math.abs(hasta - desde);
  const sentido = hasta >= desde ? 1 : -1;
  if (distancia === 0) return [];
  if (distancia <= 30)
    return [{ desde, hasta, ms: Math.min(6000, 600 + distancia * 180) }];
  return [
    { desde, hasta: desde + sentido * 5, ms: 2000 },
    { desde: hasta - sentido * 5, hasta, ms: 2400 },
  ];
}
