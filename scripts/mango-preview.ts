/**
 * Preview local del build con el respaldo en memoria (sin Upstash):
 * `bun run build && bun scripts/mango-preview.ts [puerto] [carpeta]`
 */
import { almacenEnMemoria } from "../src/mango/respaldo/almacen";
import { atender } from "../src/mango/respaldo/servidor";

const puerto = Number(Bun.argv[2] ?? 4321);
const raiz = Bun.argv[3] ?? ".vercel/output/static";
const config = {
  almacen: almacenEnMemoria(),
  sal: "preview",
  secreto: "preview",
  prefijo: "mango-prueba",
};

Bun.serve({
  hostname: "127.0.0.1",
  port: puerto,
  async fetch(pedido) {
    const ruta = new URL(pedido.url).pathname;
    if (ruta.startsWith("/api/mango/"))
      return atender(ruta.slice("/api/mango/".length), pedido, config);
    if (ruta.includes("..")) return new Response("", { status: 400 });
    const sinBarra = decodeURIComponent(ruta).replace(/\/+$/, "");
    for (const f of [`${raiz}${sinBarra}`, `${raiz}${sinBarra}/index.html`]) {
      const archivo = Bun.file(f);
      if (await archivo.exists())
        // El juego mira la hora del servidor, como en Vercel
        return new Response(archivo, {
          headers: { date: new Date().toUTCString() },
        });
    }
    return new Response("No encontrado", { status: 404 });
  },
});
console.info(
  `Mango con respaldo en memoria: http://127.0.0.1:${puerto}/mango/`,
);
