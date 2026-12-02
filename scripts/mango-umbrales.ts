/**
 * Mide las medallas de los minijuegos con jugadores simulados.
 * `bun scripts/mango-umbrales.ts [partidas]`
 */
import { UMBRALES, medallaDe } from "../src/mango/minijuegos";
import { PERFILES, medir } from "../src/mango/minijuegos/simulacion";

const N = Number(Bun.argv[2] ?? 2000);
const pct = (n: number) => `${((100 * n) / N).toFixed(0)} %`;
console.info(
  `Umbrales: ${JSON.stringify(UMBRALES)} · ${N} partidas por perfil\n`,
);
for (const [juego, reducido] of [
  ["lluvia", false],
  ["lluvia", true],
  ["memoria", false],
  ["nido", false],
  ["nido", true],
  ["vuelto", false],
  ["vuelto", true],
  ["vuelo", false],
  ["vuelo", true],
] as const) {
  console.info(`== ${juego}${reducido ? " (movimiento reducido)" : ""} ==`);
  for (const perfil of PERFILES) {
    const { valores, incompletas } = medir(perfil, juego, N, reducido);
    const cuenta = { oro: 0, plata: 0, bronce: 0, nada: incompletas };
    for (const v of valores) cuenta[medallaDe(juego, v, reducido)]++;
    const mediana = valores[Math.floor(valores.length / 2)];
    const p = (q: number) => valores[Math.floor(valores.length * q)];
    console.info(
      `${perfil.nombre.padEnd(12)} mediana ${mediana} (p10 ${p(0.1)}, p90 ${p(0.9)})` +
        `${incompletas ? ` · sin terminar ${pct(incompletas)}` : ""}` +
        ` | oro ${pct(cuenta.oro)} · plata ${pct(cuenta.plata)} · bronce ${pct(cuenta.bronce)} · nada ${pct(cuenta.nada)}`,
    );
  }
}
