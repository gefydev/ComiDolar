/**
 * Tablero en Canvas 2D. Mundo continuo: 1 año = 96 px, 1 década = 960 px.
 * El lienzo mide en píxeles lógicos y se amplía siempre por enteros.
 */
import anclajes from "./contenido/anclajes.json";
import type { Datos, Escena } from "./tipos";
import { enZona } from "./logica";

export const PX_ANIO = 96;
const ANCHO_TIRA = 960;
const ALTO = 317;
export const xDeAnio = (anio: number) => anio * PX_ANIO + PX_ANIO / 2;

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
  /** Id del accesorio puesto */
  sombrero: string | null;
  /** 0 a 1: destello del salto en el tiempo */
  destello: number;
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
  const medir = () => {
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
    ctx.imageSmoothingEnabled = false;
  };

  const escenaDe = (x: number): Escena | null => {
    const anio = Math.floor(x / PX_ANIO);
    if (!enZona(anio, datos.manifiesto.zona)) return null;
    const tramo = tramoDe(datos, anio);
    return datos.escenas.find((e) => e.id === tramo?.id) ?? null;
  };

  function pintar(v: Vista, t: number) {
    const izquierda = Math.round(v.camara - ancho / 2);
    const base = datos.escenas[0];
    // Se ancla abajo; lo que sobra arriba es cielo
    const y0 = alto - ALTO + (alto >= ALTO ? 0 : 12);
    ctx.fillStyle = base.cielo;
    ctx.fillRect(0, 0, ancho, alto);

    for (const [i, capa] of base.capas.entries()) {
      const p = capa.parallax;
      const u = Math.round(izquierda * p);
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
      }
    }

    const escena = escenaDe(v.mango);
    const x = Math.round(v.mango - izquierda);
    const piso = y0 + (escena?.suelo ?? base.suelo);
    const quieto = !v.caminando && !v.festejo;
    // Objetos alrededor de Mango: solo cuando está quieto
    const objetos = (quieto ? (escena?.objetos ?? []) : []).filter(
      (o) => o.requiere === null || o.requiere === v.sombrero,
    );
    const dibujar = (delante: boolean) => {
      for (const o of objetos.filter((o) => o.delante === delante)) {
        const img = imagen(`escenas/${o.png}`);
        const [w, h] = o.cuadro;
        const n = Math.floor(t / o.ms) % o.cuadros;
        if (img)
          ctx.drawImage(img, n * w, 0, w, h, x + o.dx, piso + o.dy, w, h);
      }
    };

    ctx.fillStyle = "rgba(40,30,10,.28)";
    ctx.fillRect(x - 14, piso - 2, 28, 3);
    dibujar(false);
    // Un objeto puede traer a Mango dibujado (vaquería con lazo)
    if (!objetos.some((o) => o.reemplazaMango && imagen(`escenas/${o.png}`)))
      mango(v, t, x, piso);
    dibujar(true);

    if (v.destello > 0) {
      ctx.fillStyle = `rgba(255,248,220,${v.destello})`;
      ctx.fillRect(0, 0, ancho, alto);
    }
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
    const sprite = datos.accesorios.find((a) => a.id === v.sombrero)?.sprite;
    const img = imagen(`sprites/${hoja}${sprite ? "-sin-copete" : ""}.png`);
    ctx.save();
    ctx.translate(x, 0);
    if (v.atras) ctx.scale(-1, 1);
    const [pieX, pieY] = anclajes.suelo;
    if (img) ctx.drawImage(img, n * 60, 0, 60, 60, -pieX, piso - pieY, 60, 60);
    if (sprite) {
      const gorro = imagen(
        `sprites/${sprite}-${v.caminando ? "perfil" : "frente"}.png`,
      );
      const [cx, cy] = anclajes.cuadros[hoja][n].cabeza;
      const [px, py] = anclajes.sombrero.pivote;
      if (gorro)
        ctx.drawImage(gorro, cx - px - pieX, piso - pieY + cy - py + 4);
    }
    ctx.restore();
  }

  return {
    medir,
    pintar,
    /** Píxeles lógicos por cada píxel CSS: para arrastrar el mundo */
    proporcion: () => ancho / (lienzo.clientWidth || ancho),
  };
}
