/**
 * Tablero en Canvas 2D. Mundo continuo: 1 año = 96 px, 1 década = 960 px.
 * El lienzo mide en píxeles lógicos y se amplía siempre por enteros.
 */
import anclajes from "./contenido/anclajes.json";
import type { Ropa } from "./ropero";
import { dibujarMango } from "./vestir";
import type { Datos, Escena, ObjetoEscena } from "./tipos";
import { enZona } from "./logica";

export const PX_ANIO = 96;
const ANCHO_TIRA = 960;
const ALTO = 317;
export const xDeAnio = (anio: number) => anio * PX_ANIO + PX_ANIO / 2;

/** ¿Está el objeto en ese año? Sin `desde` ni `hasta`: siempre */
export const vigente = (
  o: Pick<ObjetoEscena, "desde" | "hasta">,
  anio: number,
) =>
  (o.desde === undefined || anio >= o.desde) &&
  (o.hasta === undefined || anio <= o.hasta);

export const tramoDe = (datos: Datos, anio: number) =>
  datos.manifiesto.escenas.find((s) => anio >= s.desde && anio <= s.hasta);

export interface Vista {
  /** Posición de Mango en el mundo */
  mango: number;
  /** Centro de la cámara */
  camara: number;
  caminando: boolean;
  atras: boolean;
  festejo: boolean;
  /** Escena (id) que pisa la del año mientras Mango mira de cerca: un «Mientras tanto» */
  escenaFija?: string | null;
  /** Lo que Mango tiene puesto */
  ropa: Ropa;
  /** 0 a 1: destello del salto en el tiempo */
  destello: number;
  /** Movimiento reducido: sin animación, vaivén ni apariciones */
  quieta: boolean;
  /** Mango no se dibuja: lo trae el haz del viaje */
  sinMango?: boolean;
  /** Se dibuja encima de todo; x, y: los pies de Mango */
  sobre?: (
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    ancho: number,
    alto: number,
  ) => void;
}

