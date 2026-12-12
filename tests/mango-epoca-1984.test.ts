import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { contenidoDeTramo, datosPublicos } from "../src/mango/datos";
import { encuadre, tramoDe, vigente, xDeAnio } from "../src/mango/escena";
import { nuevo } from "../src/mango/guardado";
import { jugar, pool } from "../src/mango/logica";
import { historiasDe } from "../src/mango/travesia";

const datos = datosPublicos();
const partes = ["1980", "1990"].map((id) => contenidoDeTramo(id)!);
const fichas = partes
  .flatMap((t) => t.eventos)
  .filter((e) => e.rango && e.rango[0] >= 1984);

describe("1984–2000", () => {
  test("30 hitos y 11 prácticas, con la cobertura de cada año del catálogo", () => {
    expect(fichas).toHaveLength(41);
    const paginas = partes
      .flatMap((t) => t.paginas)
      .filter((p) => fichas.some((e) => e.id === p.id));
    expect(paginas).toHaveLength(41);
    expect(paginas.filter((p) => p.destino === "1984-2000")).toHaveLength(30);
    const en = (a: number) => pool(fichas, a, [1, 2026]);
    expect(en(1983)).toHaveLength(0);
    expect(Array.from({ length: 17 }, (_, i) => en(1984 + i).length)).toEqual([
      11, 9, 11, 11, 10, 10, 12, 10, 11, 9, 12, 13, 10, 10, 12, 11, 10,
    ]);
    for (const e of fichas) {
      expect(e.opciones).toHaveLength(3);
      expect(JSON.stringify([e.intro, e.opciones])).not.toMatch(
        /la ficha propone|la escena incluye|gana una moneda|propuesta creativa/i,
      );
      const pagina = paginas.find((p) => p.id === e.id)!;
      if (pagina.destino === "1984-2000")
        expect(e.rango).toEqual([Number(pagina.fecha), Number(pagina.fecha)]);
    }
  });
  test("las 21 sensibles y las otras seis deportivas quedan sin azar, premio ni viaje", () => {
    expect(fichas.filter((e) => e.sensible)).toHaveLength(21);
    expect(fichas.filter((e) => e.sinAzar)).toHaveLength(27);
    const viajan = historiasDe(fichas, 8);
    expect(viajan).toHaveLength(14);
    for (const e of fichas) {
      if (e.sensible || /^(FUT-|MUND-)/.test(e.id))
        expect(e.sinAzar).toBe(true);
      if (!e.sinAzar) continue;
      expect(viajan).not.toContain(e);
      expect(e.opciones.every((o) => o.sinSuerte === null)).toBe(true);
      const estado = { ...nuevo(), pendiente: { id: e.id, anio: e.rango![0] } };
      expect(
        jugar(
          estado,
          e,
          datos.accesorios,
          () => {
            throw Error(e.id);
          },
          Date.UTC(2026, 11, 12),
        ),
      ).toEqual({
        suerte: null,
        accesorio: null,
        monedas: { evento: 0, bono: 0, racha: 0 },
      });
    }
  });
  test("la sala del tribunal aparece solo en las dos historias del Juicio, en 1985", () => {
    const juicio = fichas.filter((e) => e.escena === "juicio-a-las-juntas");
    expect(juicio.map((e) => e.id)).toEqual([
      "JUICIO-JUNTAS-1985",
      "STRASSERA-1985",
    ]);
    for (const e of juicio)
      expect(e).toMatchObject({
        cine: "sobria",
        rango: [1985, 1985],
        sensible: true,
      });
    for (const id of ["buenos-aires-1984", "juicio-a-las-juntas"]) {
      const s = datos.escenas.find((e) => e.id === id)!;
      for (const o of [...s.capas, ...s.objetos])
        expect(existsSync("public/mango/escenas/" + o.png)).toBe(true);
    }
  });
  test("los nueve objetos cambian de año sin duplicar vehículos ni teléfonos", () => {
    const objetos = datos.escenas.find(
      (e) => e.id === "buenos-aires-1984",
    )!.objetos;
    expect(objetos).toHaveLength(9);
    for (let a = 1984; a <= 2000; a++) {
      const ids = objetos.filter((o) => vigente(o, a)).map((o) => o.id);
      expect(ids.filter((id) => id.startsWith("telefono-"))).toEqual([
        a <= 1990 ? "telefono-publico-cospel" : "telefono-publico-tarjeta",
      ]);
      expect(ids.filter((id) => id.startsWith("auto-"))).toEqual([
        a <= 1992 ? "auto-de-los-ochenta" : "auto-de-los-noventa",
      ]);
      expect(ids.filter((id) => id.startsWith("colectivo-"))).toEqual([
        a <= 1989 ? "colectivo-de-trompa" : "colectivo-de-frente-plano",
      ]);
      expect(ids.includes("shopping")).toBe(a >= 1988);
      expect(ids.includes("cartel-de-videoclub")).toBe(a >= 1986);
    }
  });
  test("las cuatro capas se mantienen dentro de la zona en ambos extremos", () => {
    for (const ancho of [156, 195, 320, 683, 932, 1440, 1600])
      for (const p of [0.2, 0.5, 1, 1.2])
        for (let a = 1983; a <= 2000; a++) {
          const vista = encuadre(xDeAnio(a), ancho, p);
          const tira = Math.floor((vista.izquierda + ancho / 2) / 960);
          const fondo = Math.floor(vista.mundoDe(tira) / 96);
          expect(tramoDe(datos, fondo)?.id).toBe(
            a === 1983 ? "buenos-aires-1976" : "buenos-aires-1984",
          );
        }
  });
  test("24 piezas desde 1984, diez de viaje y catorce solo de canje", () => {
    const piezas = datos.accesorios.filter(
      (a) => a.destino && a.destino[0] >= 1984 && a.destino[0] <= 2000,
    );
    expect(piezas).toHaveLength(24);
    expect(
      piezas.filter(
        (a) =>
          a.rareza === "epoca" && a.precio === 450 && a.vias.includes("viaje"),
      ),
    ).toHaveLength(10);
    expect(
      piezas.filter(
        (a) =>
          a.rareza === "comun" && a.precio === 150 && a.vias.join() === "canje",
      ),
    ).toHaveLength(14);
    for (const id of ["a203", "a209", "a212"])
      expect(piezas.find((a) => a.id === id)?.destino).toEqual([
        1984,
        id === "a212" ? 1985 : 2000,
      ]);
    expect(existsSync("public/mango/viaje/mini-buenos-aires-1984.png")).toBe(
      true,
    );
  });
});
