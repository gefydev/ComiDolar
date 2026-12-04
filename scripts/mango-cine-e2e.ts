/**
 * Cinemáticas de eventos, de punta a punta (390×844, partida nueva):
 * la completa sale sola la primera vez y la corta después, se salta con clic,
 * Esc, Enter, Espacio y «Saltar» sin resolver el evento, el movimiento reducido
 * va directo al final y un evento común sigue con «¡Pasó algo! Ver».
 *
 *   MANGO_HABILITADO=1 bunx astro dev --port 4401 &
 *   bun scripts/mango-cine-e2e.ts http://127.0.0.1:4401
 *
 * Hace falta Playwright (`PLAYWRIGHT_PATH` si no está en el proyecto).
 */
import { createRequire } from "node:module";

const base = process.argv[2] ?? "http://127.0.0.1:4401";
const { chromium } = createRequire(
  process.env.PLAYWRIGHT_PATH ?? `${process.cwd()}/`,
)("playwright");
const navegador = await chromium.launch();
const fallas: string[] = [];
const comprobar = (ok: boolean, que: string) => {
  console.info(`${ok ? "ok  " : "FALLA"} ${que}`);
  if (!ok) fallas.push(que);
};

async function contexto(reducido = false) {
  const ctx = await navegador.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: reducido ? "reduce" : "no-preference",
  });
  return { ctx, p: await ctx.newPage() };
}
type Pagina = Awaited<ReturnType<typeof contexto>>["p"];

async function abrir(p: Pagina, id: string) {
  await p.goto(`${base}/mango/?evento=${id}`, {
    waitUntil: "domcontentloaded",
  });
  const saltar = p.getByRole("button", { name: "Saltar" });
  await saltar.waitFor({ timeout: 15_000 }).catch(() => {});
  if (await saltar.count()) await saltar.first().click();
}
const guardado = (p: Pagina) =>
  p.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => /mango/i.test(x));
    return JSON.parse(localStorage.getItem(k ?? "") ?? "{}");
  });
const version = (p: Pagina) =>
  p.locator("#m-evento").getAttribute("data-version");

// 1. Primera vez: completa, sola; queda anotada
{
  const { ctx, p } = await contexto();
  await abrir(p, "AM-FRED");
  await p.locator("#m-evento[open][data-cine]").waitFor({ timeout: 15_000 });
  comprobar(
    (await version(p)) === "completa",
    "AM-FRED: primera vez, completa",
  );
  comprobar(
    (await p.getByRole("button", { name: /Pasó algo/ }).count()) === 0 ||
      !(await p.getByRole("button", { name: /Pasó algo/ }).isVisible()),
    "AM-FRED: arranca sola, sin «¡Pasó algo! Ver»",
  );
  comprobar(
    !(await p.locator("#m-evento.cine-final").count()),
    "AM-FRED: al principio no están las opciones",
  );
  await p.locator("#m-evento.cine-final").waitFor({ timeout: 20_000 });
  comprobar(true, "AM-FRED: llega sola a las opciones (≈10 s)");
  comprobar(
    ((await guardado(p)).cines ?? []).includes("AM-FRED"),
    "AM-FRED: queda como vista en el guardado",
  );
  // 2. Segunda vez (mismo navegador): corta
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator("#m-evento[open][data-cine]").waitFor({ timeout: 15_000 });
  comprobar((await version(p)) === "corta", "AM-FRED: segunda vez, corta");
  await p.locator("#m-evento.cine-final").waitFor({ timeout: 6_000 });
  comprobar(true, "AM-FRED: la corta llega a las opciones en menos de 6 s");
  await ctx.close();
}

// 3. Saltar: clic, Esc, Enter, Espacio y botón; el evento no se resuelve
for (const como of ["clic", "Escape", "Enter", "Space", "boton"]) {
  const { ctx, p } = await contexto();
  await abrir(p, "AM-TAMBO");
  await p.locator("#m-evento[open][data-cine]").waitFor({ timeout: 15_000 });
  await p.waitForTimeout(1_200);
  const antes = (await guardado(p)).monedas;
  if (como === "clic") await p.mouse.click(200, 400);
  else if (como === "boton") await p.locator("#m-cine-saltar").click();
  else await p.keyboard.press(como === "Space" ? " " : como);
  await p.locator("#m-evento.cine-final").waitFor({ timeout: 3_000 });
  const opciones = await p.locator("#m-evento-opciones .opcion").count();
  const e = await guardado(p);
  comprobar(
    opciones === 3 && e.monedas === antes && !!e.pendiente,
    `saltar con ${como}: va al final, con las 3 opciones y sin resolver`,
  );
  comprobar(
    await p.locator("#m-evento").evaluate((d: HTMLDialogElement) => d.open),
    `saltar con ${como}: el diálogo sigue abierto`,
  );
  await ctx.close();
}

// 4. Movimiento reducido: sin barras, al final de una
{
  const { ctx, p } = await contexto(true);
  await abrir(p, "AM-FRED");
  await p.locator("#m-evento.cine-final").waitFor({ timeout: 4_000 });
  const barras = await p
    .locator(".cine-barra")
    .first()
    .evaluate((e: HTMLElement) => getComputedStyle(e).display);
  comprobar(barras === "none", "movimiento reducido: sin barras");
  comprobar(
    (await p.locator("#m-evento-intro .cine-parte").count()) === 2,
    "movimiento reducido: texto completo de una vez",
  );
  await ctx.close();
}

// 5. Un evento común sigue con el botón
{
  const { ctx, p } = await contexto();
  await abrir(p, "1810-01");
  const ver = p.getByRole("button", { name: /Pasó algo/ });
  await ver.waitFor({ timeout: 10_000 });
  await p.waitForTimeout(1_500);
  comprobar(
    !(await p.locator("#m-evento[open]").count()),
    "evento común: no arranca solo",
  );
  await ver.click();
  await p.locator("#m-evento[open]").waitFor({ timeout: 5_000 });
  comprobar(
    (await p.locator("#m-evento").getAttribute("data-cine")) === null,
    "evento común: diálogo de siempre",
  );
  await ctx.close();
}

await navegador.close();
console.info(fallas.length ? `${fallas.length} fallan` : "todo bien");
process.exit(fallas.length ? 1 : 0);
