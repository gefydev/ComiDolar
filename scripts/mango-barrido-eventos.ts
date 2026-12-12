/**
 * Barrido de `?evento=`: abre CADA ficha (la página, los tramos, los hitos de
 * año exacto, los «Mientras tanto» y las sensibles) desde una partida nueva a
 * 390×844, hace el tutorial y comprueba que la historia pedida se abre como
 * evento jugable y, si trae `escena`, que el rótulo del lugar es el de ese fondo.
 *
 *   MANGO_HABILITADO=1 bunx astro dev --port 4399 &
 *   bun scripts/mango-barrido-eventos.ts http://127.0.0.1:4399 [id1,id2]
 *
 * Hace falta Playwright (`PLAYWRIGHT_PATH` si no está en el proyecto). Sale con
 * código 1 si alguna ficha no se abre.
 */
import { createRequire } from "node:module";
import {
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";

const base = process.argv[2] ?? "http://127.0.0.1:4399";
const solo = process.argv[3]?.split(",");
const { chromium } = createRequire(
  process.env.PLAYWRIGHT_PATH ?? `${process.cwd()}/`,
)("playwright");

const datos = datosPublicos();
const lugares = new Map(datos.manifiesto.fondos.map((f) => [f.id, f.lugar]));
const fichas = [
  ...datos.eventos,
  ...idsDeTramos().flatMap((id) => contenidoDeTramo(id)!.eventos),
].filter((f) => !solo || solo.includes(f.id));

const navegador = await chromium.launch();
const fallas: { id: string; error: string }[] = [];
let cola = 0;

async function probar(ficha: (typeof fichas)[number]) {
  const ctx = await navegador.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const p = await ctx.newPage();
  try {
    await p.goto(`${base}/mango/?evento=${encodeURIComponent(ficha.id)}`, {
      waitUntil: "domcontentloaded",
    });
    const saltar = p.getByRole("button", { name: "Saltar" });
    await saltar.waitFor({ timeout: 15_000 }).catch(() => {});
    if (await saltar.count()) await saltar.click();
    const esperado = ficha.escena ? lugares.get(ficha.escena) : undefined;
    const rotulo = async () => (await p.locator("#m-lugar").innerText()).trim();
    if (ficha.cine) {
      // Con cinemática el evento arranca solo, sin botón: se salta al final
      await p
        .locator("#m-evento[open][data-cine]")
        .waitFor({ timeout: 15_000 });
      // Durante la cinemática la barra de la ciudad se oculta. Verificar
      // el lugar de la placa, que no depende de la duración del fundido.
      const lugar = (
        await p.locator("#m-evento .cine-l").textContent()
      )?.trim();
      if (esperado && lugar !== esperado)
        throw new Error(`lugar «${lugar}», esperaba «${esperado}»`);
      await p.keyboard.press("Escape");
      await p.locator("#m-evento.cine-final").waitFor({ timeout: 5_000 });
      const opciones = p.locator("#m-evento-opciones .opcion");
      if ((await opciones.count()) !== ficha.opciones.length)
        throw new Error("faltan opciones tras la cinemática");
      await opciones.first().waitFor({ state: "visible", timeout: 5_000 });
    } else {
      const ver = p.getByRole("button", { name: /Pasó algo|Ver evento/ });
      await ver.waitFor({ timeout: 10_000 });
      const lugar = await rotulo();
      if (esperado && lugar !== esperado)
        throw new Error(`lugar «${lugar}», esperaba «${esperado}»`);
      await ver.click();
      await p.locator("#m-evento[open]").waitFor({ timeout: 5_000 });
    }
    const titulo = (await p.locator("#m-evento-titulo").innerText()).trim();
    if (titulo !== ficha.titulo) throw new Error(`se abrió «${titulo}»`);
  } catch (e) {
    fallas.push({
      id: ficha.id,
      error: String((e as Error).message).split("\n")[0],
    });
  }
  await ctx.close();
}

await Promise.all(
  Array.from({ length: 10 }, async () => {
    while (cola < fichas.length) await probar(fichas[cola++]);
  }),
);
await navegador.close();
console.info(`${fichas.length} fichas, ${fallas.length} fallan`);
for (const f of fallas) console.info(`  ${f.id}: ${f.error}`);
process.exit(fallas.length ? 1 : 0);
