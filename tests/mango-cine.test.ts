import { describe, expect, test } from "bun:test";
import { guionDe, partirTexto, tiempos, versionDe } from "../src/mango/cine";
import {
  contenido,
  contenidoDeTramo,
  datosPublicos,
  idsDeTramos,
} from "../src/mango/datos";
import { interpretar, nuevo } from "../src/mango/guardado";
import { huella, limpiar } from "../src/mango/respaldo/partida";
import { validar } from "../src/mango/validar";

const datos = datosPublicos();
const crudas = contenido.eventos;
const deAhora = (id: string) => crudas.find((e) => e.id === id)!;
const con = (cine: string) =>
  crudas
    .filter((e) => (e as { cine?: string }).cine === cine)
    .map((e) => e.id)
    .sort();

describe("cinemáticas: qué fichas llevan cuál", () => {
  test("completa: todos los «Mientras tanto» (los que tienen escena propia)", () => {
    const conEscena = crudas
      .filter((e) => e.escena && !e.sensible)
      .map((e) => e.id)
      .sort();
    expect(conEscena.length).toBeGreaterThanOrEqual(6);
    expect(con("completa")).toEqual(conEscena);
  });

  test("sobria: Plaza de Mayo, Malvinas y Juicio; corta: los hitos de año exacto", () => {
    expect(con("sobria")).toEqual(
      [
        "1976-C",
        "1976-D",
        "1976-G",
        "1976-K",
        "JUICIO-JUNTAS-1985",
        "STRASSERA-1985",
        "MADRES-1977-78",
        "MADRES-1977",
        "ABUELAS-1977",
        "RETORNO-1980",
        "MADRES-1980-83",
        "RESIST-1981",
        "MALV-1982",
        "MALV-BELGRANO-1982",
        "MALV-RENDICION-1982",
      ].sort(),
    );
    // 25-V-1810, 9-VII-1816, golpe de 1976 y vuelta de la democracia en 1983
    expect(con("corta")).toEqual([
      "1810-03",
      "1816-05",
      "1976-A",
      "1976-I",
      "ENTREGA-1983",
      "GOLPE-1976",
    ]);
  });

  test("nada más: ni los eventos de tramo ni las efemérides", () => {
    const todas = crudas.filter((e) => (e as { cine?: string }).cine);
    expect(todas).toHaveLength(6 + 15 + 6);
    // el resto de las fichas sigue con «¡Pasó algo! Ver»
    expect(crudas.length - todas.length).toBeGreaterThan(600);
  });

  test("las sensibles van en versión sobria", () => {
    for (const id of con("corta")) {
      const e = deAhora(id);
      const v = versionDe(e, []);
      expect(v?.largo).toBe("corta");
      expect(v?.sobrio).toBe(e.sensible);
    }
    for (const id of con("sobria"))
      expect(versionDe(deAhora(id), [])?.sobrio).toBe(true);
    for (const id of con("completa"))
      expect(versionDe(deAhora(id), [])?.sobrio).toBe(false);
  });

  test("los datos siguen validando", () => {
    expect(() => validar(contenido as never)).not.toThrow();
    expect(
      datos.eventos
        .concat(...idsDeTramos().map((i) => contenidoDeTramo(i)!.eventos))
        .find((e) => e.id === "AM-FRED")?.cine,
    ).toBe("completa");
  });
});

describe("cinemáticas: primera vez completa, después corta", () => {
  const fred = { id: "AM-FRED", cine: "completa" as const, sensible: false };
  test("sin vista: completa; vista: corta", () => {
    expect(versionDe(fred, [])).toEqual({ largo: "completa", sobrio: false });
    expect(versionDe(fred, ["AM-FRED"])).toEqual({
      largo: "corta",
      sobrio: false,
    });
    // cada ficha lleva su cuenta
    expect(versionDe(fred, ["AM-TAMBO"])?.largo).toBe("completa");
  });
  test("sobria: igual, y la corta sigue sobria", () => {
    const madres = { id: "1976-C", cine: "sobria" as const, sensible: true };
    expect(versionDe(madres, [])).toEqual({ largo: "completa", sobrio: true });
    expect(versionDe(madres, ["1976-C"])).toEqual({
      largo: "corta",
      sobrio: true,
    });
  });
  test("la corta es siempre corta; sin cine, ninguna", () => {
    const junta = { id: "1810-03", cine: "corta" as const, sensible: false };
    expect(versionDe(junta, [])?.largo).toBe("corta");
    expect(versionDe(junta, ["1810-03"])?.largo).toBe("corta");
    expect(versionDe({ id: "X", sensible: false }, [])).toBeNull();
  });
});

