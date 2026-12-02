/** El ropero: probar, usar, canjear, vidriera y conjuntos (DOM). */
import anclajes from "./contenido/anclajes.json";
import type { crearAlmacen } from "./guardado";
import {
  CONJUNTOS,
  ESPACIOS,
  NOMBRES_ESPACIO,
  canjear,
  guardarConjunto,
  puedeCanjear,
  usar,
  usarConjunto,
  vidriera,
  type Espacio,
  type Ropa,
} from "./ropero";
import {
  NOMBRES,
  OROS_PARA_PIEZA,
  PIEZAS as PIEZAS_JUEGO,
  type Juego,
} from "./minijuegos";
import type { Accesorio, Logro } from "./tipos";
import { PIEZAS, dibujarFondo, dibujarMango, type Cargar } from "./vestir";

type Solapa = "vidriera" | "conjuntos" | Espacio;

const OTRAS_VIAS: Record<string, string> = {
  colección: "Premio de una colección (mirala en Más › Colecciones)",
  temporada: "Es de temporada: se gana en una efeméride (Más › Efemérides)",
  "mala suerte": "Consuelo por la mala suerte (pronto)",
};

/** Cargador de imágenes de `/mango`, compartido por las vistas del ropero */
export function crearCargador(alCargar: () => void): Cargar {
  const imagenes = new Map<string, HTMLImageElement>();
  return (ruta) => {
    let img = imagenes.get(ruta);
    if (!img) {
      img = new Image();
      img.onload = alCargar;
      img.src = `/mango/${ruta}`;
      imagenes.set(ruta, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  };
}

/** Mango con `ropa` en un lienzo de 96 × 96 */
export function retratar(
  lienzo: HTMLCanvasElement,
  cargar: Cargar,
  ropa: Ropa,
  accesorios: Accesorio[],
  n = 0,
  t = 0,
) {
  lienzo.width = lienzo.height = 96;
  const g = lienzo.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.translate(18, 26);
  dibujarFondo(g, cargar, ropa, accesorios);
  dibujarMango(g, cargar, { hoja: "idle", n, ropa, accesorios, t });
}

export function crearRopero(opciones: {
  almacen: ReturnType<typeof crearAlmacen>;
  accesorios: Accesorio[];
  logros: Logro[];
  /** Año de la cotización principal, para armar la vidriera */
  anioPrincipal: () => number | null;
  calmo: () => boolean;
  monto: (valor: number | string) => Node;
  medir: (evento: string, datos?: object) => void;
  /** Misiones: probar o usar una pieza, canjear, guardar un conjunto */
  alProbar: () => void;
  alCanjear: () => void;
  alConjunto: () => void;
  /** Cambió la ropa, lo que se prueba o el saldo */
  alCambiar: (probando: Accesorio | null) => void;
}) {
  const { almacen, accesorios, monto, medir } = opciones;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(`m-${id}`) as T;
  const crear = <K extends keyof HTMLElementTagNameMap>(
    etiqueta: K,
    texto = "",
    clase = "",
  ) => {
    const el = document.createElement(etiqueta);
    el.textContent = texto;
    if (clase) el.className = clase;
    return el;
  };
  const dialogo = $<HTMLDialogElement>("vestidor");
  const lista = $("vestidor-lista");
  const retrato = $<HTMLCanvasElement>("vestidor-retrato");

  let solapa: Solapa = "vidriera";
  let probando: Accesorio | null = null;
  let porCanjear: Accesorio | null = null;
  let repintar = 0;
  const cargar = crearCargador(() => {
    // Varias imágenes llegan juntas: se repinta una vez
    cancelAnimationFrame(repintar);
    repintar = requestAnimationFrame(() => dialogo.open && pintar());
  });

  const ropaVista = (): Ropa => {
    const { ropa } = almacen.leer();
    return probando ? { ...ropa, [probando.espacio]: probando.id } : ropa;
  };

  let cuadro = 0;
  const pintarRetrato = () => {
    const quieto = opciones.calmo();
    retratar(
      retrato,
      cargar,
      ropaVista(),
      accesorios,
      quieto ? 0 : cuadro % anclajes.idle_ms.length,
      quieto ? 0 : performance.now(),
    );
  };
  let animacion = 0;
  const animar = () => {
    clearTimeout(animacion);
    if (!dialogo.open || opciones.calmo()) return;
    animacion = window.setTimeout(
      () => {
        cuadro += 1;
        pintarRetrato();
        animar();
      },
      anclajes.idle_ms[cuadro % anclajes.idle_ms.length],
    );
  };

  /** El ícono de Diseño; si no hay, Mango con la pieza puesta */
  function iconoDe(a: Accesorio) {
    const archivo = PIEZAS[a.id]?.icono;
    if (!archivo) {
      const lienzo = crear("canvas");
      lienzo.setAttribute("aria-hidden", "true");
      retratar(lienzo, cargar, { [a.espacio]: a.id }, accesorios);
      return lienzo;
    }
    const img = crear("img");
    img.src = `/mango/accesorios/${archivo}`;
    img.alt = "";
    img.width = img.height = 64;
    img.loading = "lazy";
    return img;
  }

  /** Cómo se consigue, o si ya es tuya */
  function nota(a: Accesorio, tiene: boolean) {
    const el = crear("small");
    if (tiene) {
      el.textContent =
        almacen.leer().ropa[a.espacio] === a.id ? "Puesto" : "En tu ropero";
    } else if (a.precio !== null) {
      el.append(monto(a.precio));
      if (a.vias.includes("viaje")) el.append(" · también en viajes (pronto)");
    } else if (a.vias.includes("minijuego")) {
      const juego = (Object.keys(PIEZAS_JUEGO) as Juego[]).find(
        (j) => PIEZAS_JUEGO[j] === a.id,
      );
      el.textContent = juego
        ? `Se gana con ${OROS_PARA_PIEZA} oros en días distintos en ${NOMBRES[juego]}`
        : "Se gana en un minijuego (pronto)";
    } else if (a.vias.includes("logro") || a.vias.includes("regreso")) {
      const l = opciones.logros.find((x) => x.pieza === a.id);
      el.textContent =
        !l || l.secreto
          ? "Premio de un logro secreto"
          : `Premio del logro "${l.nombre}"`;
    } else if (a.vias.includes("primer-evento"))
      el.textContent = "Se gana jugando tu primera historia";
    else if (a.vias.includes("evento") && a.destino)
      el.textContent = `Se gana en una historia de ${a.destino[0]}-${a.destino[1]} con tu cotización principal`;
    else el.textContent = OTRAS_VIAS[a.vias[0]] ?? "Pronto";
    return el;
  }

  function boton(texto: string, a: Accesorio, accion: () => void) {
    const el = crear("button", texto, "chip");
    el.type = "button";
    el.dataset.foco = `${texto}-${a.id}`;
    el.setAttribute("aria-label", `${texto}: ${a.nombre}`);
    el.onclick = accion;
    return el;
  }

  function fila(a: Accesorio) {
    const estado = almacen.leer();
    const tiene = estado.accesorios.includes(a.id);
    const li = crear("li");
    const icono = iconoDe(a);
    const texto = crear("div");
    texto.append(crear("strong", a.nombre), nota(a, tiene));
    const acciones = crear("div", "", "acciones");
    if (tiene)
      acciones.append(
        boton(estado.ropa[a.espacio] === a.id ? "Sacar" : "Usar", a, () => {
          probando = null;
          almacen.cambiar((e) => usar(e, a));
          opciones.alProbar();
          pintar(`Usar-${a.id}`, `Sacar-${a.id}`);
        }),
      );
    else {
      const probandola = probando?.id === a.id;
      const probar = boton("Probar", a, () => {
        probando = probandola ? null : a;
        opciones.alProbar();
        pintar(`Probar-${a.id}`);
      });
      probar.setAttribute("aria-pressed", String(probandola));
      acciones.append(probar);
      const puede = puedeCanjear(estado, a);
      if (puede === "ok" || puede === "faltan-monedas") {
        const canje = boton("Canjear", a, () => {
          porCanjear = a;
          pintar("canje-no");
        });
        if (puede === "faltan-monedas") {
          canje.disabled = true;
          const falta = crear("small", "Te faltan ");
          falta.append(monto(a.precio! - estado.monedas));
          texto.append(falta);
        }
        acciones.append(canje);
      }
    }
    li.append(icono, texto, acciones);
    return li;
  }

  function filaConjunto(i: number) {
    const estado = almacen.leer();
    const conjunto = estado.conjuntos[i];
    const li = crear("li");
    const icono = crear("canvas");
    icono.setAttribute("aria-hidden", "true");
    retratar(icono, cargar, conjunto ?? {}, accesorios);
    const texto = crear("div");
    texto.append(
      crear("strong", `Conjunto ${i + 1}`),
      crear(
        "small",
        conjunto
          ? Object.values(conjunto)
              .map((id) => accesorios.find((a) => a.id === id)?.nombre)
              .join(", ")
          : "Vacío",
      ),
    );
    const acciones = crear("div", "", "acciones");
    const poner = (nombre: string, activo: boolean, accion: () => void) => {
      const el = crear("button", nombre, "chip");
      el.type = "button";
      el.dataset.foco = `${nombre}-${i}`;
      el.setAttribute("aria-label", `${nombre} el conjunto ${i + 1}`);
      el.disabled = !activo;
      el.onclick = () => {
        accion();
        pintar(`${nombre}-${i}`);
      };
      acciones.append(el);
    };
    poner("Usar", !!conjunto, () => {
      probando = null;
      almacen.cambiar((e) => usarConjunto(e, i));
    });
    poner("Guardar", Object.keys(estado.ropa).length > 0, () => {
      if (almacen.cambiar((e) => guardarConjunto(e, i))) opciones.alConjunto();
    });
    li.append(icono, texto, acciones);
    return li;
  }

  function confirmar() {
    const a = porCanjear;
    $("vestidor-canje").hidden = !a;
    lista.hidden = !!a;
    $("vestidor-solapas").hidden = !!a;
    if (!a) return;
    $("vestidor-pregunta").replaceChildren(
      `¿Canjear ${a.nombre} por `,
      monto(a.precio!),
      "? No se puede deshacer.",
    );
  }

  /** `focos`: a dónde vuelve el foco después de redibujar la lista */
  function pintar(...focos: string[]) {
    // Redibujar la lista (también cuando llega una imagen) no pierde el foco
    const quieto = !focos.length;
    if (quieto) {
      const actual = document.activeElement as HTMLElement | null;
      if (actual?.dataset.foco) focos = [actual.dataset.foco];
    }
    const estado = almacen.leer();
    $("vestidor-saldo").replaceChildren("Tenés ", monto(estado.monedas));
    for (const b of $("vestidor-solapas").querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.dataset.solapa === solapa));
    $("vestidor-nota").textContent =
      solapa === "vidriera"
        ? "Piezas de otras épocas. Cambian los lunes y cuestan lo mismo que siempre."
        : solapa === "conjuntos"
          ? "Guardá lo que tenés puesto para volver a usarlo de una."
          : "";
    if (solapa === "conjuntos")
      lista.replaceChildren(
        ...Array.from({ length: CONJUNTOS }, (_, i) => filaConjunto(i)),
      );
    else {
      const orden = (a: Accesorio) =>
        estado.accesorios.includes(a.id) ? 0 : a.precio !== null ? 1 : 2;
      const piezas =
        solapa === "vidriera"
          ? vidriera(accesorios, Date.now(), opciones.anioPrincipal())
          : accesorios
              .filter((a) => a.espacio === solapa)
              .sort((a, b) => orden(a) - orden(b));
      lista.replaceChildren(...piezas.map(fila));
    }
    confirmar();
    pintarRetrato();
    opciones.alCambiar(probando);
    for (const foco of focos) {
      const el =
        dialogo.querySelector<HTMLButtonElement>(`[data-foco="${foco}"]`) ??
        null;
      if (el && !el.disabled) {
        // Si solo llegó una imagen, la lista no se mueve
        el.focus({ preventScroll: quieto });
        break;
      }
    }
  }

  const solapas: [Solapa, string][] = [
    ["vidriera", "Vidriera"],
    ...ESPACIOS.map((e): [Solapa, string] => [e, NOMBRES_ESPACIO[e]]),
    ["conjuntos", "Conjuntos"],
  ];
  $("vestidor-solapas").replaceChildren(
    ...solapas.map(([id, nombre]) => {
      const el = crear("button", nombre, "chip");
      el.type = "button";
      el.dataset.solapa = id;
      el.onclick = () => {
        solapa = id;
        pintar();
      };
      return el;
    }),
  );

  $("vestidor-no").onclick = () => {
    const a = porCanjear;
    porCanjear = null;
    pintar(`Canjear-${a?.id}`);
  };
  $("vestidor-si").onclick = () => {
    const a = porCanjear;
    porCanjear = null;
    if (!a) return;
    const saldo = almacen.leer().monedas;
    // Se vuelve a mirar al escribir: en otra pestaña pudo cambiar el saldo
    const resultado = almacen.cambiar((e) => canjear(e, a));
    if (resultado === "ok") {
      probando = null;
      opciones.alCanjear();
      medir("canje", {
        accesorio: a.id,
        precio: a.precio,
        rareza: a.rareza,
        saldo,
      });
    }
    pintar(`Usar-${a.id}`, `Sacar-${a.id}`);
    $("vestidor-aviso").textContent =
      resultado === "ok" ? `Canjeaste: ${a.nombre}.` : "No se pudo canjear.";
  };
  dialogo.addEventListener("close", () => {
    clearTimeout(animacion);
    probando = null;
    porCanjear = null;
  });

  return {
    abrir(mostrar: () => void) {
      $("vestidor-aviso").textContent = "";
      pintar();
      mostrar();
      animar();
    },
  };
}
