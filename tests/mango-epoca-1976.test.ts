import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { contenidoDeTramo, datosPublicos } from "../src/mango/datos";
import { tramoDe, vigente, encuadre, xDeAnio } from "../src/mango/escena";
import { nuevo, interpretar } from "../src/mango/guardado";
import { jugar, pool, avanzar, CADA_MS } from "../src/mango/logica";
import { hayMinijuegos } from "../src/mango/minijuegos";
import { DESTINOS, historiasDe, tramo } from "../src/mango/travesia";
import { tramosConLogro } from "../src/mango/logros";
const datos = datosPublicos();
const partes = ["1970", "1980"].map((id) => contenidoDeTramo(id)!);
const fichas = partes
  .flatMap((t) => t.eventos)
  .filter((e) => e.rango && e.rango[0] >= 1976 && e.rango[0] <= 1983);
const hoy = Date.UTC(2026, 11, 12, 15);
describe("1976–1983", () => {
  test("27 hitos en su año y 11 fichas de tramo, sin cruzar a otras épocas", () => {
    expect(fichas).toHaveLength(38);
    const paginas = partes
      .flatMap((t) => t.paginas)
      .filter((p) => fichas.some((e) => e.id === p.id));
    expect(paginas).toHaveLength(38);
    expect(paginas.filter((p) => p.destino === "1976-1983")).toHaveLength(27);
    expect(paginas.find((p) => p.id === "MADRES-1979-PAUSA")?.fecha).toBe(
      "1979",
    );
    const en = (a: number) => pool(fichas, a, [1, 2000]);
    expect(en(1975)).toHaveLength(0);
    expect(en(1984)).toHaveLength(0);
    for (let a = 1976; a <= 1983; a++) {
      expect(en(a).length).toBeGreaterThanOrEqual(8);
      expect(en(a).some((e) => e.id === "GOLPE-1976")).toBe(a === 1976);
      expect(en(a).some((e) => e.id === "MADRES-1979-PAUSA")).toBe(a === 1979);
      if (a === 1979) expect(en(a).some((e) => e.escena)).toBe(false);
    }
  });
  test("sin azar, cobro, minijuegos ni logros con ninguna de las 38 historias", () => {
    for (const e of fichas) {
      expect(e).toMatchObject({
        sensible: true,
        sinAzar: true,
        accesorio: null,
      });
      expect(e.opciones).toHaveLength(3);
      expect(e.opciones.every((o) => o.sinSuerte === null)).toBe(true);
      expect(JSON.stringify([e.intro, e.opciones])).not.toMatch(
        /la (escena incluye|ficha propone)|con escena en|gana monedas|propuesta creativa/i,
      );
      const estado = {
        ...nuevo(),
        tutorial: true,
        pendiente: { id: e.id, anio: e.rango![0] },
      };
      expect(hayMinijuegos(estado, hoy)).toBe(false);
      const r = jugar(
        estado,
        e,
        datos.accesorios,
        () => {
          throw Error(e.id);
        },
        hoy,
        undefined,
        datos.manifiesto.escenas,
      );
      expect(r).toEqual({
        suerte: null,
        accesorio: null,
        monedas: { evento: 0, bono: 0, racha: 0 },
      });
      expect(estado.hitos).toEqual([]);
      expect(estado.jugados).toBe(0);
      expect(estado.paginasJugadas).toContain(e.id);
      const vuelta = interpretar(JSON.stringify(estado));
      expect(hayMinijuegos(vuelta, hoy)).toBe(false);
      expect(hayMinijuegos(vuelta, hoy + 86400000)).toBe(true);
    }
    const estado = { ...nuevo(), tutorial: true, ultimo: hoy - 4 * CADA_MS };
    const avance = avanzar(estado, hoy, {
      eventos: fichas,
      zona: datos.manifiesto.zona,
      desde: 1976,
      hasta: 1983,
    });
    expect(avance?.acumulados.length).toBeGreaterThan(0);
    expect(avance?.monedas).toBe(0);
  });
  test("ningún destino cruza el tramo y Todos los tramos se puede ganar sin él", () => {
    DESTINOS.forEach((_, i) => {
      const [d, h] = tramo(i);
      expect(h < 1976 || d > 1983).toBe(true);
      expect(historiasDe(fichas, i)).toEqual([]);
    });
    const conLogro = tramosConLogro(datos.manifiesto.escenas);
    expect(datos.logros.find((l) => l.tipo === "tramos")!.condicion).toContain(
      "1976–1983 queda fuera",
    );
    expect(conLogro).toHaveLength(datos.manifiesto.escenas.length - 1);
    expect(datos.logros.find((l) => l.tipo === "tramos")!.meta).toBe(
      conLogro.length,
    );
    expect(
      datos.accesorios.some(
        (a) => a.destino && a.destino[0] >= 1976 && a.destino[0] <= 1983,
      ),
    ).toBe(false);
  });
  test("Falcon fijo, plaza solo en las rondas y los tres homenajes de Malvinas", () => {
    expect(tramoDe(datos, 1975)?.id).toBe("buenos-aires-1950");
    const id = "buenos-aires-1976";
    for (const a of [1976, 1983]) expect(tramoDe(datos, a)?.id).toBe(id);
    const [auto] = datos.escenas.find((s) => s.id === id)!.objetos;
    expect(auto).toMatchObject({
      id: "ford-falcon-verde",
      cuadros: 1,
      requiere: null,
    });
    for (const a of [1975, 1976, 1983, 1984])
      expect(vigente(auto, a)).toBe(a >= 1976 && a <= 1983);
    const plaza = "plaza-de-mayo-madres",
      islas = "malvinas-homenaje";
    expect(
      fichas
        .filter((e) => e.escena === plaza)
        .map((e) => e.id)
        .sort(),
    ).toEqual([
      "MADRES-1977-78",
      "MADRES-1980-83",
      "RESIST-1981",
      "RETORNO-1980",
    ]);
    expect(fichas.filter((e) => e.escena === islas)).toHaveLength(3);
    for (const e of fichas) {
      if (e.escena !== islas) expect(e.cierre).toBeUndefined();
      else {
        expect(e.cierre).toMatch(
          /conscriptos.*quienes no volvieron.*quienes volvieron/,
        );
        expect(e.cierre).toContain(
          e.id === "MALV-BELGRANO-1982"
            ? "tripulación del Belgrano"
            : "soldados conscriptos",
        );
      }
    }
    for (const e of fichas.filter((e) => e.escena))
      expect(e.cine).toBe("sobria");
    for (const nombre of [id, plaza, islas]) {
      const s = datos.escenas.find((x) => x.id === nombre)!;
      if (nombre !== id) expect(s.objetos).toHaveLength(0);
      for (const o of [...s.capas, ...s.objetos])
        expect(existsSync("public/mango/escenas/" + o.png)).toBe(true);
    }
  });
});
test("las cuatro capas entran en 1976 aunque la época dure menos de una década", () => {
  for (const ancho of [156, 195, 320, 683, 932, 1440, 1600]) {
    for (const p of [0.2, 0.5, 1, 1.2]) {
      for (let a = 1975; a <= 1984; a++) {
        const vista = encuadre(xDeAnio(a), ancho, p);
        const tira = Math.floor((vista.izquierda + ancho / 2) / 960);
        const fondo = Math.floor(vista.mundoDe(tira) / 96);
        expect([a, ancho, p, fondo >= 1976 && fondo <= 1983]).toEqual([
          a,
          ancho,
          p,
          a >= 1976 && a <= 1983,
        ]);
      }
    }
  }
});
