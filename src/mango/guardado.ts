/** Partida local: `localStorage` con versión. Nunca lanza. */
import type { Casa } from "@/lib/cotizaciones";
import { ECONOMIA, type Fuente } from "./economia";
import { ESPACIOS, type Ropa } from "./ropero";
import { JUEGOS, type Juego } from "./minijuegos";
import { MAXIMO_PENDIENTES, esFecha, type Pronostico } from "./subebaja";
import { sonTipos, type TipoAviso } from "./avisos/reglas";
import { sinMisiones, type Cofre, type Misiones } from "./misiones";
import type { Travesia } from "./travesia";
import { normalizarCodigo } from "./respaldo/codigo";

export const CLAVE = "mango.v1";

export const CASAS_MANGO = [
  "oficial",
  "blue",
  "bolsa",
  "contadoconliqui",
  "tarjeta",
  "cripto",
] as const satisfies readonly Casa[];
export type CasaMango = (typeof CASAS_MANGO)[number];

export const NOMBRES_MANGO: Record<CasaMango, string> = {
  oficial: "Oficial",
  blue: "Blue",
  bolsa: "MEP",
  contadoconliqui: "CCL",
  tarjeta: "Tarjeta",
  cripto: "Cripto",
};

export interface Estado {
  v: 1;
  casa: CasaMango;
  personalidad: string;
  tutorial: boolean;
  checkpoint: {
    casa: CasaMango;
    venta: number;
    anio: number;
    momento: number;
  } | null;
  /** Reloj de eventos: es uno solo, cambiar de cotización no lo reinicia */
  ultimo: number;
  pendiente: { id: string; anio: number } | null;
  vistos: { id: string; t: number }[];
  jugados: number;
  acumulados: number;
  accesorios: string[];
  /** Lo que tiene puesto, una pieza por espacio */
  ropa: Ropa;
  /** Conjuntos guardados para cambiar de una */
  conjuntos: (Ropa | null)[];
  /** La que decide qué piezas dan las historias; `dia`: cuándo se eligió */
  principal: { casa: CasaMango; dia: number } | null;
  /** Ids de eventos distintos jugados (sin los sensibles) */
  historias: string[];
  /** Siglos en los que jugó: 16 = los 1600 */
  siglos: number[];
  casas: CasaMango[];
  racha: { dia: number; dias: number; paso: number; mejor: number } | null;
  monedas: number;
  /** Premios de logros que todavía no entraron por tope o saldo */
  porCobrar: number;
  bienvenida: boolean;
  /** Lo cobrado en el día (de Buenos Aires) */
  hoy: {
    dia: number;
    ganado: number;
    jugados: number;
    acumulados: number;
    /** Minijuegos de hoy: partidas pagas empezadas, monedas y bono del día */
    partidas: number;
    minijuego: number;
    bonoJuego: boolean;
    /** Cuánto entró por cada fuente, solo para medir */
    fuentes: Partial<Record<Fuente, number>>;
  } | null;
  /** El último día terminado que falta medir */
  ayer: Estado["hoy"];
  logros: string[];
  marcas: string[];
  // --- Solo para logros ---
  /** Tramos de 1580-1799 en los que jugó (0 a 3) */
  tramos: number[];
  /** Años que caminó Mango con la misma cotización */
  caminado: number;
  /** Cosas que pasaron una vez */
  hitos: string[];
  /** Cinemáticas completas ya vistas (id de la ficha): después, la corta */
  cines: string[];
  canjes: number;
  /** Días distintos jugados */
  dias: number;
  /** Eventos jugados con cada personalidad */
  voces: Record<string, number>;
  /** Frases leídas de cada una, un bit por frase */
  leidas: Record<string, number>;
  sinSuerte: number;
  toques: number;
  // --- Viaje en el tiempo ---
  /** El viaje en curso; no viaja en la copia */
  travesia: Travesia | null;
  /** Viajes pagados */
  viajes: number;
  /** Viajes jugados completos sin ninguna pieza, en total y seguidos */
  viajesSinNada: number;
  sinNadaSeguidos: number;
  /** Destinos a los que viajó (índices) */
  destinosViajados: number[];
  /** Días (de Buenos Aires) en que pagó un viaje, solo los últimos */
  diasDeViaje: number[];
  // --- Misiones, cofres y regreso ---
  misiones: Misiones;
  /** Materiales y recuerdos: no valen nada fuera del juego */
  sellos: number;
  barro: number;
  misionesHechas: number;
  semanalesHechas: number;
  /** Cofres ganados que todavía no abrió, y cuántos abrió (para validar) */
  cofres: Cofre[];
  cofresAbiertos: number;
  /** Último día (de Buenos Aires) en que vino, y de la última vuelta premiada */
  visita: number;
  ultimoRegreso: number;
  regresos: number;
  /** No mostrar avisos de misiones ni el saludo al volver */
  sinAvisos: boolean;
  // --- Minijuegos ---
  /** Días (de Buenos Aires) con oro en cada juego, y oros en total */
  oros: Partial<Record<Juego, number[]>>;
  oroTotal: number;
  /** Último día en que jugó un evento sensible: ese día no hay minijuegos */
  sensibleDia: number;
  // --- ¿Sube o baja? ---
  /** Pronósticos esperando su resultado */
  pronosticos: Pronostico[];
  /** Fecha del valor sobre el que se hizo el último pronóstico (una por día válido) */
  ultimoPronostico: string;
  aciertos: number;
  /** También guarda las historias sin azar, que no cuentan para logros. */
  paginasJugadas: string[];
  paginasLeidas: string[];
  /** Leídas sin hora confirmada: siguen valiendo como nuevas para la misión */
  paginasSinCobrar: string[];
  sinMate: boolean;
  /** Nivel del nido, de 0 (sin nido) a 6 */
  nido: number;
  mateDia: number;
  /** Avisos al celular que pidió en este dispositivo; vacío: apagados */
  avisos: TipoAviso[];
  /** Ya se le ofrecieron los avisos (una sola vez) */
  avisosOfrecidos: boolean;
  /** Efemérides ya mostradas, «id-año»: una vez por fiesta y por año */
  efemerideVista: string[];
  /** Último día (número) en que se mostró el mensaje de una fecha sensible */
  efemerideSensible: number;
  /** Última frase dicha en cada momento, para no repetirla */
  dichas: Record<string, string>;
  /** Copia anónima en la nube. No viaja dentro de la propia copia. */
  respaldo: {
    codigo: string | null;
    rev: number;
    /** Resumen de lo último subido */
    huella: string;
    /** La persona borró su copia: no se vuelve a crear sola */
    apagado: boolean;
    /** Resúmenes enviados sin respuesta: la copia puede ser una de estas */
    enviadas: string[];
    /** Código de la partida que había antes de cargar otra */
    anterior: string | null;
  };
}

