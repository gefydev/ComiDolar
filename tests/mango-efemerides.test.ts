import { describe, expect, test } from "bun:test";
import accesorios from "../src/mango/contenido/accesorios.json";
import {
  DURACION,
  FIESTAS,
  SENSIBLES,
  carnaval,
  pascua,
  claveDe,
  entregar,
  fiestaActiva,
  fiestasActivas,
  proximas,
  sensibleDeHoy,
} from "../src/mango/efemerides";
import { interpretar, nuevo } from "../src/mango/guardado";
import { huella, limpiar } from "../src/mango/respaldo/partida";

// Mediodía de Buenos Aires (15:00 UTC) del día pedido
const ba = (anio: number, mes: number, dia: number) =>
  Date.UTC(anio, mes - 1, dia, 15);

describe("carnaval (fecha móvil)", () => {
  test("Pascua por el cómputo gregoriano", () => {
    expect(pascua(2024)).toEqual({ mes: 3, dia: 31 });
    expect(pascua(2025)).toEqual({ mes: 4, dia: 20 });
    expect(pascua(2026)).toEqual({ mes: 4, dia: 5 });
    expect(pascua(2016)).toEqual({ mes: 3, dia: 27 });
    expect(pascua(2038)).toEqual({ mes: 4, dia: 25 });
  });

  test("el lunes de carnaval cae 48 días antes de Pascua, en varios años", () => {
    // Pascua en abril
    expect(carnaval(2026)).toEqual({ mes: 2, dia: 16 });
    expect(carnaval(2025)).toEqual({ mes: 3, dia: 3 });
    expect(carnaval(2028)).toEqual({ mes: 2, dia: 28 });
    expect(carnaval(2038)).toEqual({ mes: 3, dia: 8 });
    // Pascua en marzo
    expect(carnaval(2024)).toEqual({ mes: 2, dia: 12 });
    expect(carnaval(2016)).toEqual({ mes: 2, dia: 8 });
    expect(carnaval(2027)).toEqual({ mes: 2, dia: 8 });
    // Año bisiesto: Pascua el 31/3 queda 48 días antes en febrero
    expect(carnaval(2008)).toEqual({ mes: 2, dia: 4 });
  });

  test("la ventana de 7 días cuenta desde el lunes y entrega la guirnalda", () => {
    // 2026: lunes 16/2 a domingo 22/2; el 23/2 ya no
    expect(fiestaActiva(ba(2026, 2, 15))).toBeNull();
    const lunes = fiestaActiva(ba(2026, 2, 16))!;
    expect([lunes.fiesta.id, lunes.fiesta.pieza, lunes.dia]).toEqual([
      "carnaval",
      "a093",
      0,
    ]);
    expect(fiestaActiva(ba(2026, 2, 22))?.dia).toBe(6);
    expect(fiestaActiva(ba(2026, 2, 23))).toBeNull();
    // Pascua en marzo (2024): lunes 12/2
    expect(fiestaActiva(ba(2024, 2, 12))?.fiesta.id).toBe("carnaval");
    expect(fiestaActiva(ba(2024, 2, 11))).toBeNull();
    // Pascua en abril tardía (2025): lunes 3/3, cruza el fin de febrero
    expect(fiestaActiva(ba(2025, 3, 3))?.fiesta.id).toBe("carnaval");
    expect(fiestaActiva(ba(2025, 3, 9))?.fiesta.id).toBe("carnaval");
    expect(fiestaActiva(ba(2025, 3, 10))).toBeNull();
  });

  test("las próximas muestran la fecha del año que corresponde", () => {
    const p = proximas(ba(2026, 12, 1), 1)[0];
    expect(p.fiesta.id).toBe("carnaval");
    // 2027: Pascua 28/3, lunes de carnaval 8/2
    expect(p.fecha).toEqual({ mes: 2, dia: 8 });
  });
});

describe("fiestas que se pisan", () => {
  test("2028: carnaval (28/2) y Bandera (27/2) valen las dos, una vez cada una", () => {
    expect(fiestasActivas(ba(2028, 2, 27)).map((f) => f.fiesta.id)).toEqual([
      "bandera",
    ]);
    // Del 28/2 al 4/3 están las dos; la más reciente (carnaval) va primero
    for (const [mes, dia] of [
      [2, 28],
      [2, 29],
      [3, 1],
      [3, 4],
    ]) {
      expect(
        fiestasActivas(ba(2028, mes, dia)).map((f) => f.fiesta.id),
      ).toEqual(["carnaval", "bandera"]);
    }
    // El 5/3 la Bandera ya cerró; el carnaval sigue hasta el 5/3 (7 días desde el 28/2)
    expect(fiestasActivas(ba(2028, 3, 5)).map((f) => f.fiesta.id)).toEqual([
      "carnaval",
    ]);
    expect(fiestasActivas(ba(2028, 3, 6))).toEqual([]);
  });
});

