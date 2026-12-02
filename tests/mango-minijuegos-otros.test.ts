import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { datosPublicos } from "../src/mango/datos";
import { diaDe } from "../src/mango/economia";
import { nuevo } from "../src/mango/guardado";
import {
  JUEGOS,
  MAXIMO_NIDO,
  MAXIMO_VUELTO,
  OROS_PARA_PIEZA,
  PIEZAS,
  empezar,
  juegoDelDia,
  medallaDe,
  posible,
  terminar,
} from "../src/mango/minijuegos";
import {
  CENTRO,
  CAIDA_MS,
  PAUSA_MS,
  TOLERANCIA,
  nucleoNido,
} from "../src/mango/minijuegos/nido-nucleo";
import {
  PLUMAS,
  X_MANGO,
  nucleoVuelo,
} from "../src/mango/minijuegos/vuelo-nucleo";
import {
  MONEDAS,
  PAUSA_VUELTO_MS,
  monedasMinimas,
  nucleoVuelto,
} from "../src/mango/minijuegos/vuelto-nucleo";

const todas = datosPublicos().accesorios;
const DIA = 86_400_000;
const LUNES = Date.UTC(2027, 0, 4, 15);

describe("los cinco juegos", () => {
  test("hay cinco, cada uno con su pieza, y rotan como juego del día", () => {
    expect([...JUEGOS]).toEqual([
      "lluvia",
      "memoria",
      "nido",
      "vuelto",
      "vuelo",
    ]);
    // Cada pieza existe, es de minijuego y no se repite entre juegos
    const piezas = JUEGOS.map((j) => PIEZAS[j]);
    expect(new Set(piezas).size).toBe(JUEGOS.length);
    for (const id of piezas)
      expect(todas.find((a) => a.id === id)?.vias).toContain("minijuego");
    const vistos = new Set(
      Array.from({ length: 5 }, (_, d) => juegoDelDia(LUNES + d * DIA)),
    );
    expect(vistos.size).toBe(5);
    expect(diaDe(LUNES)).toBeGreaterThan(0);
  });

  test("medallas: más es mejor en Nido, Vuelto y Vuelo", () => {
    expect([15, 16, 24, 25, 37, 38].map((n) => medallaDe("nido", n))).toEqual([
      "nada",
      "bronce",
      "bronce",
      "plata",
      "plata",
      "oro",
    ]);
    expect([8, 9, 14, 15, 24, 25].map((n) => medallaDe("vuelto", n))).toEqual([
      "nada",
      "bronce",
      "bronce",
      "plata",
      "plata",
      "oro",
    ]);
    expect([6, 7, 10, 11, 27, 28].map((n) => medallaDe("vuelo", n))).toEqual([
      "nada",
      "bronce",
      "bronce",
      "plata",
      "plata",
      "oro",
    ]);
    // Con movimiento reducido se mide aparte
    expect(medallaDe("nido", 38, true)).toBe("oro");
    expect(medallaDe("nido", 20, true)).toBe("bronce");
    expect(medallaDe("vuelo", 28, true)).toBe("plata");
  });

  test("puntajes imposibles no cobran", () => {
    expect(posible("nido", { puntaje: MAXIMO_NIDO, segundos: 60 })).toBe(true);
    expect(posible("nido", { puntaje: MAXIMO_NIDO + 1, segundos: 60 })).toBe(
      false,
    );
    expect(posible("nido", { puntaje: 10, segundos: 5 })).toBe(false);
    expect(posible("vuelto", { puntaje: MAXIMO_VUELTO, segundos: 60 })).toBe(
      true,
    );
    expect(
      posible("vuelto", { puntaje: MAXIMO_VUELTO + 1, segundos: 60 }),
    ).toBe(false);
    expect(posible("vuelto", { puntaje: 3, segundos: 20 })).toBe(false);
    // Vuelo dura lo que dure: pero a 1,25 ramas por segundo como mucho
    expect(posible("vuelo", { puntaje: 0, segundos: 2 })).toBe(true);
    expect(posible("vuelo", { puntaje: 12, segundos: 10 })).toBe(true);
    expect(posible("vuelo", { puntaje: 40, segundos: 10 })).toBe(false);
    expect(posible("vuelo", { puntaje: 30, segundos: 120 })).toBe(false);
    expect(posible("vuelo", { puntaje: 5.5, segundos: 20 })).toBe(false);
  });

  test("cinco oros en días distintos dan la pieza de cada juego", () => {
    for (const juego of ["nido", "vuelto", "vuelo"] as const) {
      const e = { ...nuevo(), tutorial: true };
      const oro = {
        nido: { puntaje: 40, segundos: 60 },
        vuelto: { puntaje: 26, segundos: 60 },
        vuelo: { puntaje: 30, segundos: 40 },
      }[juego];
      let pieza: string | null = null;
      for (let d = 0; d < OROS_PARA_PIEZA; d++) {
        const ahora = LUNES + d * DIA;
        const g = empezar(e, ahora)!;
        pieza = terminar(e, juego, oro, g.paga, ahora, todas).pieza;
      }
      expect(pieza).toBe(PIEZAS[juego]);
      expect(e.accesorios).toContain(PIEZAS[juego]);
    }
  });
});