export const nuevo = (): Estado => ({
  v: 1,
  casa: "oficial",
  personalidad: "optimista",
  tutorial: false,
  checkpoint: null,
  ultimo: 0,
  pendiente: null,
  vistos: [],
  jugados: 0,
  acumulados: 0,
  accesorios: [],
  ropa: {},
  conjuntos: [null, null, null],
  principal: null,
  historias: [],
  siglos: [],
  casas: [],
  racha: null,
  monedas: 0,
  porCobrar: 0,
  bienvenida: false,
  hoy: null,
  ayer: null,
  logros: [],
  marcas: [],
  tramos: [],
  caminado: 0,
  hitos: [],
  cines: [],
  canjes: 0,
  dias: 0,
  voces: {},
  leidas: {},
  sinSuerte: 0,
  toques: 0,
  travesia: null,
  viajes: 0,
  viajesSinNada: 0,
  sinNadaSeguidos: 0,
  destinosViajados: [],
  diasDeViaje: [],
  misiones: sinMisiones(),
  sellos: 0,
  barro: 0,
  misionesHechas: 0,
  semanalesHechas: 0,
  cofres: [],
  cofresAbiertos: 0,
  visita: 0,
  ultimoRegreso: 0,
  regresos: 0,
  sinAvisos: false,
  oros: {},
  oroTotal: 0,
  sensibleDia: -1,
  pronosticos: [],
  ultimoPronostico: "",
  aciertos: 0,
  paginasJugadas: [],
  paginasLeidas: [],
  paginasSinCobrar: [],
  sinMate: false,
  nido: 0,
  mateDia: -1,
  avisos: [],
  avisosOfrecidos: false,
  efemerideVista: [],
  efemerideSensible: -1,
  dichas: {},
  respaldo: {
    codigo: null,
    rev: 0,
    huella: "",
    apagado: false,
    enviadas: [],
    anterior: null,
  },
});