describe("efemérides", () => {
  test("las piezas de temporada existen y las fechas sensibles no dan nada", () => {
    for (const f of FIESTAS) {
      const a = accesorios.find((x) => x.id === f.pieza)!;
      expect(a.vias).toContain("temporada");
    }
    for (const s of SENSIBLES) expect("pieza" in s).toBe(false);
    expect(SENSIBLES.map((s) => `${s.dia}/${s.mes}`).sort()).toEqual(
      ["16/9", "2/4", "24/3", "30/8"].sort(),
    );
  });

  test("huella: las marcas nuevas cuentan para saber si hay algo que subir", () => {
    const a = nuevo();
    const b = { ...nuevo(), efemerideVista: ["primera-junta-2027"] };
    const c = { ...nuevo(), efemerideSensible: 20536 };
    expect(huella(a)).not.toBe(huella(b));
    expect(huella(a)).not.toBe(huella(c));
  });

  test("la fiesta dura 7 días desde la fecha y vuelve cada año", () => {
    expect(fiestaActiva(ba(2026, 5, 24))).toBeNull();
    expect(fiestaActiva(ba(2026, 5, 25))?.dia).toBe(0);
    expect(fiestaActiva(ba(2026, 5, 31))?.dia).toBe(DURACION - 1);
    expect(fiestaActiva(ba(2026, 6, 1))).toBeNull();
    expect(fiestaActiva(ba(2027, 5, 27))?.fiesta.id).toBe("primera-junta");
  });

  test("usa la fecha de Buenos Aires, no la de UTC", () => {
    // 25/5 a las 01:00 UTC todavía es 24/5 en Buenos Aires
    expect(fiestaActiva(Date.UTC(2026, 4, 25, 1))).toBeNull();
    expect(fiestaActiva(Date.UTC(2026, 4, 25, 3))?.fiesta.id).toBe(
      "primera-junta",
    );
  });

  test("fecha sensible: mensaje sobrio y ninguna fiesta ese día", () => {
    expect(sensibleDeHoy(ba(2026, 3, 24))?.id).toBe("memoria");
    expect(fiestaActiva(ba(2026, 3, 24))).toBeNull();
    expect(sensibleDeHoy(ba(2026, 3, 25))).toBeNull();
  });

  test("entrega la pieza una sola vez, sin monedas", () => {
    const e = nuevo();
    e.monedas = 10;
    const f = FIESTAS[0];
    expect(entregar(e, f)).toBe(f.pieza);
    expect(entregar(e, f)).toBeNull();
    expect(e.accesorios.filter((x) => x === f.pieza).length).toBe(1);
    expect(e.monedas).toBe(10);
  });

  test("la clave cambia con el año y las próximas dan la vuelta", () => {
    expect(claveDe(FIESTAS[0], ba(2026, 2, 27))).not.toBe(
      claveDe(FIESTAS[0], ba(2027, 2, 27)),
    );
    const p = proximas(ba(2026, 12, 1), 2);
    expect(p.map((x) => x.fiesta.id)).toEqual(["carnaval", "bandera"]);
    expect(p[0].falta).toBe(69);
  });

  test("lo guardado se sanea y viaja en el respaldo", () => {
    const e = nuevo();
    e.efemerideVista = ["primera-junta-2026"];
    e.efemerideSensible = 20000;
    const r = interpretar(JSON.stringify(e));
    expect(r.efemerideVista).toEqual(["primera-junta-2026"]);
    expect(r.efemerideSensible).toBe(20000);
    const malo = interpretar(
      JSON.stringify({
        ...e,
        efemerideVista: ["<script>", 5, "bandera-2026", "bandera-2026"],
        efemerideSensible: -5,
      }),
    );
    expect(malo.efemerideVista).toEqual(["bandera-2026"]);
    expect(malo.efemerideSensible).toBe(-1);
    expect(limpiar(e)?.efemerideVista).toEqual(["primera-junta-2026"]);
  });
});
