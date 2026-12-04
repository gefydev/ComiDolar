/**
 * Atajos para revisar el juego (`?anio=1652&turno=20&evento=1813-01`): solo en
 * local y en las vistas previas. Los decide el build, no el host: el deploy de
 * Production también responde en alias `*.vercel.app`, y ahí no existen.
 */
const HOSTS_DE_PRUEBA =
  /^(localhost|127\.0\.0\.1)$|\.(trycloudflare\.com|vercel\.app)$/;

/** ¿Este build lleva los atajos? Nunca el de Production ni el de lanzamiento */
export const atajosHabilitados = (env: Record<string, string | undefined>) =>
  env.VERCEL_ENV !== "production" && env.MANGO_HABILITADO !== "lanzamiento";

export function parametrosDePrueba(
  hostname: string,
  busqueda: string,
  /** Lo que decidió el build (`atajosHabilitados`); sin esto, nada */
  habilitado: boolean | undefined,
) {
  return habilitado && HOSTS_DE_PRUEBA.test(hostname)
    ? new URLSearchParams(busqueda)
    : new URLSearchParams();
}

/** Año de una historia por su id («1813-01» → 1813); null si no lo trae */
export function anioDeId(id: string) {
  const anio = /^(\d{4})-/.exec(id)?.[1];
  return anio ? Number(anio) : null;
}
