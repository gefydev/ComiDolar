/** Qué lugar ocupa cada frase dentro de su personalidad (para el logro). */
import { MOMENTOS, type Frases, type Momento } from "./tipos";

export const cuantasFrases = (f: Frases) =>
  MOMENTOS.reduce((n, m) => n + f[m].length, 0);

export function bitDeFrase(
  f: Frases | undefined,
  momento: Momento,
  frase: string,
) {
  const i = f?.[momento].indexOf(frase) ?? -1;
  if (i < 0) return null;
  const antes = MOMENTOS.slice(0, MOMENTOS.indexOf(momento));
  return antes.reduce((n, m) => n + f![m].length, i);
}