describe("cinemáticas: guion y tiempos", () => {
  const fred = deAhora("AM-FRED");
  const g = guionDe(fred, "Río de la Plata", 1300);
  test("placa y texto por partes de AM-FRED", () => {
    expect(g.placa).toEqual({
      kicker: "Mientras tanto",
      lugar: "Río de la Plata",
      anio: 1300,
    });
    expect(g.cabecera).toBe("Mientras tanto · Río de la Plata · 1300");
    expect(g.partes).toEqual([
      "Arroyo Fredes, delta inferior del Paraná, entre el año 1262 y el 1421, aproximadamente.",
      "Mango reconoce un asentamiento insular y perfiles de cerámica del registro local.",
    ]);
  });
  test("una historia con fecha: lugar y año del jugador; el texto, entero", () => {
    const junta = deAhora("1810-03");
    const g2 = guionDe(junta, undefined, 1810, "Buenos Aires");
    expect(g2.placa).toEqual({ lugar: "Buenos Aires", anio: 1810 });
    expect(g2.partes.join(" ")).toBe(junta.intro);
  });
  test("ninguna parte pierde texto y son 3 como mucho", () => {
    for (const e of crudas.filter((x) => (x as { cine?: string }).cine)) {
      const t = guionDe(e, "Lugar", 1500).partes;
      expect(t.length).toBeGreaterThan(0);
      expect(t.length).toBeLessThanOrEqual(3);
    }
    const largo =
      "Uno dos tres. Cuatro cinco seis. Siete ocho nueve. Diez once doce. Trece catorce.";
    expect(partirTexto(largo)).toHaveLength(3);
    expect(partirTexto(largo).join(" ")).toBe(largo);
  });
  test("tiempos: estándar ~10,4 s, sobria ~11,6 s, corta ≤ 3 s", () => {
    const e = tiempos({ largo: "completa", sobrio: false }, g.partes);
    expect(e.partes[0]).toBe(3.5);
    expect(e.opciones).toBeGreaterThan(9.5);
    expect(e.opciones).toBeLessThan(11.5);
    expect(e.paneo).toBe(true);
    const s = tiempos({ largo: "completa", sobrio: true }, g.partes);
    expect(s.paneo).toBe(false);
    expect(s.pasos).toBe(false);
    expect(s.opciones).toBeGreaterThan(e.opciones);
    const c = tiempos({ largo: "corta", sobrio: false }, g.partes);
    expect(c.opciones).toBeLessThanOrEqual(3);
    expect(c.paneo).toBe(false);
    expect(c.partes).toHaveLength(1);
  });
});

describe("cinemáticas: lo visto viaja con la copia de seguridad", () => {
  test("se guarda, se sanea y se respalda", () => {
    const e = nuevo();
    expect(e.cines).toEqual([]);
    e.cines = ["AM-FRED", "1976-C"];
    expect(interpretar(JSON.stringify(e)).cines).toEqual(["AM-FRED", "1976-C"]);
    const malo = interpretar(
      JSON.stringify({
        ...e,
        cines: ["<script>", 5, "AM-FRED", "AM-FRED", "x".repeat(40)],
      }),
    );
    expect(malo.cines).toEqual(["AM-FRED"]);
    expect(limpiar(e)?.cines).toEqual(["AM-FRED", "1976-C"]);
  });
  test("la copia cambia (hay algo nuevo que subir) y restaurarla las conserva", () => {
    const a = nuevo();
    const b = { ...nuevo(), cines: ["AM-FRED"] };
    expect(huella(a)).not.toBe(huella(b));
    const vuelta = limpiar(JSON.parse(JSON.stringify(b)));
    expect(vuelta?.cines).toEqual(["AM-FRED"]);
    // una partida que ya vio AM-FRED ve la corta
    expect(
      versionDe(
        { id: "AM-FRED", cine: "completa", sensible: false },
        vuelta!.cines,
      )?.largo,
    ).toBe("corta");
  });
  test("tope: las últimas 300", () => {
    const muchas = Array.from({ length: 400 }, (_, i) => `F-${i}`);
    expect(limpiar({ ...nuevo(), cines: muchas })?.cines).toHaveLength(300);
    expect(
      interpretar(JSON.stringify({ ...nuevo(), cines: muchas })).cines,
    ).toHaveLength(300);
  });
});
