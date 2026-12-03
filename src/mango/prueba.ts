/**
 * Atajos para revisar el juego (`?anio=1652&turno=20&evento=1813-01`): solo en
 * local y en las vistas previas. En el dominio real no existen.
 */
const HOSTS_DE_PRUEBA =
  /^(localhost|127\.0\.0\.1)$|\.(trycloudflare\.com|vercel\.app)$/;

export function parametrosDePrueba(hostname: string, busqueda: string) {
  return HOSTS_DE_PRUEBA.test(hostname)
    ? new URLSearchParams(busqueda)
    : new URLSearchParams();
}

/** Año de una historia por su id («1813-01» → 1813); null si no lo trae */
export function anioDeId(id: string) {
  const anio = /^(\d{4})-/.exec(id)?.[1];
  return anio ? Number(anio) : null;
}