describe("El nido del hornero", () => {
  const avanzar = (paso: (dt: number) => boolean, ms: number) => {
    for (let t = 0; t < ms; t += 4) paso(4);
  };
  const ponerEn = (s: { x: number }, x: number) => (s.x = x);

  test("soltar justo arriba suma una capa y fuera de la zona no", () => {
    const { s, paso, soltar } = nucleoNido(false, 1);
    ponerEn(s, CENTRO);
    expect(soltar()).toBe(true);
    avanzar(paso, CAIDA_MS + 8);
    expect([s.pts, s.fallos, s.ultimo?.acierto]).toEqual([1, 0, true]);
    avanzar(paso, PAUSA_MS + 8);
    ponerEn(s, CENTRO + TOLERANCIA + 3);
    s.dir = 1;
    expect(soltar()).toBe(true);
    avanzar(paso, CAIDA_MS + 8);
    expect([s.pts, s.fallos, s.ultimo?.acierto]).toEqual([1, 1, false]);
  });

  test("mientras cae o descansa no se puede soltar otra, y cae derecha", () => {
    const { s, paso, soltar } = nucleoNido(false, 2);
    ponerEn(s, CENTRO);
    expect(soltar()).toBe(true);
    expect(soltar()).toBe(false);
    avanzar(paso, CAIDA_MS / 2);
    expect(s.suelta).toBe(CENTRO);
    avanzar(paso, CAIDA_MS);
    expect(soltar()).toBe(false);
    avanzar(paso, PAUSA_MS + 8);
    expect(soltar()).toBe(true);
  });

  test("la bolita rebota en los bordes, sin salirse", () => {
    const { s, paso } = nucleoNido(false, 3);
    for (let i = 0; i < 4000; i++) {
      paso(8);
      expect(s.x).toBeGreaterThanOrEqual(16);
      expect(s.x).toBeLessThanOrEqual(144);
    }
  });

  test("sube la rapidez con los aciertos, menos con movimiento reducido", () => {
    for (const reducido of [false, true]) {
      const { s, rapidez } = nucleoNido(reducido, 4);
      const antes = rapidez();
      s.pts = 20;
      if (reducido) expect(rapidez()).toBe(antes);
      else expect(rapidez()).toBeGreaterThan(antes);
    }
  });

  test("termina a los 60 s y el máximo posible respeta el tope", () => {
    const { s, paso, soltar } = nucleoNido(false, 5);
    let fin = false;
    // Suelta apenas se puede, siempre justo: el tope de la regla es el mejor caso
    for (let t = 0; t < 61_000 && !fin; t += 4) {
      ponerEn(s, CENTRO);
      soltar();
      fin = paso(4);
    }
    expect(fin).toBe(true);
    expect(s.pts).toBeLessThanOrEqual(MAXIMO_NIDO);
    expect(s.pts).toBeGreaterThan(80);
    expect(soltar()).toBe(false);
  });
});

