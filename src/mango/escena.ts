/**
 * Tablero en Canvas 2D. Mundo continuo: 1 año = 96 px, 1 década = 960 px.
 * El lienzo mide en píxeles lógicos y se amplía siempre por enteros.
 */
import anclajes from "./contenido/anclajes.json";
import type { Ropa } from "./ropero";
import { dibujarMango } from "./vestir";
import type { Datos, Escena, ObjetoEscena } from "./tipos";
import { enZona } from "./logica";
import {
  BORDE,
  FUNDIDO,
  MITAD,
  fundirUnion,
  tiraFuera,
  type Lado,
} from "./uniones";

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

/** El tramo sensible no coincide con las tiras de diez años. Reservar una
 * tira entera para sus ocho años en todas las capas. Llegar a su borde
 * gradualmente desde 1970, sin saltar al cruzar 1975 ni cambiar el año real. */
export function encuadre(camara: number, ancho: number, p: number) {
  const mitad = ancho / 2;
  const inicio = 1976 * PX_ANIO;
  const fin = 1984 * PX_ANIO;
  const original = (x: number) => (x - mitad) * p + mitad;
  // No hacer retroceder las capas lentas si el borde más cercano ya pasó.
  const borde =
    Math.max(
      Math.floor(original(1970 * PX_ANIO) / ANCHO_TIRA) + 1,
      Math.round(original(inicio) / ANCHO_TIRA),
    ) * ANCHO_TIRA;
  const ajuste = borde - original(inicio);
  // En 1984–2000 y 2001–2026 cada capa completa tiras enteras por tramo.
  // Una capa lenta no debe tomar como centro un año de otro tramo.
  const porTramo = (desde: number, hasta: number) => {
    const largo = (hasta - desde) * PX_ANIO;
    const ancho =
      Math.max(1, Math.round((largo * p) / ANCHO_TIRA)) * ANCHO_TIRA;
    return { largo, ancho, ritmo: ancho / largo };
  };
  const ochenta = porTramo(1984, 2001);
  const dosMil = porTramo(2001, 2027);
  const corte = fin + ochenta.largo;
  const centro =
    camara < inicio
      ? original(camara) +
        ajuste * Math.max(0, 1 - (inicio - camara) / (6 * PX_ANIO))
      : camara < fin
        ? borde + (ANCHO_TIRA * (camara - inicio)) / (fin - inicio)
        : camara < corte
          ? borde + ANCHO_TIRA + (camara - fin) * ochenta.ritmo
          : borde +
            ANCHO_TIRA +
            ochenta.ancho +
            (camara - corte) * dosMil.ritmo;
  const mundoDe = (tira: number) => {
    const medio = (tira + 0.5) * ANCHO_TIRA;
    if (medio < borde) return Math.min(inicio - 1, (medio - mitad) / p + mitad);
    if (medio < borde + ANCHO_TIRA) return (inicio + fin) / 2;
    const desdeFin = medio - borde - ANCHO_TIRA;
    return desdeFin < ochenta.ancho
      ? fin + desdeFin / ochenta.ritmo
      : corte + (desdeFin - ochenta.ancho) / dosMil.ritmo;
  };
  return { izquierda: Math.round(centro - mitad), mundoDe };
}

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
  /** Cinemática: cuánto se corre lo que se ve respecto de la cámara (px del mundo) */
  paneo?: number;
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
  let escalaActual = 1;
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
    escalaActual = escala;
    tapado = Math.ceil((reserva * dpr) / escala);
    ctx.imageSmoothingEnabled = false;
  };
  /** Cambia solo lo que tapan los controles (px CSS), sin volver a medir */
  const reservar = (reserva: number) => {
    const dpr = window.devicePixelRatio || 1;
    tapado = Math.ceil((reserva * dpr) / escalaActual);
  };

  // --- Uniones: cada escena trae su propio borde (ver uniones.ts) ---
  /** Columnas del borde de una imagen (RGBA); null mientras no se baja */
  const bordes = new Map<string, Uint8ClampedArray>();
  const borde = (ruta: string, cols: number, final: boolean) => {
    const clave = `${ruta}|${cols}|${final ? "fin" : "ini"}`;
    let datos = bordes.get(clave);
    if (!datos) {
      const img = imagen(ruta);
      if (!img) return null;
      const aux = document.createElement("canvas");
      aux.width = cols;
      aux.height = ALTO;
      const g = aux.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(
        img,
        final ? ANCHO_TIRA - cols : 0,
        0,
        cols,
        ALTO,
        0,
        0,
        cols,
        ALTO,
      );
      datos = g.getImageData(0, 0, cols, ALTO).data;
      bordes.set(clave, datos);
    }
    return datos;
  };
  const franjas = new Map<string, HTMLCanvasElement>();
  const franja = (
    clave: string,
    ancho: number,
    datos: () => Uint8ClampedArray | null,
  ) => {
    let c = franjas.get(clave);
    if (!c) {
      const d = datos();
      if (!d) return null;
      c = document.createElement("canvas");
      c.width = ancho;
      c.height = ALTO;
      c.getContext("2d")!.putImageData(
        new ImageData(new Uint8ClampedArray(d), ancho, ALTO),
        0,
        0,
      );
      franjas.set(clave, c);
    }
    return c;
  };
  /** El fundido de la unión A|B en la capa `i`; null mientras falte una imagen */
  const union = (a: Escena, b: Escena, i: number) =>
    franja(`${a.id}|${b.id}|${i}`, FUNDIDO, () => {
      const fin = borde(`escenas/${a.capas[i].png}`, MITAD, true);
      const ini = borde(`escenas/${b.capas[i].png}`, MITAD, false);
      return fin && ini ? fundirUnion(fin, ini, ALTO) : null;
    });
  /** Una tira de fuera de la zona: el borde de la escena vecina en espejo */
  const fuera = (vecina: Escena, i: number, de: Lado) =>
    franja(`${vecina.id}|${de}|${i}`, ANCHO_TIRA, () => {
      const b = borde(
        `escenas/${vecina.capas[i].png}`,
        BORDE,
        de === "derecha",
      );
      return b ? tiraFuera(b, ALTO, de, ANCHO_TIRA) : null;
    });
  /** La escena de un año de la zona (la de cada extremo es la vecina de afuera) */
  const escenaDeAnio = (anio: number) => {
    const tramo = tramoDe(datos, anio);
    return datos.escenas.find((e) => e.id === tramo?.id) ?? null;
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
    const izquierda = Math.round(v.camara + (v.paneo ?? 0) - ancho / 2);
    const base = datos.escenas[0];
    const zona = datos.manifiesto.zona;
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
      const { izquierda: origen, mundoDe } = encuadre(
        v.camara + (v.paneo ?? 0),
        ancho,
        p,
      );
      // Fondos sobrios sin paneo: el motivo debe entrar también en vertical.
      const foco =
        fija?.id === "plaza-de-mayo-madres"
          ? 773
          : fija?.id === "malvinas-homenaje"
            ? 560
            : fija?.id === "juicio-a-las-juntas"
              ? 480
              : null;
      const u =
        foco !== null
          ? Math.round(foco - ancho / 2)
          : fija
            ? Math.round(izquierda * p)
            : origen;
      const primera = Math.floor(u / ANCHO_TIRA);
      const ultima = Math.ceil((u + ancho) / ANCHO_TIRA) - 1;
      const escenas = new Map<number, Escena | null>();
      for (let t = primera - 1; t <= ultima + 1; t++)
        escenas.set(t, escenaDe(mundoDe(t)));
      const tiras: { x: number; escena: Escena }[] = [];
      for (let tira = primera; tira <= ultima; tira++) {
        const escena = escenas.get(tira)!;
        const x = tira * ANCHO_TIRA - u;
        if (!escena) {
          // Fuera de la zona: el borde de la escena de cada extremo, en espejo
          const izq = Math.floor(mundoDe(tira) / PX_ANIO) < zona[0];
          const vecina = escenaDeAnio(izq ? zona[0] : zona[1]);
          const tira_ =
            vecina && fuera(vecina, i, izq ? "izquierda" : "derecha");
          if (tira_) ctx.drawImage(tira_, x, y0);
          continue;
        }
        const previa = escenas.get(tira - 1);
        const siguiente = escenas.get(tira + 1);
        // Con otra escena al lado, la tira cede sus 24 columnas al fundido
        // Solo si el fundido entra en el lienzo: si no, ni se bajan las capas del vecino
        const ini =
          x + MITAD > 0 &&
          previa &&
          previa.id !== escena.id &&
          union(previa, escena, i);
        const fin =
          x + ANCHO_TIRA - MITAD < ancho &&
          siguiente &&
          siguiente.id !== escena.id &&
          union(escena, siguiente, i);
        const img = imagen(`escenas/${escena.capas[i].png}`);
        if (img) {
          const desde = ini ? MITAD : 0;
          const hasta = ANCHO_TIRA - (fin ? MITAD : 0);
          ctx.drawImage(
            img,
            desde,
            0,
            hasta - desde,
            ALTO,
            x + desde,
            y0,
            hasta - desde,
            ALTO,
          );
        }
        // Cada fundido se pinta una sola vez: lo trae la tira de la izquierda,
        // y la de la derecha solo si la otra queda fuera de la vista
        if (fin) ctx.drawImage(fin, x + ANCHO_TIRA - MITAD, y0);
        if (ini && tira === primera) ctx.drawImage(ini, x - MITAD, y0);
        tiras.push({ x, escena });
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

      // Extender el cielo de la época y el fundido hasta el borde superior
      // en vertical, sin una franja azul sobre la ciudad gris.
      if (i === 0 && y0 > 0 && anioVista >= 1976)
        ctx.drawImage(lienzo, 0, y0, ancho, 1, 0, 0, ancho, y0);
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
    reservar,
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
        x:
          (v.mango - Math.round(v.camara + (v.paneo ?? 0) - ancho / 2)) *
          escala,
        // 70 px lógicos sobre los pies: por encima del sombrero y del lazo
        y: (y0 + base.suelo - 70) * escala,
      };
    },
    /** Píxeles lógicos por cada píxel CSS: para arrastrar el mundo */
    proporcion: () => ancho / (lienzo.clientWidth || ancho),
  };
}
