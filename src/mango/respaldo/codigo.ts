/**
 * Código de respaldo: `MANGO-XXXX-XXXX`. Quien lo tiene accede a la partida,
 * así que su largo es la seguridad: 31^8 ≈ 850.000 millones de combinaciones.
 */
// Sin 0/O ni 1/I/L: se leen mal al copiarlos a mano
export const ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const LARGO = 8;

const formatear = (c: string) => `MANGO-${c.slice(0, 4)}-${c.slice(4)}`;

export function generarCodigo(
  bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n)),
) {
  // Se descartan los bytes que harían más probables las primeras letras
  const limite = 256 - (256 % ALFABETO.length);
  let c = "";
  while (c.length < LARGO)
    for (const b of bytes(LARGO))
      if (b < limite && c.length < LARGO) c += ALFABETO[b % ALFABETO.length];
  return formatear(c);
}

/** Acepta minúsculas, espacios y guiones de más o de menos. */
export function normalizarCodigo(entrada: unknown): string | null {
  if (typeof entrada !== "string" || entrada.length > 40) return null;
  let c = entrada.toUpperCase().replace(/[\s-]/g, "");
  if (c.length === LARGO + 5 && c.startsWith("MANGO")) c = c.slice(5);
  return c.length === LARGO && [...c].every((l) => ALFABETO.includes(l))
    ? formatear(c)
    : null;
}