describe("El vuelto", () => {
  test("monedas mínimas con 1, 5 y 10", () => {
    expect([3, 5, 9, 10, 14, 24, 39].map(monedasMinimas)).toEqual([
      3, 1, 5, 1, 5, 6, 8,
    ]);
  });

  test("los clientes siempre tienen cuenta, billete y vuelto que cierran", () => {
    for (let semilla = 1; semilla <= 40; semilla++) {
      const { s, paso, dar } = nucleoVuelto(false, semilla);
      for (let i = 0; i < 25; i++) {
        const c = s.cliente!;
        expect(c.cuenta + c.vuelto).toBe(c.pago);
        expect(c.vuelto).toBeGreaterThanOrEqual(3);
        expect(c.vuelto).toBeLessThanOrEqual(39);
        expect(c.cuenta).toBeGreaterThanOrEqual(5);
        // Se paga dando monedas hasta cerrar
        let falta = c.vuelto;
        for (const m of [...MONEDAS].reverse())
          while (falta >= m) {
            expect(dar(m)).toBe(true);
            falta -= m;
          }
        expect(s.fase).toBe("pausa");
        for (let t = 0; t <= PAUSA_VUELTO_MS; t += 10) paso(10);
      }
      expect(s.aciertos).toBe(25);
      expect(s.fallos).toBe(0);
    }
  });

  test("pasarse o tardar pierde al cliente, y sacar lo puesto no", () => {
    const { s, paso, dar, vaciar } = nucleoVuelto(false, 7);
    const vuelto = s.cliente!.vuelto;
    expect(dar(10)).toBe(true);
    if (vuelto > 10) {
      expect(vaciar()).toBe(true);
      expect(s.suma).toBe(0);
    }
    // Se pasa con una moneda de más
    vaciar();
    for (let i = 0; i < 5 && s.fase === "atiende"; i++) dar(10);
    expect(s.fallos).toBe(1);
    expect(s.ultimo).toBe("mal");
    // Mientras se va el cliente no se puede dar nada
    expect(dar(1)).toBe(false);
    for (let t = 0; t <= PAUSA_VUELTO_MS; t += 10) paso(10);
    expect(s.fase).toBe("atiende");
    // Se cansa de esperar
    for (let t = 0; t < 8000 && s.fase === "atiende"; t += 10) paso(10);
    expect(s.ultimo).toBe("tarde");
    expect(s.fallos).toBe(2);
    expect(s.aciertos).toBe(0);
  });

  test("cada vez hay menos tiempo por cliente, con piso; reducido da más", () => {
    const a = nucleoVuelto(false, 1);
    const b = nucleoVuelto(true, 1);
    expect(b.s.total).toBeGreaterThan(a.s.total);
    const tiempo = (aciertos: number) => {
      const n = nucleoVuelto(false, 2);
      n.s.aciertos = aciertos;
      // Fuerza un cliente nuevo con ese número de aciertos
      n.paso(10_000);
      for (let t = 0; t <= PAUSA_VUELTO_MS; t += 10) n.paso(10);
      return n.s.total;
    };
    expect(tiempo(0)).toBeGreaterThan(tiempo(10));
    expect(tiempo(40)).toBe(3500);
  });
});

describe("Vuelo del hornero", () => {
  test("aletear sube y la gravedad baja", () => {
    const { s, paso, aletear } = nucleoVuelo(false, 1);
    paso(100);
    const cae = s.y;
    expect(cae).toBeGreaterThan(100);
    aletear();
    paso(100);
    expect(s.y).toBeLessThan(cae);
  });

  test("chocar el suelo cuesta una pluma, vuelve al hueco y queda protegido", () => {
    const { s, paso } = nucleoVuelo(false, 2);
    for (let i = 0; i < 400 && s.plumas === PLUMAS; i++) paso(16);
    expect(s.plumas).toBe(PLUMAS - 1);
    expect(s.golpes).toBe(1);
    expect(s.protegido).toBeGreaterThan(0);
    expect(s.vy).toBe(0);
    // Protegido: no se pierde otra enseguida
    paso(16);
    expect(s.plumas).toBe(PLUMAS - 1);
  });

  test("la tercera pluma termina la partida", () => {
    const { s, paso } = nucleoVuelo(false, 3);
    let fin = false;
    for (let i = 0; i < 20_000 && !fin; i++) fin = paso(16);
    expect(fin).toBe(true);
    expect(s.plumas).toBe(0);
    expect(s.fin).toBe(true);
  });

  test("pasar por el hueco suma una rama", () => {
    const { s, paso, aletear } = nucleoVuelo(false, 4);
    // Mantiene a Mango en el centro del hueco de la rama que viene
    let fin = false;
    for (let i = 0; i < 5000 && !fin && s.pts < 5; i++) {
      const rama = s.ramas.find((r) => r.x + 14 > X_MANGO - 5)!;
      if (s.y > rama.y + 8 && s.vy > -30) aletear();
      fin = paso(8);
    }
    expect(s.pts).toBeGreaterThanOrEqual(5);
    expect(s.plumas).toBe(PLUMAS);
  });

  test("a los 90 s termina aunque queden plumas, y las ramas no se saltean", () => {
    const { s, paso, aletear } = nucleoVuelo(true, 6);
    let fin = false;
    for (let i = 0; i < 20_000 && !fin; i++) {
      const rama = s.ramas.find((r) => r.x + 14 > X_MANGO - 5)!;
      if (s.y > rama.y + 8 && s.vy > -30) aletear();
      fin = paso(8);
      // Siempre hay ramas por delante
      expect(s.ramas.length).toBeGreaterThanOrEqual(2);
    }
    expect(fin).toBe(true);
    expect(s.t).toBeLessThanOrEqual(90_008);
  });
});

test("el arte de los tres juegos está", () => {
  for (const f of ["mini-nido", "mini-vuelto", "mini-vuelo"])
    expect(existsSync(`public/mango/minijuegos/${f}.png`)).toBe(true);
});