const objeto = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
const numero = (v: unknown, si: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : si;
/**
 * Pronósticos válidos y sin repetir: casa conocida, fecha de calendario,
 * precio positivo, y un solo pronóstico por fecha publicada.
 */
export function sanearPronosticos(v: unknown): Pronostico[] {
  const vistas = new Set<string>();
  const lista: Pronostico[] = [];
  for (const crudo of Array.isArray(v) ? v : []) {
    const p = objeto(crudo);
    if (
      typeof p.casa !== "string" ||
      !(CASAS_MANGO as readonly string[]).includes(p.casa) ||
      !esFecha(p.fecha) ||
      typeof p.venta !== "number" ||
      !Number.isFinite(p.venta) ||
      p.venta <= 0 ||
      (p.eleccion !== "sube" && p.eleccion !== "baja") ||
      vistas.has(p.fecha)
    )
      continue;
    vistas.add(p.fecha);
    lista.push({
      casa: p.casa as CasaMango,
      fecha: p.fecha,
      venta: p.venta,
      eleccion: p.eleccion,
    });
  }
  return lista.slice(-MAXIMO_PENDIENTES);
}

const cadena = (v: unknown, si: string) => (typeof v === "string" ? v : si);
const casa = (v: unknown): CasaMango =>
  CASAS_MANGO.find((c) => c === v) ?? "oficial";

const textos = (v: unknown) =>
  Array.isArray(v)
    ? [...new Set(v.filter((a): a is string => typeof a === "string"))]
    : [];

/** Fichas cuyo id cambió: una partida vieja las sigue leyendo con el id nuevo */
const RENOMBRADAS: Record<string, string> = { "UCR-1892": "UCR-1891" };
const idActual = (id: string) =>
  Object.hasOwn(RENOMBRADAS, id) ? RENOMBRADAS[id] : id;
const idsActuales = (v: unknown) => [...new Set(textos(v).map(idActual))];

/** Índices de `DESTINOS` (travesia.ts; un test los mantiene iguales) */
const DESTINOS_VALIDOS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Una pieza propia por espacio; lo demás se descarta */
const ropa = (v: unknown, propias: string[]): Ropa => {
  const d = objeto(v);
  return Object.fromEntries(
    ESPACIOS.flatMap((e) =>
      propias.includes(d[e] as string) ? [[e, d[e] as string]] : [],
    ),
  );
};

const delDia = (v: unknown): Estado["hoy"] => {
  const h = objeto(v);
  if (typeof h.dia !== "number") return null;
  return {
    dia: h.dia,
    ganado: numero(h.ganado, 0),
    jugados: numero(h.jugados, 0),
    acumulados: numero(h.acumulados, 0),
    partidas: numero(h.partidas, 0),
    minijuego: numero(h.minijuego, 0),
    bonoJuego: h.bonoJuego === true,
    fuentes: Object.fromEntries(
      Object.entries(objeto(h.fuentes)).filter(
        ([, n]) => typeof n === "number",
      ),
    ),
  };
};

const numeros = (v: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(objeto(v)).filter(
      (par): par is [string, number] =>
        typeof par[1] === "number" && Number.isInteger(par[1]) && par[1] >= 0,
    ),
  );

const ID_CORTO = /^[a-z0-9]{1,6}$/;

/** Las misiones de hoy y de la semana, solo con ids y números */
function misiones(v: unknown): Misiones {
  const m = objeto(v);
  const vacia = sinMisiones();
  const dia = typeof m.dia === "number" ? m.dia : -1;
  const semana = typeof m.semana === "number" ? m.semana : -1;
  const s = objeto(m.semanal);
  return {
    dia,
    diarias: (Array.isArray(m.diarias) ? m.diarias : [])
      .map(objeto)
      .filter((d) => typeof d.id === "string" && ID_CORTO.test(d.id))
      .slice(0, 3)
      .map((d) => ({
        id: d.id as string,
        hecha: d.hecha === true,
        n: numero(d.n, 0),
        base:
          typeof d.base === "string" && /^[A-Za-z0-9-]{1,24}$/.test(d.base)
            ? d.base
            : "",
      })),
    cambio: m.cambio === true,
    semana,
    semanal:
      typeof s.id === "string" && ID_CORTO.test(s.id)
        ? {
            id: s.id,
            hecha: s.hecha === true,
            marcas: (Array.isArray(s.marcas) ? s.marcas : [])
              .filter((n): n is number => Number.isInteger(n))
              .slice(0, 10),
          }
        : vacia.semanal,
  };
}

/** El viaje en curso, solo si está entero y es coherente */
function travesia(v: unknown): Travesia | null {
  const t = objeto(v);
  const lista = (x: unknown) => (Array.isArray(x) ? x : []);
  const eventos = lista(t.eventos);
  const anios = lista(t.anios);
  const piezas = lista(t.piezas);
  if (
    !DESTINOS_VALIDOS.includes(t.destino as number) ||
    eventos.length !== 2 ||
    anios.length !== 2 ||
    piezas.length !== 2 ||
    !eventos.every((x) => typeof x === "string") ||
    !anios.every((x) => Number.isInteger(x)) ||
    !piezas.every((x) => x === null || typeof x === "string") ||
    typeof t.inicio !== "number"
  )
    return null;
  return {
    destino: t.destino as number,
    anios: anios as number[],
    eventos: eventos as string[],
    piezas: piezas as (string | null)[],
    paso: Math.min(2, numero(t.paso, 0)),
    red: t.red === true,
    inicio: t.inicio,
    saldo: numero(t.saldo, 0),
    ganado: numero(t.ganado, 0),
  };
}

/** Lee campo por campo: una copia rota o vieja no rompe el juego. */
export function interpretar(crudo: string | null): Estado {
  let d: Record<string, unknown>;
  try {
    d = objeto(JSON.parse(crudo ?? "null"));
  } catch {
    return nuevo();
  }
  if (d.v !== 1) return nuevo();
  const base = nuevo();
  const cp = objeto(d.checkpoint);
  const p = objeto(d.pendiente);
  const accesorios = textos(d.accesorios);
  const r = objeto(d.racha);
  const principal = objeto(d.principal);
  // Antes solo había sombreros, en un campo suelto
  const puesta = ropa(
    d.ropa ?? (d.puesto ? { cabeza: d.puesto } : {}),
    accesorios,
  );
  const copia = objeto(d.respaldo);
  return {
    v: 1,
    casa: casa(d.casa),
    personalidad: cadena(d.personalidad, base.personalidad),
    tutorial: d.tutorial === true,
    checkpoint:
      typeof cp.anio === "number" && typeof cp.venta === "number"
        ? {
            casa: casa(cp.casa),
            venta: cp.venta,
            anio: cp.anio,
            momento: numero(cp.momento, 0),
          }
        : null,
    ultimo: numero(d.ultimo, 0),
    pendiente:
      typeof p.id === "string"
        ? { id: idActual(p.id), anio: numero(p.anio, 0) }
        : null,
    vistos: Array.isArray(d.vistos)
      ? d.vistos
          .map(objeto)
          .filter((v) => typeof v.id === "string" && typeof v.t === "number")
          .map((v) => ({ id: idActual(v.id as string), t: v.t as number }))
          .slice(-200)
      : [],
    jugados: numero(d.jugados, 0),
    acumulados: numero(d.acumulados, 0),
    accesorios,
    ropa: puesta,
    conjuntos: [0, 1, 2].map((i) => {
      const c = ropa(
        (Array.isArray(d.conjuntos) ? d.conjuntos : [])[i],
        accesorios,
      );
      return Object.keys(c).length ? c : null;
    }),
    principal:
      typeof principal.dia === "number"
        ? { casa: casa(principal.casa), dia: principal.dia }
        : null,
    historias: idsActuales(d.historias),
    siglos: Array.isArray(d.siglos)
      ? d.siglos.filter((s): s is number => typeof s === "number")
      : [],
    casas: textos(d.casas).filter((c): c is CasaMango =>
      (CASAS_MANGO as readonly string[]).includes(c),
    ),
    racha:
      typeof r.dia === "number" && typeof r.dias === "number"
        ? {
            dia: r.dia,
            dias: r.dias,
            paso: numero(r.paso, 1),
            mejor: numero(r.mejor, r.dias),
          }
        : null,
    monedas: Math.min(numero(d.monedas, 0), ECONOMIA.saldoMaximo),
    porCobrar: numero(d.porCobrar, 0),
    bienvenida: d.bienvenida === true,
    hoy: delDia(d.hoy),
    ayer: delDia(d.ayer),
    logros: textos(d.logros),
    marcas: textos(d.marcas),
    tramos: Array.isArray(d.tramos)
      ? [...new Set(d.tramos)].filter((t): t is number =>
          DESTINOS_VALIDOS.includes(t as number),
        )
      : [],
    caminado: numero(d.caminado, 0),
    hitos: textos(d.hitos),
    cines: [
      ...new Set(textos(d.cines).filter((v) => /^[A-Za-z0-9-]{1,32}$/.test(v))),
    ].slice(-300),
    canjes: numero(d.canjes, 0),
    // Antes no se contaban: la mejor racha es lo mínimo que se jugó
    dias: numero(d.dias, numero(r.mejor, numero(r.dias, 0))),
    voces: numeros(d.voces),
    leidas: numeros(d.leidas),
    sinSuerte: numero(d.sinSuerte, 0),
    toques: numero(d.toques, 0),
    travesia: travesia(d.travesia),
    viajes: numero(d.viajes, 0),
    viajesSinNada: numero(d.viajesSinNada, 0),
    sinNadaSeguidos: numero(d.sinNadaSeguidos, 0),
    destinosViajados: Array.isArray(d.destinosViajados)
      ? [...new Set(d.destinosViajados)].filter((t): t is number =>
          DESTINOS_VALIDOS.includes(t as number),
        )
      : [],
    diasDeViaje: Array.isArray(d.diasDeViaje)
      ? d.diasDeViaje
          .filter((n): n is number => Number.isInteger(n) && n >= 0)
          .slice(-10)
      : [],
    misiones: misiones(d.misiones),
    sellos: numero(d.sellos, 0),
    barro: numero(d.barro, 0),
    misionesHechas: numero(d.misionesHechas, 0),
    semanalesHechas: numero(d.semanalesHechas, 0),
    cofres: (Array.isArray(d.cofres) ? d.cofres : [])
      .filter((c): c is Cofre => c === "semanal" || c === "regreso")
      .slice(0, 100),
    cofresAbiertos: numero(d.cofresAbiertos, 0),
    visita: numero(d.visita, 0),
    ultimoRegreso: numero(d.ultimoRegreso, 0),
    regresos: numero(d.regresos, 0),
    sinAvisos: d.sinAvisos === true,
    paginasJugadas: [...new Set(idsActuales(d.paginasJugadas))].slice(-300),
    paginasLeidas: [...new Set(idsActuales(d.paginasLeidas))].slice(-300),
    paginasSinCobrar: [...new Set(idsActuales(d.paginasSinCobrar))].slice(-300),
    sinMate: d.sinMate === true,
    nido:
      typeof d.nido === "number" && Number.isInteger(d.nido)
        ? Math.min(6, Math.max(0, d.nido))
        : 0,
    mateDia:
      typeof d.mateDia === "number" &&
      Number.isSafeInteger(d.mateDia) &&
      d.mateDia >= 0
        ? d.mateDia
        : -1,
    avisos: sonTipos(d.avisos),
    avisosOfrecidos: d.avisosOfrecidos === true,
    efemerideVista: [
      ...new Set(
        textos(d.efemerideVista).filter((v) => /^[a-z0-9-]{1,32}$/.test(v)),
      ),
    ].slice(-16),
    efemerideSensible:
      typeof d.efemerideSensible === "number" &&
      Number.isSafeInteger(d.efemerideSensible) &&
      d.efemerideSensible >= 0
        ? d.efemerideSensible
        : -1,
    oros: Object.fromEntries(
      JUEGOS.map((j) => [
        j,
        (Array.isArray(objeto(d.oros)[j])
          ? (objeto(d.oros)[j] as unknown[])
          : []
        )
          .filter((n): n is number => Number.isInteger(n) && (n as number) >= 0)
          .slice(-30),
      ]).filter(([, dias]) => (dias as number[]).length),
    ),
    oroTotal: numero(d.oroTotal, 0),
    sensibleDia: typeof d.sensibleDia === "number" ? d.sensibleDia : -1,
    pronosticos: sanearPronosticos(d.pronosticos),
    ultimoPronostico: esFecha(d.ultimoPronostico) ? d.ultimoPronostico : "",
    aciertos: Number.isInteger(d.aciertos) ? numero(d.aciertos, 0) : 0,
    respaldo: {
      codigo: normalizarCodigo(copia.codigo),
      rev: numero(copia.rev, 0),
      huella: cadena(copia.huella, ""),
      apagado: copia.apagado === true,
      enviadas: textos(copia.enviadas).slice(0, 5),
      anterior: normalizarCodigo(copia.anterior),
    },
    dichas: Object.fromEntries(
      Object.entries(objeto(d.dichas)).filter(
        (par): par is [string, string] => typeof par[1] === "string",
      ),
    ),
  };
}

/**
 * Cada cambio relee lo guardado antes de escribir, así dos pestañas no se
 * pisan. Si no hay `localStorage` (modo privado), queda en memoria.
 */
export function crearAlmacen(
  almacen: () => Pick<Storage, "getItem" | "setItem"> = () => localStorage,
) {
  let memoria = nuevo();
  let persiste = true;
  const leer = (): Estado => {
    try {
      if (persiste) memoria = interpretar(almacen().getItem(CLAVE));
    } catch {
      persiste = false;
    }
    return memoria;
  };
  return {
    leer,
    /**
     * Lee, cambia y guarda. Si entre la lectura y la escritura otra pestaña
     * guardó algo, se vuelve a empezar con lo nuevo: así dos pestañas que
     * cambian cosas distintas a la vez no se pisan.
     */
    cambiar<T>(cambio: (estado: Estado) => T): T {
      for (let intento = 0; ; intento++) {
        let antes: string | null = null;
        try {
          if (persiste) antes = almacen().getItem(CLAVE);
        } catch {
          persiste = false;
        }
        const estado = leer();
        const resultado = cambio(estado);
        try {
          // Todo lo lento (armar el texto) va antes: entre comprobar y escribir
          // quedan dos llamadas seguidas, sin nada en el medio
          const texto = JSON.stringify(estado);
          const guardado = almacen();
          if (persiste && intento < 4 && guardado.getItem(CLAVE) !== antes)
            continue;
          guardado.setItem(CLAVE, texto);
        } catch {
          persiste = false;
        }
        return resultado;
      }
    },
    persiste: () => persiste,
  };
}