export function crearEscena(
  lienzo: HTMLCanvasElement,
  datos: Datos,
  alCargar: () => void,
) {
  const ctx = lienzo.getContext("2d")!;
  const imagenes = new Map<string, HTMLImageElement>();
  const imagen = (ruta: string) => {
    let img = imagenes.get(ruta);
    if (!img) {
      img = new Image();
      img.onload = alCargar;
      img.src = `/mango/${ruta}`;
      imagenes.set(ruta, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  };

  let ancho = 480;
  let alto = 270;
  /** y mínima (lógica) que tapan los controles, medida desde abajo */
  let tapado = 0;
  /** @param reserva alto en px CSS que ocupan los controles de abajo */
  const medir = (reserva = 0) => {
    const caja = lienzo.parentElement!.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const vertical = caja.height > caja.width;
    const escala = Math.max(
      1,
      // 844 px a 2x da 4,99: la tolerancia evita caer un escalón
      Math.floor((caja.height * dpr) / (vertical ? 338 : 270) + 0.05),
    );
    ancho = Math.ceil((caja.width * dpr) / escala);
    alto = Math.ceil((caja.height * dpr) / escala);
    lienzo.width = ancho;
    lienzo.height = alto;
    lienzo.style.width = `${(ancho * escala) / dpr}px`;
    lienzo.style.height = `${(alto * escala) / dpr}px`;
    tapado = Math.ceil((reserva * dpr) / escala);
    ctx.imageSmoothingEnabled = false;
  };

  /** La escena que pisa a la del año en este cuadro, si hay */
  let fija: Escena | null = null;
  const escenaDe = (x: number): Escena | null => {
    if (fija) return fija;
    const anio = Math.floor(x / PX_ANIO);
    if (!enZona(anio, datos.manifiesto.zona)) return null;
    const tramo = tramoDe(datos, anio);
    return datos.escenas.find((e) => e.id === tramo?.id) ?? null;
  };

  /** Cuadro de la hoja que toca en `t`; null: no se dibuja */
  const cuadroDe = (
    o: ObjetoEscena,
    t: number,
    quieta: boolean,
    desfase: number,
  ) => {
    if (quieta) return o.reducido === undefined ? 0 : o.reducido;
    const total = o.secuencia?.length ?? o.cuadros;
    const i = Math.floor((t + desfase) / o.ms) % total;
    return o.secuencia ? o.secuencia[i] : i;
  };

  /** Dibuja un cuadro; lo que queda fuera de la vista ni se descarga */
  const estampar = (
    o: ObjetoEscena,
    n: number,
    x: number,
    y: number,
    espejo = !!o.espejo,
  ) => {
    const [w, h] = o.cuadro;
    x = Math.round(x);
    y = Math.round(y);
    if (x >= ancho || x + w <= 0) return;
    const img = imagen(`escenas/${o.png}`);
    if (!img) return;
    ctx.save();
    ctx.translate(espejo ? x + w : x, y);
    if (espejo) ctx.scale(-1, 1);
    ctx.drawImage(img, n * w, 0, w, h, 0, 0, w, h);
    ctx.restore();
  };

  // --- Apariciones al azar: de a una, sobre lo que se está viendo ---
  let aparicion: { o: ObjetoEscena; x: number; sentido: number } | null = null;
  let proxima: { o: ObjetoEscena; en: number } | null = null;
  let deEscena: string | undefined;
  let antes = 0;

  function mover(
    escena: Escena | null,
    t: number,
    quieta: boolean,
    anioVista: number,
  ) {
    const paso = Math.min(t - antes, 100) / 1000;
    antes = t;
    if (quieta || escena?.id !== deEscena) {
      aparicion = proxima = null;
      deEscena = quieta ? undefined : escena?.id;
      return;
    }
    if (aparicion) {
      aparicion.x += aparicion.sentido * aparicion.o.velocidad! * paso;
      if (aparicion.x > ancho || aparicion.x < -aparicion.o.cuadro[0])
        aparicion = null;
      return;
    }
    if (!proxima) {
      const posibles =
        escena?.objetos.filter(
          (o) => o.modo === "disparo" && vigente(o, anioVista),
        ) ?? [];
      const o = posibles[Math.floor(Math.random() * posibles.length)];
      if (!o) return;
      const { minS, maxS } = o.azar!;
      proxima = { o, en: t + (minS + Math.random() * (maxS - minS)) * 1000 };
      imagen(`escenas/${o.png}`);
    }
    if (t >= proxima.en) {
      const { o } = proxima;
      const sentido = o.direccion || (Math.random() < 0.5 ? 1 : -1);
      aparicion = { o, sentido, x: sentido > 0 ? 1 - o.cuadro[0] : ancho - 1 };
      proxima = null;
    }
  }

  function pintar(v: Vista, t: number) {
    const izquierda = Math.round(v.camara - ancho / 2);
    const base = datos.escenas[0];
    // Se ancla abajo; lo que sobra arriba es cielo
    // En pantallas bajas se sube todo para que los controles no tapen a Mango
    const y0 = Math.min(
      alto - ALTO + (alto >= ALTO ? 0 : 12),
      alto - tapado - base.suelo,
    );
    ctx.fillStyle = base.cielo;
    ctx.fillRect(0, 0, ancho, alto);
    // Lo que existe depende del año que se está mirando
    const anioVista = Math.floor(v.camara / PX_ANIO);
    // Mirando de cerca el lugar de Mango, un «Mientras tanto» cambia el fondo
    fija =
      (v.escenaFija &&
        Math.abs(v.camara - v.mango) <= PX_ANIO &&
        datos.escenas.find((e) => e.id === v.escenaFija)) ||
      null;
    mover(escenaDe(v.camara), t, v.quieta, anioVista);
    // Si se subió la escena, abajo sigue el campo
    if (y0 + ALTO < alto) {
      ctx.fillStyle = "#5b6b2c";
      ctx.fillRect(0, y0 + ALTO - 1, ancho, alto);
      ctx.fillStyle = base.cielo;
    }

    for (const [i, capa] of base.capas.entries()) {
      const p = capa.parallax;
      const u = Math.round(izquierda * p);
      const tiras: { x: number; escena: Escena }[] = [];
      for (
        let tira = Math.floor(u / ANCHO_TIRA);
        tira * ANCHO_TIRA < u + ancho;
        tira++
      ) {
        // Qué década representa esta tira: la que está centrada cuando se ve
        const mundo =
          p === 1
            ? tira * ANCHO_TIRA + ANCHO_TIRA / 2
            : (tira * ANCHO_TIRA + ANCHO_TIRA / 2 - ancho / 2) / p + ancho / 2;
        const escena = escenaDe(mundo);
        const x = tira * ANCHO_TIRA - u;
        // Fuera de la zona: cielo, horizonte y un campo liso
        if (!escena && i > 1) {
          if (i === 2) {
            ctx.fillStyle = "#9ca77a";
            ctx.fillRect(x, y0 + 172, ANCHO_TIRA, alto);
          }
          continue;
        }
        const img = imagen(`escenas/${(escena ?? base).capas[i].png}`);
        if (img) ctx.drawImage(img, x, y0);
        if (escena) tiras.push({ x, escena });
      }

      // Objetos de la capa. `delante` (de Mango) solo separa en el campo
      const objetos = (delante: boolean | null) => {
        for (const { x, escena } of tiras)
          for (const o of escena.objetos) {
            if (o.capa !== capa.id || o.relativoA !== "escena") continue;
            if (delante !== null && o.delante !== delante) continue;
            if (!vigente(o, anioVista)) continue;
            for (const [dx, dy, desfase] of o.instancias ?? [
              [o.dx, o.dy, o.desfaseMs ?? 0],
            ]) {
              const n = cuadroDe(o, t, v.quieta, desfase);
              if (n === null) continue;
              const onda =
                o.vaiven && !v.quieta
                  ? Math.sin((2 * Math.PI * t) / o.vaiven.periodoMs)
                  : 0;
              estampar(
                o,
                n,
                x + dx + (o.vaiven?.ax ?? 0) * onda,
                y0 + dy + (o.vaiven?.ay ?? 0) * onda,
              );
            }
          }
      };
      const cruza = (delante: boolean | null) => {
        if (!aparicion || aparicion.o.capa !== capa.id) return;
        const { o, x, sentido } = aparicion;
        if (delante !== null && o.delante !== delante) return;
        estampar(o, cuadroDe(o, t, false, 0)!, x, y0 + o.dy, sentido < 0);
      };

      if (capa.id !== "campo") {
        objetos(null);
        cruza(null);
        continue;
      }
      objetos(false);
      cruza(false);
      conMango(v, t, izquierda, y0, () => {
        objetos(true);
        cruza(true);
      });
    }

    if (v.destello > 0) {
      ctx.fillStyle = `rgba(255,248,220,${v.destello})`;
      ctx.fillRect(0, 0, ancho, alto);
    }
    if (v.sobre) {
      const piso = y0 + (escenaDe(v.mango)?.suelo ?? base.suelo);
      v.sobre(ctx, Math.round(v.mango - izquierda), piso, ancho, alto);
    }
  }

  /** Mango, lo que lo rodea y, por último, lo que le pasa por delante */
  function conMango(
    v: Vista,
    t: number,
    izquierda: number,
    y0: number,
    encima: () => void,
  ) {
    const escena = escenaDe(v.mango);
    const x = Math.round(v.mango - izquierda);
    const piso = y0 + (escena?.suelo ?? datos.escenas[0].suelo);
    const quieto = !v.caminando && !v.festejo;
    // Objetos alrededor de Mango: solo cuando está quieto
    const suyos = (quieto ? (escena?.objetos ?? []) : []).filter(
      (o) =>
        o.relativoA === "mango" &&
        vigente(o, Math.floor(v.mango / PX_ANIO)) &&
        (o.requiere === null || o.requiere === v.ropa.cabeza),
    );
    const dibujar = (delante: boolean) => {
      for (const o of suyos.filter((o) => o.delante === delante)) {
        const n = cuadroDe(o, t, v.quieta, o.desfaseMs ?? 0);
        if (n !== null) estampar(o, n, x + o.dx, piso + o.dy);
      }
    };

    if (!v.sinMango) {
      ctx.fillStyle = "rgba(40,30,10,.28)";
      ctx.fillRect(x - 14, piso - 2, 28, 3);
    }
    dibujar(false);
    // Un objeto puede traer a Mango dibujado (vaquería con lazo)
    if (
      !v.sinMango &&
      !suyos.some((o) => o.reemplazaMango && imagen(`escenas/${o.png}`))
    )
      mango(v, v.quieta ? 0 : t, x, piso);
    dibujar(true);
    encima();
  }

  function mango(v: Vista, t: number, x: number, piso: number) {
    let hoja: "idle" | "caminata" | "expresiones" = "idle";
    let n = 0;
    if (v.festejo) hoja = "expresiones";
    else if (v.caminando) {
      hoja = "caminata";
      n = Math.floor(t / anclajes.caminata_ms) % 8;
    } else {
      const total = anclajes.idle_ms.reduce((a, b) => a + b, 0);
      let resto = t % total;
      while (resto >= anclajes.idle_ms[n]) resto -= anclajes.idle_ms[n++];
    }
    ctx.save();
    ctx.translate(x, 0);
    if (v.atras) ctx.scale(-1, 1);
    const [pieX, pieY] = anclajes.suelo;
    ctx.translate(-pieX, piso - pieY);
    dibujarMango(ctx, imagen, {
      hoja,
      n,
      ropa: v.ropa,
      accesorios: datos.accesorios,
      t,
    });
    ctx.restore();
  }

  return {
    medir,
    pintar,
    /** Cargador de imágenes de `/mango`, compartido con el haz */
    cargar: imagen,
    /** Dónde queda la cabeza de Mango, en px CSS dentro del tablero */
    cabeza(v: Vista) {
      const base = datos.escenas[0];
      const y0 = Math.min(
        alto - ALTO + (alto >= ALTO ? 0 : 12),
        alto - tapado - base.suelo,
      );
      const escala = (lienzo.clientWidth || ancho) / ancho;
      return {
        x: (v.mango - Math.round(v.camara - ancho / 2)) * escala,
        // 70 px lógicos sobre los pies: por encima del sombrero y del lazo
        y: (y0 + base.suelo - 70) * escala,
      };
    },
    /** Píxeles lógicos por cada píxel CSS: para arrastrar el mundo */
    proporcion: () => ancho / (lienzo.clientWidth || ancho),
  };
}
