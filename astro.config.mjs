/* global process */
import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";
import react from "@astrojs/react";
import mdx from "@astrojs/mdx";
import tailwindcss from "@tailwindcss/vite";
import { juegoHabilitado } from "./src/mango/acceso.ts";

// /mango no vive en src/pages: solo se compila la página que corresponde, así
// el juego no se sirve en producción antes del lanzamiento
const mango = {
  name: "mango",
  hooks: {
    "astro:config:setup": ({ injectRoute }) => {
      const habilitado = juegoHabilitado(process.env);
      injectRoute({
        pattern: "/mango",
        entrypoint: habilitado
          ? "./src/mango/paginas/juego.astro"
          : "./src/mango/paginas/proximamente.astro",
        prerender: true,
      });
      // Las historias de las épocas lejanas: solo existen con el juego abierto
      if (habilitado)
        injectRoute({
          pattern: "/mango/tramos/[decada].json",
          entrypoint: "./src/mango/paginas/tramo.json.ts",
          prerender: true,
        });
    },
  },
};

export default defineConfig({
  site: "https://comidolar.com.ar",
  integrations: [
    react({
      experimentalReactChildren: true,
    }),
    mdx(),
    mango,
  ],
  vite: {
    plugins: [tailwindcss()],
    cacheDir: "./.astro/vite_cache",
  },
  output: "static",
  // el CSS va en el HTML: no hay pedido que frene el primer pintado
  build: { inlineStylesheets: "always" },
  image: { endpoint: { entrypoint: "./src/lib/sin-imagenes.ts" } },
  // Solo las páginas con `prerender = false` (/ y /calculadora) pasan por ISR.
  // La API del respaldo de Mango nunca se cachea.
  adapter: vercel({ isr: { expiration: 60, exclude: [/^\/api\//] } }),
});
