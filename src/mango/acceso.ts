/**
 * ¿El build incluye el juego? Sin permiso explícito, `/mango` es la pantalla de
 * "Próximamente" y el código del juego ni se compila.
 *
 * - Previews y local: `MANGO_HABILITADO=1`.
 * - Producción: hace falta `MANGO_HABILITADO=lanzamiento`, para que un "1"
 *   puesto en todos los entornos no lo publique sin querer.
 */
export function juegoHabilitado(env: Record<string, string | undefined>) {
  return env.VERCEL_ENV === "production"
    ? env.MANGO_HABILITADO === "lanzamiento"
    : env.MANGO_HABILITADO === "1" || env.MANGO_HABILITADO === "lanzamiento";
}
