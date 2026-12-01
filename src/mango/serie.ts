/**
 * Serie de una cotización para ¿Sube o baja?, en el servidor: ArgentinaDatos
 * devuelve todo el historial (cientos de KB), acá se recorta a los días con
 * valor nuevo. Se guarda un minuto en la instancia; si la fuente falla, no se
 * inventa nada.
 */
import { limite } from "@/lib/cotizaciones";
import { CASAS_MANGO, type CasaMango } from "./guardado";
import { diasConValorNuevo, type Dia } from "./subebaja";

const UN_MINUTO = 60_000;
const guardado = new Map<CasaMango, { dias: Dia[]; cuando: number }>();

export const esCasaMango = (v: unknown): v is CasaMango =>
  (CASAS_MANGO as readonly string[]).includes(String(v));

/**
 * Devuelve null si la fuente no responde y no hay nada guardado. Con `fresca`
 * (la confirmación antes de registrar un pronóstico) siempre consulta la
 * fuente y, si falla, devuelve null: nunca una copia guardada.
 */
export async function obtenerSerie(
  casa: CasaMango,
  pedir: typeof fetch = fetch,
  ahora = Date.now(),
  fresca = false,
): Promise<Dia[] | null> {
  const previo = guardado.get(casa);
  if (!fresca && previo && ahora - previo.cuando < UN_MINUTO)
    return previo.dias;
  try {
    const res = await pedir(
      `https://api.argentinadatos.com/v1/cotizaciones/dolares/${casa}`,
      { signal: limite(5000) },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const dias = diasConValorNuevo(await res.json());
    if (!dias.length) throw new Error("serie vacía");
    guardado.set(casa, { dias, cuando: ahora });
    return dias;
  } catch (error) {
    console.warn(`Serie de ${casa}: falló ArgentinaDatos`, error);
    return fresca ? null : (previo?.dias ?? null);
  }
}
