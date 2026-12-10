import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { datosPublicos } from "../src/mango/datos";
import { diaDe } from "../src/mango/economia";
import { interpretar, nuevo } from "../src/mango/guardado";
import { animoDe, cebarMate, paginasJugadas } from "../src/mango/libreta";
import { jugar } from "../src/mango/logica";
import { asegurar, quitarMate, registrar } from "../src/mango/misiones";
import { huella, limpiar } from "../src/mango/respaldo/partida";
import { semanaDe } from "../src/mango/ropero";

const ahora = Date.UTC(2026, 11, 1, 12);
const datos = datosPublicos();

describe("libreta de viaje", () => {
  test("cada historia disponible tiene una página o un alias al mismo original", () => {
    expect(datos.libreta.alias).toEqual({
      C4: "1650-C",
      C5: "1650-J",
      C15: "1650-J",
      "UCR-1892": "UCR-1891",
    });
    const paginas = new Map(datos.libreta.paginas.map((p) => [p.id, p]));
    for (const e of datos.eventos) {
      const p = paginas.get(datos.libreta.alias[e.id] ?? e.id);
      expect(p).toBeDefined();
      expect(existsSync(`public/mango/libreta/${p!.dibujo}`)).toBe(true);
      expect(p!.fuentes.length).toBeGreaterThan(0);
      if (e.sensible || e.sinAzar)
        expect(p!.dibujo).toBe("dibujos/cat-sensible.png");
    }
    expect(paginas.get("1766-a")?.dibujo).toBe("dibujos/bucareli-1766.png");
    expect(paginas.get("1580")?.nota).toContain("barro hasta los tobillos");
    expect(paginas.has("C4")).toBe(false);
  });

  test("recupera historias anteriores y guarda los sensibles sin cobrar", () => {
    const e = interpretar('{"v":1,"historias":["1580"]}');
    const sensible = datos.eventos.find((v) => v.sinAzar)!;
    expect(sensible).toBeDefined();
    e.pendiente = { id: sensible.id, anio: sensible.decada };
    const jugada = jugar(e, sensible, datos.accesorios, () => 0, ahora);
    expect(jugada?.monedas).toEqual({ evento: 0, bono: 0, racha: 0 });
    expect(e.historias).toEqual(["1580"]);
    expect([...paginasJugadas(e)]).toEqual(["1580", sensible.id]);
    e.paginasLeidas = [sensible.id];
    expect(limpiar(e)?.paginasLeidas).toEqual([sensible.id]);
    expect(limpiar(e)?.paginasJugadas).toEqual([sensible.id]);
  });

  test("abrir, leer por primera vez y cebar mate registran las misiones correspondientes", () => {
    const e = nuevo();
    e.tutorial = true;
    e.misiones = {
      dia: diaDe(ahora),
      cambio: false,
      diarias: ["d04", "d06", "d10"].map((id) => ({
        id,
        hecha: false,
        n: 0,
        base: e.personalidad,
      })),
      semana: semanaDe(ahora),
      semanal: { id: "s5", hecha: false, marcas: [] },
    };
    expect(registrar(e, { tipo: "libreta" }, ahora).map((c) => c.id)).toEqual([
      "d04",
    ]);
    expect(
      registrar(e, { tipo: "pagina", nueva: false }, ahora).map((c) => c.id),
    ).toEqual(["d10"]);
    expect(
      registrar(e, { tipo: "pagina", nueva: true }, ahora).map((c) => c.id),
    ).toEqual(["s5"]);
    expect(registrar(e, { tipo: "mate" }, ahora).map((c) => c.id)).toEqual([
      "d06",
    ]);
    expect(e.sellos).toBe(3);
    expect(e.monedas).toBe(0);
  });

  test("el mate respeta el ajuste, el día de Buenos Aires y el respaldo", () => {
    const e = nuevo();
    const antes = huella(e);
    e.sinMate = true;
    expect(cebarMate(e, ahora)).toBe(false);
    e.sinMate = false;
    expect(cebarMate(e, ahora)).toBe(true);
    e.sinMate = true;
    const copia = interpretar(JSON.stringify(limpiar(e)));
    expect(copia.sinMate).toBe(true);
    expect(copia.mateDia).toBe(diaDe(ahora));
    expect(huella(copia)).not.toBe(antes);
    copia.sinMate = false;
    expect(cebarMate(copia, ahora + 60_000)).toBe(false);
    expect(cebarMate(copia, ahora - 86_400_000)).toBe(false);
    expect(cebarMate(copia, ahora + 86_400_000)).toBe(true);
    expect(copia.monedas).toBe(0);
  });

  test("cada ánimo responde al progreso y sigue siendo positivo", () => {
    const e = nuevo();
    expect(animoDe(e, 0, false)).toBe("tranquilo");
    e.toques = 1;
    expect(animoDe(e, 0, false)).toBe("contento");
    e.viajes = 1;
    expect(animoDe(e, 0, false)).toBe("curioso");
    expect(animoDe(e, 1, false)).toBe("inspirado");
    expect(animoDe(e, 1, true)).toBe("orgulloso");
  });

  test("apagar el mate reemplaza la diaria pendiente sin gastar el cambio", () => {
    const e = nuevo();
    e.tutorial = true;
    asegurar(e, ahora);
    e.misiones.diarias[0] = {
      id: "d06",
      hecha: false,
      n: 0,
      base: e.personalidad,
    };
    e.misiones.cambio = true;
    e.sinMate = true;
    expect(quitarMate(e)).toBe(true);
    expect(e.misiones.diarias.some((d) => d.id === "d06")).toBe(false);
    expect(e.misiones.diarias).toHaveLength(3);
    expect(e.misiones.cambio).toBe(true);
    expect(quitarMate(e)).toBe(false);
  });

  test("una diaria de mate ya hecha no se toca al apagarlo", () => {
    const e = nuevo();
    e.tutorial = true;
    asegurar(e, ahora);
    // La otra diaria no puede ser el mate (sale al azar)
    e.misiones.diarias = e.misiones.diarias.map((d) =>
      d.id === "d06" ? { ...d, id: "d01" } : d,
    );
    e.misiones.diarias[1] = {
      id: "d06",
      hecha: true,
      n: 0,
      base: e.personalidad,
    };
    e.sinMate = true;
    expect(quitarMate(e)).toBe(false);
    expect(e.misiones.diarias[1].id).toBe("d06");
  });

  test("la lectura sin hora queda pendiente y sobrevive a la recarga y al respaldo", () => {
    const e = nuevo();
    e.paginasLeidas = ["1580"];
    e.paginasSinCobrar = ["1580"];
    const recargada = interpretar(JSON.stringify(e));
    expect(recargada.paginasSinCobrar).toEqual(["1580"]);
    expect(limpiar(e)?.paginasSinCobrar).toEqual(["1580"]);
    expect(huella(e)).not.toBe(huella(nuevo()));
  });

  test("una partida vieja con UCR-1892 la conserva como UCR-1891, leída una sola vez", () => {
    const e = nuevo();
    e.historias = ["UCR-1892"];
    e.paginasJugadas = ["UCR-1892"];
    e.paginasLeidas = ["UCR-1892", "UCR-1891"];
    e.paginasSinCobrar = ["UCR-1892"];
    const r = interpretar(JSON.stringify(e));
    expect(r.historias).toEqual(["UCR-1891"]);
    expect(r.paginasJugadas).toEqual(["UCR-1891"]);
    expect(r.paginasLeidas).toEqual(["UCR-1891"]);
    expect(r.paginasSinCobrar).toEqual(["UCR-1891"]);
  });

  test("UCR-1892 se renombra también en pendiente, vistos y sin duplicar historias", () => {
    const e = nuevo();
    e.historias = ["UCR-1892", "UCR-1891"];
    e.pendiente = { id: "UCR-1892", anio: 1891 };
    e.vistos = [{ id: "UCR-1892", t: 5 }];
    const r = interpretar(JSON.stringify(e));
    expect(r.historias).toEqual(["UCR-1891"]);
    expect(r.pendiente).toEqual({ id: "UCR-1891", anio: 1891 });
    expect(r.vistos).toEqual([{ id: "UCR-1891", t: 5 }]);
  });

  test("un id raro como constructor sigue siendo texto", () => {
    const e = nuevo();
    e.historias = ["constructor", "toString"];
    const r = interpretar(JSON.stringify(e));
    expect(r.historias).toEqual(["constructor", "toString"]);
  });
});
