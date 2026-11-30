import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { juegoHabilitado } from "../src/mango/acceso";

describe("acceso a /mango antes del lanzamiento", () => {
  test("sin permiso no hay juego; un 1 no alcanza en producción", () => {
    expect(juegoHabilitado({})).toBe(false);
    expect(juegoHabilitado({ VERCEL_ENV: "preview" })).toBe(false);
    expect(juegoHabilitado({ VERCEL_ENV: "production" })).toBe(false);
    expect(
      juegoHabilitado({ VERCEL_ENV: "production", MANGO_HABILITADO: "1" }),
    ).toBe(false);
    expect(
      juegoHabilitado({ VERCEL_ENV: "preview", MANGO_HABILITADO: "1" }),
    ).toBe(true);
    expect(juegoHabilitado({ MANGO_HABILITADO: "1" })).toBe(true);
    expect(
      juegoHabilitado({
        VERCEL_ENV: "production",
        MANGO_HABILITADO: "lanzamiento",
      }),
    ).toBe(true);
  });

  test("la pantalla de espera no importa nada del juego ni anuncios", () => {
    const pagina = readFileSync("src/mango/paginas/proximamente.astro", "utf8");
    expect(pagina).not.toMatch(/from "@\/mango|anuncios|AdSlot|<script>/);
    expect(pagina).toContain('<meta name="robots" content="noindex" />');
  });
});
