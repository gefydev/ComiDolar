/**
 * Ropero, canje, vidriera y cotización principal (economia-v3.md §1, §3.4 y
 * §3 ter). Funciones puras: el reloj entra por parámetro.
 */
import { diaDe } from "./economia";
import type { CasaMango, Estado } from "./guardado";
import type { Accesorio } from "./tipos";

export const ESPACIOS = [
  "cabeza",
  "cuello",
  "cuerpo",
  "ala",
  "espalda",
  "pies",
  "efecto",
  "fondo",
] as const;
export type Espacio = (typeof ESPACIOS)[number];
export type Ropa = Partial<Record<Espacio, string>>;

export const NOMBRES_ESPACIO: Record<Espacio, string> = {
  cabeza: "Cabeza",
  cuello: "Cuello",
  cuerpo: "Cuerpo",
  ala: "Ala",
  espalda: "Espalda",
  pies: "Pies",
  efecto: "Efecto",
  fondo: "Fondo",
};

export const CONJUNTOS = 3;
export const DIAS_PRINCIPAL = 7;
export const EN_VIDRIERA = 4;

// --- Ropa ---
/** Pone la pieza en su espacio; si ya estaba puesta, la saca. */
export function usar(estado: Estado, pieza: Accesorio) {
  if (!estado.accesorios.includes(pieza.id)) return false;
  if (estado.ropa[pieza.espacio] === pieza.id)
    delete estado.ropa[pieza.espacio];
  else estado.ropa[pieza.espacio] = pieza.id;
  return true;
}

/** Suma una pieza; si su espacio está libre, queda puesta. */
export function sumar(estado: Estado, pieza: Accesorio) {
  if (estado.accesorios.includes(pieza.id)) return false;
  estado.accesorios.push(pieza.id);
  estado.ropa[pieza.espacio] ??= pieza.id;
  return true;
}

export function guardarConjunto(estado: Estado, lugar: number) {
  if (lugar < 0 || lugar >= CONJUNTOS) return false;
  if (!Object.keys(estado.ropa).length) return false;
  estado.conjuntos[lugar] = { ...estado.ropa };
  return true;
}

export function usarConjunto(estado: Estado, lugar: number) {
  const conjunto = estado.conjuntos[lugar];
  if (!conjunto) return false;
  estado.ropa = { ...conjunto };
  return true;
}

// --- Canje ---
export type Canje = "ok" | "ya-es-tuya" | "no-se-canjea" | "faltan-monedas";

export function puedeCanjear(estado: Estado, pieza: Accesorio): Canje {
  if (estado.accesorios.includes(pieza.id)) return "ya-es-tuya";
  if (pieza.precio === null) return "no-se-canjea";
  return estado.monedas < pieza.precio ? "faltan-monedas" : "ok";
}

/** Gastar no devuelve lugar en el tope del día: solo baja el saldo. */
export function canjear(estado: Estado, pieza: Accesorio): Canje {
  const resultado = puedeCanjear(estado, pieza);
  if (resultado !== "ok") return resultado;
  estado.monedas -= pieza.precio!;
  estado.canjes += 1;
  sumar(estado, pieza);
  return resultado;
}

// --- Piezas que dan las historias ---
export const enDestino = (pieza: Accesorio, anio: number) =>
  !!pieza.destino && anio >= pieza.destino[0] && anio <= pieza.destino[1];

/**
 * La primera pieza que falte de las de esta historia. Solo con la cotización
 * principal: mirar otras paga monedas, pero no da piezas.
 */
export function piezaDeHistoria(
  estado: Estado,
  evento: string,
  anio: number,
  accesorios: Accesorio[],
) {
  if (estado.principal && estado.principal.casa !== estado.casa) return null;
  return (
    accesorios.find(
      (a) =>
        a.evento === evento &&
        enDestino(a, anio) &&
        !estado.accesorios.includes(a.id),
    ) ?? null
  );
}

// --- Cotización principal ---
/** Días que faltan para poder cambiarla; 0: se puede */
export function esperaPrincipal(estado: Estado, ahora: number) {
  if (!estado.principal) return 0;
  const pasados = diaDe(ahora) - estado.principal.dia;
  return Math.max(0, DIAS_PRINCIPAL - Math.max(0, pasados));
}

export function cambiarPrincipal(
  estado: Estado,
  casa: CasaMango,
  ahora: number,
) {
  if (estado.principal?.casa === casa) return false;
  if (esperaPrincipal(estado, ahora) > 0) return false;
  estado.principal = { casa, dia: diaDe(ahora) };
  return true;
}

// --- Vidriera ---
/** Semana de lunes a domingo, en días de Buenos Aires */
export const semanaDe = (ahora: number) => Math.floor((diaDe(ahora) + 3) / 7);

/** Número entre 0 y 2³² a partir de un texto (FNV-1a) */
export function mezcla(texto: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++)
    h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193) >>> 0;
  // FNV deja parecidos los textos parecidos: se revuelven los bits
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Cuatro piezas "fuera de tiempo" (de otra época que la tuya), las mismas toda
 * la semana para todos. Mismo precio; ninguna desaparece del canje.
 */
export function vidriera(
  accesorios: Accesorio[],
  ahora: number,
  anio: number | null,
) {
  const semana = semanaDe(ahora);
  return accesorios
    .filter((a) => a.precio !== null && !(anio !== null && enDestino(a, anio)))
    .map((a) => ({ a, orden: mezcla(`${semana}:${a.id}`) }))
    .sort((x, y) => x.orden - y.orden)
    .slice(0, EN_VIDRIERA)
    .map((x) => x.a);
}
