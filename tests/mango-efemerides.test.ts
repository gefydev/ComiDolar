import { describe, expect, test } from "bun:test";
import accesorios from "../src/mango/contenido/accesorios.json";
import {
  DURACION,
  FIESTAS,
  SENSIBLES,
  claveDe,
  entregar,
  fiestaActiva,
  proximas,
  sensibleDeHoy,
} from "../src/mango/efemerides";
import { interpretar, nuevo } from "../src/mango/guardado";
import { limpiar } from "../src/mango/respaldo/partida";

// Mediodía de Buenos Aires (15:00 UTC) del día pedido
const ba = (anio: number, mes: number, dia: number) =>
  Date.UTC(anio, mes - 1, dia, 15);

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
    expect(p[0].fiesta.id).toBe("bandera");
    expect(p[0].falta).toBeGreaterThan(80);
  });

  test("lo guardado se sanea y viaja en el respaldo", () => {
    const e = nuevo();
    e.efemerideVista = "primera-junta-2026";
    e.efemerideSensible = 20000;
    const r = interpretar(JSON.stringify(e));
    expect(r.efemerideVista).toBe("primera-junta-2026");
    expect(r.efemerideSensible).toBe(20000);
    const malo = interpretar(
      JSON.stringify({
        ...e,
        efemerideVista: "<script>",
        efemerideSensible: -5,
      }),
    );
    expect(malo.efemerideVista).toBe("");
    expect(malo.efemerideSensible).toBe(-1);
    expect(limpiar(e)?.efemerideVista).toBe("primera-junta-2026");
  });
});
