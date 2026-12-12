/** Une el tablero, las reglas y la interfaz (DOM) de /mango. */
import { mantenerCotizaciones } from "@/lib/cotizaciones-cliente";
import { limite, type Cotizaciones } from "@/lib/cotizaciones";
import {
  CASAS_MANGO,
  CLAVE,
  NOMBRES_MANGO,
  crearAlmacen,
  type CasaMango,
  type Estado,
} from "./guardado";
import {
  CADA_MS,
  anioDe,
  avanzar,
  elegirFrase,
  enZona,
  jugar,
  pool,
  proximoTurno,
  recorrido,
  reloj,
  type Avance,
  type Jugada,
} from "./logica";
import {
  ECONOMIA,
  bienvenida,
  cobrarPendiente,
  corregirFechas,
  diaDe,
} from "./economia";
import {
  TOQUES_EN_SILENCIO,
  anotar,
  progreso,
  revisarLogros,
  sinCobrar,
  type Contexto,
  esCapicua,
} from "./logros";
import { bitDeFrase, cuantasFrases } from "./frases";
import {
  abrirCofre,
  asegurar,
  cambiar as cambiarMision,
  quitarMate,
  registrar as registrarEnMisiones,
  visitar,
  type Cumplida,
  type Hecho,
  type Regreso,
} from "./misiones";
import { crearLibreta } from "./libreta-ui";
import {
  mejorar as mejorarNido,
  puedeMejorar as puedeMejorarNido,
} from "./nido";
import { paginasJugadas } from "./libreta";
import { crearNido } from "./nido-ui";
import { crearColecciones } from "./colecciones-ui";
import { crearEfemerides } from "./efemerides-ui";
import { crearAvisos } from "./avisos/ui";
import { DIAS_OFERTA } from "./avisos/reglas";
import {
  claveDe,
  entregar,
  fiestasActivas,
  sensibleDeHoy,
  type Fiesta,
  type Sensible,
} from "./efemerides";
import { COLECCIONES, type Coleccion } from "./colecciones";
import { crearMisiones } from "./misiones-ui";
import { hayMinijuegos } from "./minijuegos";
import { crearMinijuegos } from "./minijuegos-ui";
import { guionDe, versionDe, type Version } from "./cine";
import { crearCine } from "./cine-ui";
import { cambiaEn, dibujarSalto, duracion as duracionSalto } from "./salto";
import {
  DESTINOS,
  HORAS_PARA_RETOMAR,
  PRECIO,
  caducada,
  pagar,
  resolverPieza,
  terminar,
  tramo,
  type Motivo,
} from "./travesia";
import { crearTravesia } from "./travesia-ui";
import { crearTramos, decadaDeId } from "./tramos";
import {
  anioDeFicha,
  fijarEvento,
  parametrosDePrueba,
  sostenerEvento,
} from "./prueba";
import { DIAS_PRINCIPAL, cambiarPrincipal, esperaPrincipal } from "./ropero";
import { crearCargador, crearRopero, retratar } from "./ropero-ui";
import { PIEZAS } from "./vestir";
import {
  ajustarLienzo,
  dibujarMonedas,
  duracion,
  puntoDe,
  valorEn,
  type Imagenes,
  type Variante,
  type Vuelo,
} from "./premios";
import { crearRespaldo } from "./respaldo/cliente";
import { copiar, crearTransferir } from "./transferir";
import { PX_ANIO, crearEscena, tramoDe, xDeAnio, type Vista } from "./escena";
import type { Accesorio, Datos, Momento } from "./tipos";

declare global {
  interface Window {
    posthog?: { capture: (evento: string, datos?: object) => void };
  }
}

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

/** Texto corrido con montos en el medio */
type Texto = string | (string | Node)[];
const partes = (texto: Texto) => (typeof texto === "string" ? [texto] : texto);

/** Un monto: ícono de moneda y número; el lector de pantalla oye "monedas" */
const cifra = (valor: number | string) => [
  `${valor}`,
  crear("span", " monedas", "oculto"),
];
const monto = (valor: number | string) => {
  const caja = crear("span", "", "monto");
  const icono = crear("i", "", "moneda");
  icono.setAttribute("aria-hidden", "true");
  caja.append(icono, ...cifra(valor));
  return caja;
};

const medir = (evento: string, datos?: object) =>
  window.posthog?.capture(`mango_${evento}`, datos);

const pesos = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

/**
 * Una sola pestaña juega a la vez: la partida vive en `localStorage` y dos
 * pestañas que escriben juntas se pisan. Quien llega segundo ve un aviso y
 * puede pasar el juego a su pestaña; la anterior queda con el aviso.
 */
const CERRADURA = "mango-pestana";
const ROBAR = "mango.robar";

function avisoOtraPestana() {
  const dialogo = document.getElementById("m-otra") as HTMLDialogElement;
  // No se cierra: sin esta pestaña activa no hay nada que hacer acá
  dialogo.addEventListener("cancel", (e) => e.preventDefault());
  (document.getElementById("m-otra-usar") as HTMLButtonElement).onclick =
    () => {
      try {
        sessionStorage.setItem(ROBAR, "1");
      } catch {
        // Sin almacenamiento: igual se intenta
      }
      location.reload();
    };
  if (!dialogo.open) dialogo.showModal();
  dialogo.querySelector<HTMLElement>("h2")?.focus();
}

/**
 * true: esta pestaña es la que juega (o el navegador no puede avisar).
 *
 * El relevo es de común acuerdo: quien la pide avisa por un canal, la que juega
 * se recarga (entre una tarea y otra, nunca a mitad de un guardado) y su
 * cerradura se libera sola al descargar la página; recién entonces la toma la
 * otra. Así nunca hay dos pestañas escribiendo a la vez.
 */
async function adquirirPestana() {
  if (!navigator.locks) return true;
  let robar = false;
  try {
    robar = sessionStorage.getItem(ROBAR) === "1";
    sessionStorage.removeItem(ROBAR);
  } catch {
    // Sin almacenamiento: no se pide el relevo
  }
  const canal =
    typeof BroadcastChannel === "undefined"
      ? null
      : new BroadcastChannel(CERRADURA);
  let juega = false;
  if (canal)
    canal.onmessage = (e) => {
      if (e.data === "pedir" && juega) location.reload();
    };
  // Recargar o cerrar una pestaña libera la cerradura un instante después:
  // antes de decir que hay otra, se reintenta unas veces
  for (let intento = 0; ; intento++) {
    const tomada = await new Promise<boolean>((listo) => {
      // Sin canal no hay relevo de común acuerdo: la pestaña nueva espera
      const opciones: LockOptions =
        robar && canal ? { signal: limite(5000) } : { ifAvailable: true };
      if (robar && canal) canal.postMessage("pedir");
      navigator.locks
        .request(CERRADURA, opciones, (cerradura) => {
          juega = !!cerradura;
          listo(juega);
          // Mientras la pestaña viva, la cerradura es suya
          return cerradura ? new Promise<void>(() => {}) : undefined;
        })
        // Sin relevo a tiempo (la otra pestaña no contestó)
        .catch(() => listo(false));
    });
    if (tomada || robar || intento >= 3) return tomada;
    await new Promise((r) => setTimeout(r, 500));
  }
}

export async function iniciar(datos: Datos) {
  if (!(await adquirirPestana())) return avisoOtraPestana();
  const almacen = crearAlmacen();
  const { zona } = datos.manifiesto;
  const tramos = crearTramos(datos);
  const calmo = matchMedia("(prefers-reduced-motion: reduce)");

  // Atajos para revisar, solo fuera de producción: ?anio=1652&turno=20,
  // ?evento=1813-01 (fuerza esa historia en el próximo turno) y ?monedas=2000
  const prueba = parametrosDePrueba(
    location.hostname,
    location.search,
    datos.atajos,
  );
  const idForzado = prueba.get("evento");
  if (idForzado) await tramos.cargarDe(idForzado);
  const forzado = idForzado
    ? datos.eventos.find((e) => e.id === idForzado)
    : undefined;
  let estadoForzado: "por poner" | "pendiente" | "agotado" = "por poner";
  const anioPrueba =
    Number(prueba.get("anio")) || (forzado ? anioDeFicha(forzado, zona) : null);
  const cada = Number(prueba.get("turno")) * 1000 || CADA_MS;
  // ?monedas=2000: sube el saldo (entero, hasta el máximo del juego) para probar viajes y canjes
  const monedasPrueba = Math.min(
    Math.floor(Number(prueba.get("monedas")) || 0),
    ECONOMIA.saldoMaximo,
  );
  if (monedasPrueba > almacen.leer().monedas)
    almacen.cambiar((e) => {
      e.monedas = monedasPrueba;
    });

  let cotizaciones: Cotizaciones | null = null;
  let sinFuente = false;
  let anio: number | null = null;
  let venta: number | null = null;
  let listo = false;

  const vista: Vista = {
    mango: xDeAnio(
      (() => {
        // Un viaje en curso se retoma en su destino
        const t = almacen.leer().travesia;
        return t
          ? t.anios[Math.min(t.paso, 1)]
          : (almacen.leer().checkpoint?.anio ?? 1650);
      })(),
    ),
    camara: 0,
    caminando: false,
    atras: false,
    festejo: false,
    ropa: {},
    destello: 0,
    quieta: calmo.matches,
  };
  vista.camara = vista.mango;

  const lienzo = $<HTMLCanvasElement>("lienzo");
  let sucio = true;
  const escena = crearEscena(lienzo, datos, () => (sucio = true));

  // Forzar la personalidad para revisar (solo fuera de producción)
  const forzada = prueba.get("personalidad");
  const personalidadActual = () =>
    forzada && forzada in datos.frases ? forzada : almacen.leer().personalidad;
  const frase = (momento: Momento) => {
    const elegida = almacen.cambiar((e) => {
      const voz = personalidadActual();
      const lista = datos.frases[voz]?.[momento] ?? [];
      const elegida = elegirFrase(lista, e.dichas[momento]);
      e.dichas[momento] = elegida;
      const bit = bitDeFrase(datos.frases[voz], momento, elegida);
      if (bit !== null) e.leidas[voz] = (e.leidas[voz] ?? 0) | (1 << bit);
      return elegida;
    });
    registrarMision({ tipo: "frase" });
    return elegida;
  };

  /** Cuánto se aparta el reloj del equipo del servidor */
  /** Última hora confirmada por el servidor y el momento en que llegó */
  let servidor0 = 0;
  let t0 = 0;
  let confirmada = false;
  /**
   * La hora del servidor, corrida con el tiempo que pasó desde la consulta:
   * cambiar el reloj del equipo con la página abierta no la mueve. Sin
   * confirmar, la del equipo.
   */
  const ahoraReal = () => {
    if (confirmada) return servidor0 + (performance.now() - t0);
    // Sin confirmar, el reloj del equipo no puede pasar el último día conocido:
    // adelantarlo no abre un día nuevo (cupo, topes) antes de hablar con el servidor
    const e = almacen.leer();
    const conocido = Math.max(e.hoy?.dia ?? -1, e.visita, e.misiones.dia);
    return conocido > 0
      ? Math.min(Date.now(), (conocido + 1) * 86_400_000 + 3 * 3_600_000 - 1)
      : Date.now();
  };
  const contexto: Contexto = {
    get real() {
      return confirmada ? ahoraReal() : null;
    },
    accesorios: datos.accesorios,
    escenas: datos.manifiesto.escenas,
    frases: Object.fromEntries(
      Object.entries(datos.frases).map(([voz, f]) => [voz, cuantasFrases(f)]),
    ),
  };

  /** Globo sobre Mango. Con un diálogo abierto espera a que se cierre. */
  let apagarDicho = 0;
  let porDecir: Texto = "";
  const decir = (texto: Texto) => {
    const globo = $("dicho");
    clearTimeout(apagarDicho);
    if (document.querySelector("dialog[open]")) {
      porDecir = texto;
      globo.hidden = true;
      return;
    }
    porDecir = "";
    $("dicho-texto").replaceChildren(...partes(texto));
    globo.hidden = !texto.length;
    globo.classList.remove("entra");
    ubicarGlobo();
    globo.classList.add("entra");
    apagarDicho = window.setTimeout(() => (globo.hidden = true), 8000);
  };

  /**
   * La punta de la cola va sobre la cabeza de Mango. Si arriba no entra sin
   * tapar los controles, va al costado. Si Mango no está a la vista, se oculta.
   */
  function ubicarGlobo() {
    const globo = $("dicho");
    if (globo.hidden) return;
    const marco = lienzo.parentElement!.getBoundingClientRect();
    const { x, y } = escena.cabeza(vista);
    globo.style.visibility = x < 0 || x > marco.width ? "hidden" : "";
    const cajas = (selector: string) =>
      [...document.querySelectorAll<HTMLElement>(selector)]
        .map((el) => el.getBoundingClientRect())
        // Los avisos escondidos para la vista miden 1 px
        .filter((c) => c.height > 2);
    // Los avisos del medio (como "en desarrollo") tampoco se tapan
    const arriba = cajas(".arriba .tarjeta, .arriba .redondo, .medio > *");
    const piso =
      Math.min(...cajas(".barra, .flotantes > *").map((c) => c.top)) -
      marco.top -
      4;
    /** Primer alto libre de controles para esa franja horizontal */
    const techo = (izq: number, ancho: number) =>
      Math.max(
        4,
        ...arriba
          .filter(
            (c) =>
              c.left - marco.left < izq + ancho && c.right - marco.left > izq,
          )
          .map((c) => c.bottom - marco.top + 4),
      );
    const entre = (v: number, min: number, max: number) =>
      Math.max(min, Math.min(max, v));

    globo.classList.remove("globo--lado");
    globo.style.maxWidth = "";
    globo.style.left = "0px";
    let { offsetWidth: w, offsetHeight: h } = globo;
    let left = entre(x - w / 2, 12, marco.width - w - 12);
    let top = y - 21 - h;
    if (top >= techo(left, w)) {
      globo.style.setProperty("--cola", `${entre(x - left, 24, w - 24)}px`);
    } else {
      globo.classList.add("globo--lado");
      // 15 px de margen para la cola, que apunta a la cara
      const aLaDerecha = Math.max(120, marco.width - x - 34 - 15 - 12);
      globo.style.maxWidth = `${Math.min(300, aLaDerecha)}px`;
      globo.style.left = `${x + 34}px`;
      ({ offsetWidth: w, offsetHeight: h } = globo);
      left = x + 34;
      const minimo = techo(left + 15, w);
      top = entre(y + 25 - h / 2, minimo, piso - h);
      // Si al costado tampoco entra sin salirse o tapar algo, no se muestra
      if (left + 15 + w > marco.width - 4 || minimo > piso - h)
        globo.style.visibility = "hidden";
    }
    globo.style.left = `${Math.round(left)}px`;
    globo.style.top = `${Math.round(top)}px`;
  }

  /** Globo dentro de un diálogo, con la cara de Mango */
  const globoEn = (id: string, texto: string) => {
    $(`${id}-texto`).textContent = texto;
    $(id).hidden = !texto;
  };

  let probando: Accesorio | null = null;

  let porContar: Avance | null = null;

  // --- Recorrido (caminata y salto en el tiempo) ---
  let viaje: {
    tramos: ReturnType<typeof recorrido>;
    inicio: number;
  } | null = null;

  const llegar = () => {
    viaje = null;
    vista.caminando = false;
    vista.atras = false;
    vista.destello = 0;
    const t = almacen.leer().travesia;
    if (t) vista.mango = vista.camara = xDeAnio(t.anios[Math.min(t.paso, 1)]);
    else if (anio !== null) vista.mango = vista.camara = xDeAnio(anio);
    $("saltear").hidden = true;
    sucio = true;
    // El resumen espera a que Mango llegue
    if (porContar) resumen(porContar);
  };

  const viajar = (desde: number, hasta: number) => {
    const tramos = recorrido(desde, hasta);
    if (!tramos.length || calmo.matches) return llegar();
    viaje = { tramos, inicio: performance.now() };
    $("saltear").hidden = false;
  };

  const moverViaje = (ahora: number) => {
    if (!viaje) return;
    let t = ahora - viaje.inicio;
    for (const [i, tramo] of viaje.tramos.entries()) {
      if (t < tramo.ms) {
        const p = t / tramo.ms;
        const a = tramo.desde + (tramo.hasta - tramo.desde) * p;
        vista.mango = vista.camara = xDeAnio(a);
        vista.caminando = true;
        vista.atras = tramo.hasta < tramo.desde;
        // Destello entre los dos tramos del salto
        const salto = viaje.tramos.length > 1;
        const resto = tramo.ms - t;
        vista.destello = !salto
          ? 0
          : Math.max(0, 1 - (i === 0 ? resto : t) / 450);
        sucio = true;
        return;
      }
      t -= tramo.ms;
    }
    llegar();
  };

  // --- Eventos por tramos ---
  /** Años que tienen que estar cargados para retomar lo que hay en juego */
  function aniosEnJuego(estado: Estado, nuevo: number, antes: number | null) {
    const t = estado.travesia;
    const decada = (id: string) => decadaDeId(id) ?? nuevo;
    const anios = [
      nuevo,
      antes ?? estado.checkpoint?.anio ?? nuevo,
      estado.pendiente?.anio ?? nuevo,
      ...(t ? t.anios : []),
      ...(t ? t.eventos.flatMap((id) => [decada(id), decada(id) + 9]) : []),
      ...(estado.pendiente
        ? [decada(estado.pendiente.id), decada(estado.pendiente.id) + 9]
        : []),
    ];
    return [Math.min(...anios), Math.max(...anios)] as const;
  }
  function tramosListos(estado: Estado, nuevo: number, antes: number | null) {
    return tramos.listo(...aniosEnJuego(estado, nuevo, antes));
  }
  let esperandoTramos = false;
  function aguardarTramos(
    estado: Estado,
    nuevo: number,
    antes: number | null,
    seguir: () => void,
  ) {
    if (esperandoTramos) return;
    esperandoTramos = true;
    void tramos.cargar(...aniosEnJuego(estado, nuevo, antes)).then((ok) => {
      // Sin conexión con los archivos del juego: se reintenta en un rato
      if (ok) esperandoTramos = false;
      else setTimeout(() => (esperandoTramos = false), 5000);
      setTimeout(seguir, ok ? 0 : 5000);
    });
  }

  // --- Cotización y año ---
  /** `eco`: reacciona a otra pestaña, así que no vuelve a escribir */
  function actualizar(eco = false) {
    const estado = almacen.leer();
    const dato = cotizaciones?.casas[estado.casa];
    venta = anioPrueba ?? dato?.venta ?? null;
    const antes = anio;
    const nuevo = venta === null ? null : anioDe(venta);
    // Los eventos de las épocas lejanas se bajan al llegar; hasta entonces no
    // se corre ningún turno (se perderían) ni se cambia de año
    if (nuevo !== null && !tramosListos(estado, nuevo, antes)) {
      aguardarTramos(estado, nuevo, antes, () => actualizar(eco));
      return;
    }
    anio = nuevo;
    // Cerca del borde de un tramo se baja el que viene, sin esperar
    if (nuevo !== null) tramos.precargar(nuevo - 3, nuevo + 3);
    // De viaje, lo que se ve de la cotización y el punto guardado no cambian
    if (estado.travesia) {
      const punto = estado.checkpoint;
      if (punto) {
        $("venta").textContent = `$${pesos.format(punto.venta)}`;
        $("fuente").textContent =
          `Dólar ${NOMBRES_MANGO[punto.casa].toLowerCase()} · venta`;
      }
      return pintarEstado();
    }
    const nombre = NOMBRES_MANGO[estado.casa];
    $("venta").textContent =
      venta === null ? "Sin cotización" : `$${pesos.format(venta)}`;
    $("fuente").textContent = `Dólar ${nombre.toLowerCase()} · venta`;
    const aviso = $("sin-fuente");
    aviso.hidden = !sinFuente || anioPrueba !== null;
    aviso.textContent = dato
      ? `Sin conexión con la cotización. Valor del ${new Date(dato.fecha).toLocaleDateString("es-AR")}.`
      : "No pude traer la cotización. Probá de nuevo en un rato.";
    $<HTMLSelectElement>("casa").value = estado.casa;
    if (anio === null) return;

    if (anio !== antes) {
      const desde = antes ?? estado.checkpoint?.anio ?? anio;
      const volviendo = antes === null && estado.checkpoint !== null;
      viajar(desde, anio);
      if (desde !== anio) decir(frase(volviendo ? "volver" : "epoca"));
      else if (volviendo) decir(frase("volver"));
      if (!enZona(anio, zona)) medir("zona_en_desarrollo", { anio });
      sucio = true;
    }
    if (eco) return pintarEstado();
    // Viajar con cada cotización cuenta para un logro
    revisar((e) => {
      if (!e.casas.includes(e.casa) && dato) e.casas.push(e.casa);
      const antes = e.checkpoint;
      if (antes?.casa === e.casa) e.caminado += Math.abs(anio! - antes.anio);
      else if (antes?.anio === anio) anotar(e, "mismo-anio-otro-dolar");
      if (anio !== null && esCapicua(anio)) anotar(e, "capicua");
    });
    const primera = !listo;
    listo = true;
    const checkpoint = {
      casa: estado.casa,
      venta: venta!,
      anio,
      momento: Date.now(),
    };
    // Primero los turnos perdidos (usan el checkpoint viejo), después se pisa
    turnos(primera ? (estado.checkpoint?.anio ?? anio) : anio);
    almacen.cambiar((e) => (e.checkpoint = checkpoint));
    pintarEstado();
  }

  // --- Eventos ---
  const eventoDe = (id: string) => datos.eventos.find((e) => e.id === id);

  function turnos(desde: number) {
    const actual = anio;
    if (!listo || actual === null || document.visibilityState === "hidden")
      return;
    // Con un evento abierto no se corre el turno: se pisaría lo que elegís
    if ($<HTMLDialogElement>("evento").open) return;
    const estado = almacen.leer();
    if (estado.travesia) return;
    // Revisión: la historia pedida con ?evento= pasa a ser la del turno
    // si puede salir en el año actual. En ese caso, ningún turno la reemplaza.
    if (
      forzado &&
      estadoForzado !== "agotado" &&
      estado.tutorial &&
      pool([forzado], actual, zona).length
    ) {
      if (estadoForzado === "por poner") {
        estadoForzado = "pendiente";
        if (almacen.cambiar((e) => fijarEvento(e, forzado.id, actual)))
          return pintarEstado();
      }
      if (
        almacen.cambiar((e) =>
          sostenerEvento(e, forzado.id, actual, Date.now(), cada),
        )
      )
        return;
    }
    // El primer sorteo normal puede volver a elegir la misma ficha.
    if (estadoForzado === "pendiente") estadoForzado = "agotado";
    const pasado = Date.now() - estado.ultimo;
    if (!estado.tutorial || (pasado >= 0 && pasado < cada)) return;
    const avance = almacen.cambiar((e) =>
      avanzar(e, Date.now(), {
        eventos: datos.eventos,
        zona,
        desde,
        hasta: actual,
        cada,
        cobro: ahoraReal(),
      }),
    );
    if (avance) revisar();
    if (avance && avance.acumulados.length > 0) {
      if (viaje) porContar = avance;
      else resumen(avance);
    }
    pintarEstado();
  }

  function resumen({ acumulados, monedas }: Avance) {
    porContar = null;
    const n = acumulados.length;
    $("resumen-total").textContent =
      n === 1
        ? "Pasó 1 cosa y Mango siguió su camino."
        : `Pasaron ${n} cosas y Mango siguió su camino.`;
    // Los sensibles no se destacan
    const titulos = [
      ...new Set(
        acumulados
          .map((a) => eventoDe(a.id))
          .filter((e) => e && !e.sensible)
          .map((e) => e!.titulo),
      ),
    ].slice(-3);
    $("resumen-lista").replaceChildren(...titulos.map((t) => crear("li", t)));
    $("resumen-monedas").replaceChildren(
      ...(monedas ? ["Juntaste ", monto(monedas), "."] : []),
    );
    $("resumen-sigue").hidden = !almacen.leer().pendiente;
    globoEn("resumen-globo", frase("volver"));
    abrir("resumen");
    volarMonedas(
      "resumen",
      [{ variante: "resumen", cantidad: monedas }],
      "resumen-monedas",
    );
  }

  function pendiente() {
    const p = almacen.leer().pendiente;
    if (!p || anio === null) return null;
    const evento = eventoDe(p.id);
    // Si cambiaste de época, ese evento ya no corresponde
    return evento && pool([evento], anio, zona).length ? evento : null;
  }

  /**
   * Solo en pruebas: `?evento=X&cine=completa|sobria|corta` fuerza la
   * cinemática de esa ficha (siempre, sin mirar si ya se vio)
   */
  const cineForzado = ((): Version | null => {
    const pedido = prueba.get("cine");
    if (!idForzado || !pedido) return null;
    if (pedido === "sobria") return { largo: "completa", sobrio: true };
    if (pedido === "completa") return { largo: "completa", sobrio: false };
    if (pedido === "corta") return { largo: "corta", sobrio: false };
    return null;
  })();
  const conCine = (e: { id: string; cine?: unknown }) =>
    !!e.cine || (cineForzado !== null && e.id === idForzado);
  /** La cinemática de los eventos; se crea cuando está el tablero */
  let cine: ReturnType<typeof crearCine> | null = null;
  /** Historias cuya cinemática ya arrancó en esta pantalla: no se repite sola */
  const cineIniciada = new Set<string>();
  /** El evento que muestra el diálogo, para cerrarlo si otra pestaña lo resolvió */
  let eventoAbierto: string | null = null;
  /** Qué sigue cuando se cierra el evento de un viaje */
  let despuesDelEvento: (() => void) | null = null;
  $<HTMLDialogElement>("evento").addEventListener("close", () => {
    eventoAbierto = null;
    cine?.cerrar();
    const sigue = despuesDelEvento;
    despuesDelEvento = null;
    if (sigue) setTimeout(sigue);
    // En un viaje el foco no queda en el aire: va a Volver (ya activo) o a Ver
    else if (almacen.leer().travesia)
      setTimeout(() => {
        const ae = document.activeElement;
        if (ae && ae !== document.body) return;
        const volver = $<HTMLButtonElement>("viajando-boton");
        const ver = $("ver-evento");
        if (!$("viajando").hidden && !volver.disabled) volver.focus();
        else if (!ver.hidden) ver.focus();
        else if (!$("viajando").hidden) volver.focus();
      });
  });

  /** El evento que toca: el del viaje en curso o el del turno */
  function eventoActual() {
    const t = almacen.leer().travesia;
    if (t) {
      // Un viaje retomado no avanza hasta comprobar con el servidor que sigue vigente
      if (!confirmada) return null;
      const evento = t.paso < 2 ? eventoDe(t.eventos[t.paso]) : undefined;
      return evento
        ? { evento, viaje: { anio: t.anios[t.paso], pieza: t.piezas[t.paso] } }
        : null;
    }
    const evento = pendiente();
    return evento ? { evento, viaje: undefined } : null;
  }

  function mostrarEvento() {
    const actual = eventoActual();
    if (!actual) return;
    const { evento, viaje: enViaje } = actual;
    eventoAbierto = evento.id;
    // El año del turno, antes de que jugarlo borre el evento pendiente
    const anioDelEvento = almacen.leer().pendiente?.anio ?? anio ?? 0;
    $("evento-cerrar").textContent = "Seguir";
    $("evento-titulo").textContent = evento.titulo;
    $("evento-intro").textContent = evento.intro;
    globoEn(
      "evento-globo",
      evento.sensible || evento.azar ? "" : frase("evento"),
    );
    globoEn("evento-extra", "");
    $("evento-premio").textContent = "";
    $("evento-cerrar").hidden = true;
    $("evento-despues").hidden = !!enViaje;
    $("evento-desenlace").textContent = "";
    $("evento-suerte").textContent = "";
    $("evento-logro").textContent = "";
    tanda++;
    saldoEn("evento", null);
    const opciones = $("evento-opciones");
    opciones.hidden = false;
    opciones.replaceChildren(
      ...evento.opciones.map((opcion, i) => {
        const boton = crear("button", opcion.texto, "opcion");
        boton.type = "button";
        boton.onclick = async () => {
          // Una sola respuesta por evento, también entre pestañas
          for (const b of opciones.querySelectorAll("button"))
            b.disabled = true;
          eventoAbierto = null;
          let antes = 0;
          let logrados: Datos["logros"] = [];
          const jugada = await exclusivo(() =>
            almacen.cambiar((e) => {
              antes = e.monedas;
              // En un viaje, que sea justo el evento que toca y que siga vigente
              const sigue =
                !enViaje ||
                (e.travesia?.eventos[e.travesia.paso] === evento.id &&
                  confirmada &&
                  !caducada(e.travesia, ahoraReal()));
              const hecha = sigue
                ? jugar(
                    e,
                    evento,
                    datos.accesorios,
                    Math.random,
                    ahoraReal(),
                    enViaje && {
                      anio: enViaje.anio,
                      // Si ya la canjeaste, otra del destino o nada
                      pieza: resolverPieza(
                        e,
                        e.travesia!.paso,
                        datos.accesorios,
                      ),
                    },
                    datos.manifiesto.escenas,
                  )
                : null;
              if (hecha && enViaje && e.travesia) {
                e.travesia.paso += 1;
                e.travesia.ganado += Object.values(hecha.monedas).reduce(
                  (a, b) => a + b,
                  0,
                );
              }
              // Sin carteles ni premios de logros tras lo sensible, la pandemia o el trueque
              if (hecha && !evento.sinAzar && !evento.sensible && !evento.azar)
                logrados = revisarLogros(
                  e,
                  datos.logros,
                  ahoraReal(),
                  contexto,
                );
              return hecha;
            }),
          );
          // Ya se jugó en otra pestaña
          if (!jugada) return $<HTMLDialogElement>("evento").close();
          medirLogros(logrados);
          detectarColecciones();
          if (!evento.sinAzar && !evento.sensible && !evento.azar)
            pensarOferta();
          if (!evento.sinAzar)
            registrarMision({
              tipo: "evento",
              anio: enViaje ? enViaje.anio : anioDelEvento,
              voz: almacen.leer().personalidad,
            });
          const { suerte } = jugada;
          medir("evento", {
            id: evento.id,
            opcion: i + 1,
            suerte,
            monedas: Object.values(jugada.monedas).reduce((a, b) => a + b, 0),
            saldo: almacen.leer().monedas,
          });
          opciones.hidden = true;
          cine?.resuelto();
          $("evento-despues").hidden = true;
          const desenlace = $("evento-desenlace");
          desenlace.textContent =
            suerte === false ? opcion.sinSuerte : opcion.desenlace;
          if (evento.cierre)
            desenlace.append(
              document.createElement("br"),
              document.createElement("br"),
              evento.cierre,
            );
          $("evento-suerte").replaceChildren(
            ...contarMonedas(jugada, evento.sensible || !!evento.azar),
          );
          // En lo sensible, la pandemia y el trueque Mango no dice nada
          globoEn(
            "evento-globo",
            evento.sensible || evento.sinAzar || evento.azar
              ? ""
              : frase(suerte ? "desenlace" : "sinSuerte"),
          );
          const accesorio = datos.accesorios.find(
            (a) => a.id === jugada.accesorio,
          );
          if (accesorio) {
            $("evento-premio").replaceChildren(
              cartel(
                "accesorio",
                imagenDe(accesorio),
                "Ganaste",
                accesorio.nombre,
              ),
            );
            globoEn("evento-extra", frase("accesorio"));
          }
          $("evento-logro").replaceChildren(...logrados.map(cartelLogro));
          const { monedas } = jugada;
          // Bono, racha y premios de logros: todo lo que no es del evento
          const extra = almacen.leer().monedas - antes - monedas.evento;
          // En una batalla las monedas se cuentan, pero no vuelan
          if (!evento.sensible)
            volarMonedas(
              "evento",
              [
                { variante: "evento", cantidad: monedas.evento },
                { variante: "bono", cantidad: extra },
              ],
              "evento-desenlace",
            );
          vista.festejo =
            !evento.sensible && !evento.azar && !!suerte && !calmo.matches;
          $("evento-cerrar").hidden = false;
          if (enViaje) {
            // Seguir en la escena: el otro evento y la vuelta los elige el jugador
            $("evento-cerrar").textContent = "Cerrar";
          }
          $("evento-cerrar").focus();
          pintarEstado();
        };
        return boton;
      }),
    );
    // Con cinemática (una historia con escena propia o un hito): arranca sola;
    // en un viaje, el evento sigue como siempre
    const version =
      cine && !enViaje
        ? evento.id === idForzado && cineForzado
          ? cineForzado
          : versionDe(evento, almacen.leer().cines)
        : null;
    abrir("evento");
    if (cine && version) {
      cineIniciada.add(evento.id);
      cine.reproducir(
        version,
        guionDe(
          evento,
          datos.manifiesto.fondos.find((f) => f.id === evento.escena)?.lugar,
          anioDelEvento,
          tramoDe(datos, anioDelEvento)?.lugar,
        ),
      );
    }
  }

  /** Empieza sola la cinemática de la historia que toca, si la pantalla está libre */
  function arrancarCine() {
    if (!cine || cine.activa() || viaje !== null || salto !== null) return;
    const actual = eventoActual();
    if (!actual || actual.viaje) return;
    const { evento } = actual;
    if (!conCine(evento) || cineIniciada.has(evento.id)) return;
    if (!almacen.leer().tutorial || document.visibilityState === "hidden")
      return;
    // Nunca encima de otra cosa: espera a que la pantalla principal quede libre
    if (dialogos().some((d) => d.open)) return;
    mostrarEvento();
  }
  let cineEnEspera = 0;
  /** Un instante después, para que los avisos de cierre corran primero */
  function pedirCine() {
    if (cineEnEspera) return;
    cineEnEspera = window.setTimeout(() => {
      cineEnEspera = 0;
      arrancarCine();
    }, 500);
  }
  const cineAutomatico = (actual: ReturnType<typeof eventoActual>) =>
    !!actual &&
    !actual.viaje &&
    conCine(actual.evento) &&
    !cineIniciada.has(actual.evento.id);

  /** Lo que entró al jugar; vacío en los eventos sin azar */
  function contarMonedas({ suerte, monedas }: Jugada, sobrio = false) {
    if (suerte === null) return [];
    const { evento, bono, racha } = monedas;
    const texto: (string | Node)[] = [
      // Sin pago (batallas, pandemia, trueque): sin texto de suerte ni de monedas
      ...(sobrio
        ? []
        : suerte
          ? evento
            ? ["Hubo suerte: ", monto(`+${evento}`), "."]
            : ["Hubo suerte."]
          : ["Esta vez no hubo suerte. No perdés nada."]),
      ...(bono ? [" Primer evento del día: ", monto(`+${bono}`), "."] : []),
      ...(racha ? [" Racha: ", monto(`+${racha}`), "."] : []),
    ];
    const estado = almacen.leer();
    if (estado.monedas >= ECONOMIA.saldoMaximo)
      texto.push(" Llegaste al máximo que podés juntar.");
    else if ((estado.hoy?.ganado ?? 0) >= ECONOMIA.topeDiario)
      texto.push(" Ya juntaste el máximo de hoy.");
    return texto;
  }

  // --- Premios: monedas que vuelan y carteles ---
  let sprites: Promise<Imagenes> | null = null;
  const cargarSprites = () =>
    (sprites ??= Promise.all(
      (["moneda-giro", "brillo", "numeros"] as const).map(async (nombre) => {
        const img = new Image();
        img.src = `/mango/premios/${nombre}.png`;
        await img.decode();
        return [nombre, img] as const;
      }),
    ).then((pares) => Object.fromEntries(pares) as unknown as Imagenes));

  /** El ícono ya está al lado; solo se reescribe si cambió */
  function ponerSaldo(el: HTMLElement, valor: number) {
    if (el.dataset.valor === String(valor)) return;
    el.dataset.valor = String(valor);
    el.replaceChildren(...cifra(valor));
  }

  const saldoEn = (dialogo: string, monedas: number | null) => {
    const caja = $(`${dialogo}-saldo`);
    caja.hidden = monedas === null;
    ponerSaldo(caja.lastElementChild as HTMLElement, monedas ?? 0);
  };

  /** Cada tanda reemplaza a la anterior */
  let tanda = 0;
  async function volarMonedas(
    dialogo: "evento" | "resumen",
    partes: { variante: Variante; cantidad: number }[],
    origen: string,
  ) {
    const esta = ++tanda;
    const total = partes.reduce((suma, p) => suma + p.cantidad, 0);
    const final = almacen.leer().monedas;
    saldoEn(dialogo, total ? final - total : null);
    if (!total) return;
    const img = await cargarSprites().catch(() => null);
    const caja = $<HTMLDialogElement>(dialogo);
    const lienzoPremio = $<HTMLCanvasElement>(`${dialogo}-lienzo`);
    let base = final - total;
    for (const parte of partes) {
      if (!img || esta !== tanda || !caja.open || !parte.cantidad) continue;
      // Sin mover lo que se está mirando: el lienzo va sobre la parte visible
      lienzoPremio.style.top = `${caja.scrollTop}px`;
      const g = ajustarLienzo(lienzoPremio);
      const [ox, oy] = puntoDe(lienzoPremio, $(origen));
      const vuelo: Vuelo = {
        ...parte,
        desde: [ox, Math.max(30, Math.min(lienzoPremio.height - 10, oy))],
        hasta: puntoDe(lienzoPremio, $(`${dialogo}-saldo`).firstElementChild!),
        reducido: calmo.matches,
      };
      await new Promise<void>((listo) => {
        const inicio = performance.now();
        const paso = (ahora: number) => {
          const t = ahora - inicio;
          g.clearRect(0, 0, lienzoPremio.width, lienzoPremio.height);
          if (esta !== tanda || !caja.open || t >= duracion(vuelo))
            return listo();
          dibujarMonedas(g, img, t, vuelo);
          saldoEn(dialogo, base + valorEn(t, vuelo));
          requestAnimationFrame(paso);
        };
        requestAnimationFrame(paso);
      });
      lienzoPremio.style.top = "0px";
      base += parte.cantidad;
    }
    if (esta === tanda) saldoEn(dialogo, final);
  }

  function cartel(
    tipo: "logro" | "accesorio",
    imagen: string,
    sobre: string,
    nombre: string,
    pago = "",
    nota = "",
  ) {
    const caja = crear("div", "", `premio premio--${tipo} entra`);
    const arte = crear("div", "", "premio__arte");
    const img = crear("img");
    img.src = imagen;
    img.alt = "";
    img.width = 96;
    img.height = tipo === "logro" ? 96 : 72;
    arte.append(img);
    const texto = crear("div");
    texto.append(crear("small", sobre), crear("strong", nombre));
    if (pago) {
      const linea = crear("span", "", "premio__pago");
      linea.append(crear("i", "", "moneda"), ...cifra(pago));
      texto.append(linea);
      if (nota) texto.append(crear("small", nota));
    }
    caja.append(arte, texto);
    return caja;
  }

  /** La pieza para el cartel: su dibujo, o Mango con ella puesta */
  function imagenDe(a: Accesorio) {
    if (a.sprite) return `/mango/sprites/${a.sprite}-frente.png`;
    const icono = PIEZAS[a.id]?.icono;
    if (icono) return `/mango/accesorios/${icono}`;
    const lienzo = document.createElement("canvas");
    retratar(lienzo, cargarVestido, { [a.espacio]: a.id }, datos.accesorios);
    return lienzo.toDataURL();
  }
  const cargarVestido = crearCargador(() => {});

  /** Logros cuyo premio quedó sin cobrar, por el tope o el saldo */
  let pendientes = new Set<string>();

  function cartelColeccion(c: Coleccion) {
    const arte = PIEZAS[c.legendario]?.icono;
    return cartel(
      "accesorio",
      arte
        ? `/mango/accesorios/${arte}`
        : "/mango/premios/insignias/una-coleccion.png",
      `Colección ${c.nombre} completa`,
      `Ganaste: ${datos.accesorios.find((a) => a.id === c.legendario)?.nombre ?? ""}`,
    );
  }

  function cartelLogro(l: Datos["logros"][number]) {
    const pendiente = pendientes.has(l.id);
    const regalo = datos.accesorios.find((a) => a.id === l.pieza);
    const aviso = cartel(
      "logro",
      `/mango/premios/insignias/${l.id}.png`,
      "Logro conseguido",
      l.nombre,
      l.monedas ? (pendiente ? `${l.monedas}` : `+${l.monedas}`) : "",
      !pendiente
        ? ""
        : almacen.leer().monedas >= ECONOMIA.saldoMaximo
          ? "Pendiente: entra cuando gastes"
          : "Pendiente: entra otro día",
    );
    if (regalo)
      aviso.lastElementChild!.append(
        crear("small", `Ganaste: ${regalo.nombre}`),
      );
    return aviso;
  }

  addEventListener("resize", () => ubicarCarteles());
  // Cuando aparece o se va «¡Pasó algo! Ver», la barra cambia de alto
  new ResizeObserver(() => ubicarCarteles()).observe(
    document.querySelector(".abajo")!,
  );
  // Cuando un cartel se va, el que esperaba ocupa su lugar
  new MutationObserver(() => ubicarCarteles()).observe($("carteles"), {
    childList: true,
  });
  /**
   * Avisos de misión: sus 5 s corren solo mientras se ven en el tablero (sin
   * diálogo encima y por arriba de la barra). Si dejan de verse, se frenan.
   */
  interface Vida {
    restante: number;
    desde: number | null;
    id: number | undefined;
    sacar: () => void;
  }
  const vidas = new WeakMap<HTMLElement, Vida>();
  // Al cerrarse un diálogo, los avisos que esperaban se ven de nuevo
  document.addEventListener("close", () => ubicarCarteles(), true);
  function ubicarCarteles() {
    const arriba = document.querySelector<HTMLElement>(".arriba")!;
    const carteles = $("carteles");
    // La tarjeta de viaje ocupa la fila del medio salvo cuando va al costado.
    const medio = document.querySelector<HTMLElement>(".medio")!;
    const inicio = Math.max(
      arriba.offsetTop + arriba.offsetHeight,
      $("viajando").hidden ? 0 : medio.offsetTop + medio.offsetHeight,
    );
    carteles.style.top = `${inicio + 8}px`;
    // Los avisos no pasan sobre los accesos: el que no entra espera
    const limite =
      document.querySelector(".abajo")!.getBoundingClientRect().top - 4;
    for (const aviso of carteles.children as Iterable<HTMLElement>) {
      const entra = aviso.getBoundingClientRect().bottom <= limite;
      aviso.style.visibility = entra ? "" : "hidden";
      const vida = vidas.get(aviso);
      if (!vida) continue;
      const seVe = entra && !document.querySelector("dialog[open]");
      if (seVe && vida.desde === null) {
        vida.desde = performance.now();
        vida.id = window.setTimeout(vida.sacar, vida.restante);
      } else if (!seVe && vida.desde !== null) {
        clearTimeout(vida.id);
        vida.restante -= performance.now() - vida.desde;
        vida.desde = null;
      }
    }
  }

  const medirLogros = (nuevos: Datos["logros"]) => {
    pendientes = new Set([
      ...pendientes,
      ...sinCobrar(nuevos, almacen.leer().porCobrar),
    ]);
    for (const l of nuevos) medir("logro", { id: l.id, secreto: l.secreto });
  };

  /** Anota lo que pasó, cobra los logros que se cumplan y avisa */
  function revisar(cambio?: (estado: Estado) => void) {
    const nuevos = almacen.cambiar((e) => {
      cambio?.(e);
      return revisarLogros(e, datos.logros, ahoraReal(), contexto);
    });
    medirLogros(nuevos);
    detectarColecciones();
    porAvisar.push(...nuevos);
    avisarLogros();
    coleccionesAbrir.refrescar();
  }

  /**
   * Colecciones cuyo legendario ya se avisó. Se arranca con las que ya estaban
   * completas: cualquier camino que las complete (evento, viaje, canje, cofre)
   * pasa por `detectarColecciones` y avisa una sola vez.
   */
  const coleccionesVistas = new Set(
    COLECCIONES.filter((c) =>
      almacen.leer().accesorios.includes(c.legendario),
    ).map((c) => c.id),
  );
  function detectarColecciones() {
    const tiene = almacen.leer().accesorios;
    for (const c of COLECCIONES) {
      if (coleccionesVistas.has(c.id) || !tiene.includes(c.legendario))
        continue;
      coleccionesVistas.add(c.id);
      medir("coleccion", { id: c.id });
      porColecciones.push(c);
    }
  }

  /** Con un diálogo abierto los carteles esperan: quedarían tapados */
  let porAvisar: Datos["logros"] = [];
  let porColecciones: Coleccion[] = [];
  /** Los que no entraron en pantalla: se cuentan en un solo renglón */
  let demas = 0;
  let renglon: HTMLElement | null = null;
  let apagarRenglon = 0;
  function avisarLogros() {
    if (
      (!porAvisar.length && !porColecciones.length) ||
      document.querySelector("dialog[open]")
    )
      return;
    const caja = $("carteles");
    // En pantallas bajas, uno por vez: no se tapa a Mango
    const lugar = innerHeight < 500 ? 1 : 2;
    const avisos = [
      ...porColecciones.map((c) => () => cartelColeccion(c)),
      ...porAvisar.map((l) => () => cartelLogro(l)),
    ];
    // Las colecciones no se resumen: si no entran, esperan su lugar
    const esperan: Coleccion[] = [];
    for (const [i, hacer] of avisos.entries()) {
      if (caja.querySelectorAll(".premio").length >= lugar) {
        if (i < porColecciones.length) esperan.push(porColecciones[i]);
        else demas += 1;
        continue;
      }
      const aviso = hacer();
      const sacar = () => {
        clearTimeout(vidas.get(aviso)?.id);
        aviso.remove();
        // El que no entraba (pantalla baja) aparece al irse el anterior
        ubicarCarteles();
        avisarLogros();
      };
      aviso.onclick = sacar;
      caja.append(aviso);
      // Sus 5 s corren desde que se ve, no desde que se agrega
      vidas.set(aviso, { restante: 5000, desde: null, id: undefined, sacar });
    }
    porAvisar = [];
    porColecciones = esperan;
    if (demas) {
      renglon ??= crear("p", "", "tarjeta nota");
      renglon.textContent = `Y ${demas} ${demas === 1 ? "aviso" : "avisos"} más: miralos en ★ y en Más › Colecciones.`;
      caja.append(renglon);
      clearTimeout(apagarRenglon);
      apagarRenglon = window.setTimeout(() => {
        renglon?.remove();
        renglon = null;
        demas = 0;
      }, 5000);
    }
    ubicarCarteles();
  }

  // --- Estado visible ---
  function pintarEstado() {
    const estado = almacen.leer();
    vista.ropa = probando
      ? { ...estado.ropa, [probando.espacio]: probando.id }
      : estado.ropa;
    pintarPrincipal();
    pintarMisiones();
    $("saldo").hidden = !estado.tutorial;
    ponerSaldo($("saldo-n"), estado.monedas);
    sucio = true;
    const centro = Math.floor(vista.camara / PX_ANIO);
    const mirando = Math.abs(vista.camara - vista.mango) > PX_ANIO;
    const viaje = estado.travesia;
    const visible = mirando
      ? centro
      : viaje
        ? viaje.anios[Math.min(viaje.paso, 1)]
        : anio;
    $("volver").hidden = !mirando || viaje !== null;
    const extremo =
      visible === null
        ? null
        : visible === 1580
          ? "visto-1580"
          : // Los extremos de la primera zona (1580-1799): no cambian al sumar épocas
            visible === 1799
            ? "visto-1799"
            : null;
    if (extremo && estado.tutorial && !estado.hitos.includes(extremo))
      revisar((e) => anotar(e, extremo));
    poner(
      "anio-titulo",
      mirando
        ? "Estás mirando el año"
        : viaje
          ? "De viaje en el año"
          : "Mango está en el año",
    );
    poner("anio", visible === null ? "…" : String(visible));

    const activo = visible !== null && enZona(visible, zona);
    // «Mientras tanto»: mientras la historia está pendiente, su propio fondo
    // (el lienzo solo lo usa si la cámara está cerca de Mango)
    const enPendiente = viaje ? null : pendiente();
    vista.escenaFija = enPendiente?.escena ?? null;
    const lugar =
      enPendiente?.escena && !mirando
        ? datos.manifiesto.fondos.find((f) => f.id === enPendiente.escena)
            ?.lugar
        : tramoDe(datos, visible ?? 0)?.lugar;
    poner(
      "lugar",
      visible === null
        ? "Buscando la cotización"
        : activo && lugar
          ? lugar
          : "Zona en desarrollo",
    );

    const fuera = !viaje && anio !== null && !enZona(anio, zona);
    $("desarrollo").hidden = !fuera;
    if (fuera) {
      $("desarrollo-texto").textContent =
        `Con $${pesos.format(venta!)} Mango cae en ${anio}. Por ahora se puede jugar de ${zona[0]} a ${zona[1]}.`;
      const otra = CASAS_MANGO.find((c) => {
        const d = cotizaciones?.casas[c];
        return d && enZona(anioDe(d.venta), zona);
      });
      const boton = $<HTMLButtonElement>("ir-zona");
      boton.hidden = !otra;
      if (otra) {
        boton.textContent = `Viajar con el dólar ${NOMBRES_MANGO[otra].toLowerCase()}`;
        boton.onclick = () => elegirCasa(otra);
      }
    }
    const borde = $("borde");
    borde.hidden = !(
      !viaje &&
      activo &&
      (visible! < zona[0] + 20 || visible! > zona[1] - 20)
    );

    const evento = eventoActual();
    $("ver-evento").hidden =
      !evento || !estado.tutorial || salto !== null || cineAutomatico(evento);
    pedirCine();
    const sinHistorias =
      !viaje &&
      anio !== null &&
      !fuera &&
      tramos.listo(anio) &&
      !pool(datos.eventos, anio, zona).length;
    $("sin-historias").hidden = !sinHistorias;
    $("proximo").hidden = !!viaje || fuera || sinHistorias || !estado.tutorial;
    // Viaje en el tiempo: entrada, estado del viaje y cotización congelada
    $("viajar").hidden = !!viaje || !estado.tutorial || salto !== null;
    pintarAccesos();
    $("viajando").hidden = !viaje || salto !== null;
    $<HTMLSelectElement>("casa").disabled = !!viaje;
    if (viaje) {
      poner("viajando-texto", textoViaje(viaje));
      poner("viajando-tiempo", tiempoViaje(viaje));
      poner("viajando-boton", "Volver");
      ($("viajando-boton") as HTMLButtonElement).disabled = viaje.paso < 2;
    }
    if ($("proximo").hidden) $("agotado").hidden = true;
    contar();
    ubicarCarteles();
  }

  const textoViaje = (t: NonNullable<Estado["travesia"]>) =>
    t.paso >= 2
      ? "Viste las 2 historias. Volvé cuando quieras o quedate a mirar."
      : `Mirá las dos historias para poder volver (viste ${t.paso} de 2).`;
  /** Cuánto queda del viaje (24 h desde que se pagó); sin hora confirmada, nada */
  function tiempoViaje(t: NonNullable<Estado["travesia"]>) {
    if (!confirmada) return "";
    const min = Math.max(
      0,
      Math.ceil(
        (t.inicio + HORAS_PARA_RETOMAR * 3_600_000 - ahoraReal()) / 60_000,
      ),
    );
    const h = Math.floor(min / 60);
    return `Te quedan ${h ? `${h} h ` : ""}${min % 60} min de viaje.`;
  }

  /** Solo escribe si cambió: las regiones `aria-live` no repiten */
  function poner(id: string, texto: string) {
    const el = $(id);
    if (el.textContent !== texto) el.textContent = texto;
  }

  function contar() {
    if (anio === null) return;
    const estado = almacen.leer();
    if (estado.travesia) {
      poner("viajando-tiempo", tiempoViaje(estado.travesia));
      return;
    }
    const ahora = Date.now();
    // Reloj atrasado: no se promete una cuenta que no va a correr
    if (estado.ultimo - ahora > 60_000) {
      poner("cuenta-titulo", "Revisá la hora de tu equipo");
      poner("cuenta", "--:--");
      $("agotado").hidden = true;
      return;
    }
    const candidatos = pool(datos.eventos, anio, zona);
    const toca = proximoTurno(estado, candidatos, ahora, cada);
    // El turno que viene queda vacío: ya viste todo lo de este tramo
    const vacio = toca !== null && toca - ahora > cada;
    poner("cuenta-titulo", vacio ? "Próxima historia en" : "Próximo evento");
    poner("cuenta", toca === null ? "--:--" : reloj(toca - ahora));
    $("agotado").hidden = !vacio || !$("ver-evento").hidden;
  }

  // --- Diálogos ---
  const dialogos = () => [...document.querySelectorAll("dialog")];
  function abrir(nombre: string) {
    const d = $<HTMLDialogElement>(nombre);
    if (d.open) return;
    for (const lienzoPremio of d.querySelectorAll<HTMLElement>(
      ".premio-lienzo",
    ))
      lienzoPremio.style.top = "0px";
    d.showModal();
    // Con un diálogo encima, los avisos frenan su cuenta
    ubicarCarteles();
    d.scrollTop = 0;
    // Si el diálogo no entra, el navegador deja el foco en un botón que no se
    // ve: va al diálogo, que se lee desde el título
    const foco = document.activeElement;
    if (
      foco &&
      foco !== d &&
      d.contains(foco) &&
      foco.getBoundingClientRect().bottom > d.getBoundingClientRect().bottom
    ) {
      d.tabIndex = -1;
      d.focus();
    }
  }
  for (const d of dialogos())
    d.addEventListener("close", () => {
      vista.festejo = false;
      probando = null;
      pintarEstado();
      // Después de que el resto de los avisos de cierre hayan corrido
      setTimeout(() => {
        if (porDecir) decir(porDecir);
        avisarLogros();
        avisarMisiones();
        avisarEfemeride();
        avisarOferta();
      });
    });

  function elegirCasa(casa: CasaMango) {
    confirmando = false;
    almacen.cambiar((e) => (e.casa = casa));
    medir("cotizacion", { casa });
    vista.camara = vista.mango;
    actualizar();
  }

  // --- Respaldo con código ---
  /** El código que venía en el enlace; la página ya recargó sin él */
  const enlaceRecibido = () => {
    try {
      const codigo = sessionStorage.getItem("mango.enlace");
      sessionStorage.removeItem("mango.enlace");
      return codigo;
    } catch {
      return null;
    }
  };
  const respaldo = crearRespaldo(almacen, {
    alConflicto: (copia) => transferir.conflicto(copia),
  });
  const transferir = crearTransferir(
    almacen,
    respaldo,
    () => abrir("transferir"),
    (accion) => medir("respaldo", { accion }),
  );
  const enlace = enlaceRecibido();
  void respaldo.hayServidor().then((hay) => {
    $("ir-transferir").hidden = !hay;
    if (hay)
      $("guardado-nota").textContent =
        "Tu progreso se guarda en este navegador y en una copia anónima.";
    // Partidas que ya existían: reciben su código sin pedirlo
    const estado = almacen.leer();
    // Quien llega con un enlace trae su partida: no se le crea otra
    if (hay && enlace === null && estado.tutorial && !estado.respaldo.apagado)
      void respaldo.codigo();
    if (hay && enlace !== null) {
      if ($<HTMLDialogElement>("tutorial").open)
        $<HTMLDialogElement>("tutorial").close("salteado");
      void transferir.desdeEnlace(enlace);
    }
  });
  $("ir-transferir").onclick = () => {
    $<HTMLDialogElement>("opciones").close();
    transferir.abrir();
  };
  setInterval(() => {
    if (document.visibilityState === "visible") void respaldo.subir();
  }, 5000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void respaldo.subir(true);
  });

  /** Paso 5 del tutorial: genera y muestra el código */
  async function mostrarCodigoDelTutorial(deEstePaso: number) {
    const codigo = await respaldo.codigo();
    if (!codigo || paso !== deEstePaso) return;
    $("tutorial-clave").textContent = codigo;
    $("tutorial-codigo").hidden = false;
    $("tutorial-copiar").onclick = (e) =>
      copiar(codigo, e.currentTarget as HTMLElement);
  }

  // --- Tutorial ---
  const PASO_CODIGO = 4;
  let paso = 0;
  function mostrarPaso() {
    const p = datos.tutorial[paso];
    const estado = almacen.leer();
    $("tutorial-paso").textContent =
      `Paso ${paso + 1} de ${datos.tutorial.length}`;
    $("tutorial-titulo").textContent = p.titulo;
    $("tutorial-texto").textContent = p.texto;
    $("tutorial-ejemplo").textContent = p.ejemplo ?? "";
    const opciones =
      p.elegir === "cotizacion"
        ? CASAS_MANGO.map((c) => [c, NOMBRES_MANGO[c]])
        : p.elegir === "personalidad"
          ? Object.entries(datos.frases).map(([c, f]) => [c, f.nombre])
          : [];
    const actual =
      p.elegir === "cotizacion" ? estado.casa : estado.personalidad;
    $("tutorial-opciones").replaceChildren(
      ...opciones.map(([valor, nombre]) => {
        const boton = crear("button", nombre, "chip");
        boton.type = "button";
        boton.setAttribute("aria-pressed", String(valor === actual));
        boton.onclick = () => {
          if (p.elegir === "cotizacion") elegirCasa(valor as CasaMango);
          else almacen.cambiar((e) => (e.personalidad = valor));
          for (const b of $("tutorial-opciones").children)
            b.setAttribute("aria-pressed", String(b === boton));
          if (p.elegir === "personalidad")
            globoEn("tutorial-globo", frase("evento"));
          $<HTMLSelectElement>("personalidad").value =
            almacen.leer().personalidad;
        };
        return boton;
      }),
    );
    const teniaFoco = document.activeElement === $("atras");
    globoEn(
      "tutorial-globo",
      p.elegir === "personalidad" ? frase("evento") : "",
    );
    $("tutorial-codigo").hidden = true;
    if (paso === PASO_CODIGO && !almacen.leer().respaldo.apagado)
      void mostrarCodigoDelTutorial(paso);
    $("atras").hidden = paso === 0;
    $("siguiente").textContent =
      paso === datos.tutorial.length - 1 ? "¡A viajar!" : "Siguiente";
    // "Atrás" desaparece en el paso 1: el foco no puede quedar en la nada
    if (teniaFoco && paso === 0) $("siguiente").focus();
  }

  const abrirTutorial = () => {
    paso = 0;
    mostrarPaso();
    abrir("tutorial");
  };
  $("atras").onclick = () => {
    paso -= 1;
    mostrarPaso();
  };
  $("siguiente").onclick = () => {
    if (paso < datos.tutorial.length - 1) {
      paso += 1;
      mostrarPaso();
    } else $<HTMLDialogElement>("tutorial").close("terminado");
  };
  $("saltar-tutorial").onclick = () =>
    $<HTMLDialogElement>("tutorial").close("salteado");
  $("tutorial").addEventListener("close", () => {
    if (almacen.leer().tutorial) return;
    medir("tutorial", {
      salteado: $<HTMLDialogElement>("tutorial").returnValue !== "terminado",
    });
    // El primer evento llega enseguida, sin esperar 15 minutos
    almacen.cambiar((e) => {
      e.tutorial = true;
      e.ultimo = Date.now() - cada;
      cambiarPrincipal(e, e.casa, ahoraReal());
    });
    saludar();
    revisar();
    efemerideDeHoy();
    avisarEfemeride();
    if (enlace === null && !almacen.leer().respaldo.apagado)
      void respaldo.codigo();
    if (anio !== null) turnos(anio);
    pintarEstado();
  });

  function saludar() {
    const regalo = almacen.cambiar((e) => {
      cobrarPendiente(e, ahoraReal());
      return bienvenida(e);
    });
    if (regalo) decir(["Te regalo ", monto(regalo), " para empezar."]);
  }

  // --- Ropero ---
  const anioDeCasa = (casa: CasaMango) => {
    const venta = anioPrueba ?? cotizaciones?.casas[casa]?.venta ?? null;
    return venta === null ? null : anioDe(venta);
  };
  const ropero = crearRopero({
    almacen,
    accesorios: datos.accesorios,
    logros: datos.logros,
    anioPrincipal: () => {
      const { principal, casa } = almacen.leer();
      return anioDeCasa(principal?.casa ?? casa);
    },
    calmo: () => calmo.matches,
    monto,
    medir,
    alProbar: () => registrarMision({ tipo: "probar" }),
    alCanjear: () => registrarMision({ tipo: "canje" }),
    alConjunto: () => registrarMision({ tipo: "conjunto" }),
    alCambiar: (pieza) => {
      probando = pieza;
      revisar();
      pintarEstado();
    },
  });

  // --- Viaje en el tiempo ---
  const travesiaUi = crearTravesia({
    almacen,
    datos,
    monto,
    abrir: () => abrir("travesia"),
    ahora: ahoraReal,
    alConfirmar: (destino) => void viajarA(destino),
  });

  /** El haz de luz de la ida y la vuelta; saltearlo hace el cambio y termina */
  let salto: {
    inicio: number;
    reducido: boolean;
    cambiado: boolean;
    alCambiar: () => void;
    alTerminar: () => void;
  } | null = null;

  function iniciarSalto(alCambiar: () => void, alTerminar: () => void) {
    const reducido = calmo.matches;
    salto = {
      inicio: performance.now(),
      reducido,
      cambiado: false,
      alCambiar,
      alTerminar,
    };
    $("saltear").hidden = false;
    vista.sinMango = !reducido;
    vista.sobre = (g, x, y, ancho, alto) => {
      if (!salto) return;
      dibujarSalto(
        g,
        {
          cargar: escena.cargar,
          ropa: vista.ropa,
          accesorios: datos.accesorios,
        },
        performance.now() - salto.inicio,
        salto.reducido,
        x,
        y,
        ancho,
        alto,
      );
    };
    sucio = true;
    pintarEstado();
  }

  function terminarSalto() {
    const actual = salto;
    if (!actual) return;
    if (!actual.cambiado) {
      actual.cambiado = true;
      actual.alCambiar();
    }
    salto = null;
    vista.sobre = undefined;
    vista.sinMango = false;
    $("saltear").hidden = true;
    sucio = true;
    actual.alTerminar();
    pintarEstado();
  }

  function moverSalto(ahora: number) {
    if (!salto) return;
    const t = ahora - salto.inicio;
    if (!salto.cambiado && t >= cambiaEn(salto.reducido)) {
      salto.cambiado = true;
      salto.alCambiar();
    }
    if (t >= duracionSalto(salto.reducido)) terminarSalto();
    else sucio = true;
  }

  const AVISOS: Partial<Record<Motivo, string>> = {
    activo: "Ya estás de viaje.",
    monedas: "Ya no te alcanzan las monedas.",
    hoy: "Ya viajaste hoy. Probá mañana.",
    semana: "Ya hiciste los dos viajes de esta semana.",
    "sin-piezas": "Ya no quedan piezas de época en ese destino.",
    "sin-historias": "Todavía no hay historias para ese destino.",
  };

  /**
   * Una sola pestaña a la vez: leer y escribir `localStorage` son dos pasos,
   * y dos pestañas pagando juntas se pisarían.
   */
  const exclusivo = <T>(accion: () => T): Promise<T> =>
    navigator.locks
      ? navigator.locks.request("mango-viaje", () => accion())
      : Promise.resolve(accion());

  let consultando = false;

  /** Número del viaje que se está preparando (0: ninguno) */
  let preparando = 0;
  let turno = 0;
  let intento = 0;
  let cerrandoYo = false;
  document.getElementById("m-travesia")?.addEventListener("close", () => {
    if (cerrandoYo) return;
    intento++;
    preparando = 0; // cancelar libera el lugar para otra confirmación
  });
  async function viajarA(destino: number) {
    if (preparando) return;
    const mio = (preparando = ++turno);
    try {
      await viajarAUno(destino);
    } finally {
      if (preparando === mio) preparando = 0;
    }
  }
  async function viajarAUno(destino: number) {
    // El cierre de la confirmación avisa en otra tarea: se deja pasar antes
    // de anotar el intento. Cancelar la lista después lo invalida.
    await new Promise((r) => setTimeout(r));
    const mio = intento;
    // Con la hora del equipo alcanzaría con adelantarla para viajar de nuevo
    const real = await horaDelServidor();
    if (mio !== intento) return;
    if (real === null)
      return abrirElegir("Para viajar necesito conexión. Probá de nuevo.");
    // Solo se espera lo de ese destino; si falta, se avisa y la lista sigue
    // abierta. Cerrar la lista cancela este intento aunque la reabran luego.
    if (!destinoListo(destino)) {
      abrirElegir("Bajando las historias de esa época…");
      const bajo = await bajarDestinos(destino);
      if (mio !== intento) return;
      if (bajo === false)
        return abrirElegir(
          "No se pudieron bajar las historias de esa época. Probá de nuevo.",
        );
      cerrandoYo = true;
      (document.getElementById("m-travesia") as HTMLDialogElement).close();
      cerrandoYo = false;
    }
    if (mio !== intento) return;
    const motivo = await exclusivo(() =>
      almacen.cambiar((e) => pagar(e, destino, real, datos)),
    );
    if (motivo !== "ok")
      return abrirElegir(AVISOS[motivo] ?? "No se pudo viajar.");
    revisar();
    registrarMision({ tipo: "viaje" });
    medir("viaje_pago", { destino: DESTINOS[destino], precio: PRECIO });
    iniciarSalto(
      () => {
        const t = almacen.leer().travesia;
        if (t) vista.mango = vista.camara = xDeAnio(t.anios[0]);
      },
      // Los eventos quedan para abrir con «Ver»: no se fuerzan al llegar
      () => pintarEstado(),
    );
  }
  const abrirElegir = (aviso = "") => travesiaUi.elegir(aviso);

  /** Vuelve a casa; antes de jugar los dos eventos, es volver antes */
  async function volverDelViaje(inicio?: number, vencido = false) {
    let t: NonNullable<Estado["travesia"]> | null = null;
    // Que siga siendo el viaje que se confirmó: otra pestaña pudo cerrarlo
    const fin = await exclusivo(() =>
      almacen.cambiar((e) => {
        if (inicio !== undefined && e.travesia?.inicio !== inicio) return null;
        t = e.travesia;
        return terminar(e);
      }),
    );
    if (!fin || !t) return;
    const viaje = t as NonNullable<Estado["travesia"]>;
    const estado = almacen.leer();
    medir("viaje", {
      destino: DESTINOS[viaje.destino],
      saldo: viaje.saldo,
      piezas: fin.piezas.length,
      red: viaje.red,
      antes: fin.antes,
      ...(vencido ? { vencido: true } : {}),
      sinNada: estado.viajesSinNada,
      monedas: viaje.ganado,
    });
    revisar();
    iniciarSalto(
      () => {
        if (anio !== null) vista.mango = vista.camara = xDeAnio(anio);
      },
      () => {
        actualizar();
        travesiaUi.resultado(fin);
      },
    );
  }

  /** Pasaron más de 24 horas: la vuelta es forzada, con el resumen de lo que trajo */
  function cerrarViajeVencido() {
    const t = almacen.leer().travesia;
    // Sin la hora del servidor no se vence nada: el reloj del equipo miente
    if (!t || !confirmada || !caducada(t, ahoraReal())) return;
    // Un evento a medias se cierra: el viaje ya no existe
    const abierto = $<HTMLDialogElement>("evento");
    if (abierto.open) abierto.close();
    void volverDelViaje(t.inicio, true);
  }

  /** Las historias de los destinos lejanos (desde 1800) bajan al elegir */
  const rangoDestinos = (i?: number): [number, number] =>
    i === undefined
      ? [DESTINOS[4], tramo(DESTINOS.length - 1)[1]]
      : [Math.max(tramo(i)[0], DESTINOS[4]), tramo(i)[1]];
  /** Los destinos anteriores a 1800 ya vienen con la página */
  const destinoListo = (i?: number) => {
    const [desde, hasta] = rangoDestinos(i);
    return desde > hasta || tramos.listo(desde, hasta);
  };
  const bajarDestinos = (i?: number) => {
    const [desde, hasta] = rangoDestinos(i);
    return destinoListo(i) ? Promise.resolve() : tramos.cargar(desde, hasta);
  };
  $("viajar").onclick = async () => {
    // Se abre al toque; si bajan historias con la lista abierta, se repinta
    // (sin conexión queda igual: esos destinos dicen "Todavía sin historias")
    abrirElegir();
    void bajarDestinos().then(() => travesiaUi.repintar());
    void registrarMision({ tipo: "monedas" });
  };
  $("viajando-boton").onclick = () => {
    // Solo se vuelve después de ver las dos historias
    if ((almacen.leer().travesia?.paso ?? 0) >= 2) void volverDelViaje();
  };

  // --- Misiones, cofres y regreso ---
  const misionesUi = crearMisiones({
    almacen,
    datos,
    abrir: () => abrir("misiones"),
    ahora: ahoraReal,
    abrirCofre: (tipo, visto) =>
      exclusivo(() =>
        almacen.cambiar((e) =>
          abrirCofre(e, datos.accesorios, Math.random, tipo, visto),
        ),
      ),
    confirmada: () => confirmada,
    cambiarDiaria: (indice) =>
      exclusivo(() =>
        confirmada
          ? almacen.cambiar((e) => cambiarMision(e, indice, ahoraReal()))
          : false,
      ),
    alCambiar: () => {
      pintarMisiones();
      revisar();
    },
    medir,
    alAvisos: pintarMisiones,
  });

  function pintarMisiones() {
    const estado = almacen.leer();
    $("misiones-boton").hidden = !estado.tutorial;
    $("mas-boton").hidden = !estado.tutorial;
    pintarAccesos();
    // La barra puede cambiar de alto: los avisos se acomodan de nuevo
    ubicarCarteles();
  }

  /** Avisos con número en los accesos; «Más» suma los de lo que tiene adentro */
  const tope = (n: number) => (n > 9 ? "9+" : String(n));
  let masVisto = 0;
  function punto(id: string, n: number) {
    const el = $(id);
    el.hidden = n <= 0;
    el.textContent = n > 0 ? tope(n) : "";
  }
  function pintarAccesos() {
    const e = almacen.leer();
    $("minijuegos-boton").hidden =
      !e.tutorial || !hayMinijuegos(e, confirmada ? ahoraReal() : Date.now());
    const sinAvisos = e.sinAvisos || !e.tutorial;
    const misiones = misionesUi.aviso();
    // Libreta: páginas de historias jugadas que todavía no se leyeron
    const leidas = new Set(e.paginasLeidas);
    const alias = datos.libreta.alias;
    const sinLeer = new Set(
      [...paginasJugadas(e)].map((id) => alias[id] ?? id),
    );
    const libreta = [...sinLeer].filter((id) => !leidas.has(id)).length;
    const nido = puedeMejorarNido(e) === "ok" ? 1 : 0;
    const dentro = sinAvisos ? 0 : libreta + nido;
    // «Más» se apaga al abrirlo y vuelve si aparece algo nuevo adentro
    masVisto = Math.min(masVisto, dentro);
    punto("misiones-punto", sinAvisos ? 0 : misiones);
    punto("libreta-punto", sinAvisos ? 0 : libreta);
    punto("nido-punto", sinAvisos ? 0 : nido);
    punto("mas-punto", dentro > masVisto ? dentro : 0);
    const etiqueta = misionesUi.etiqueta();
    $("misiones-boton").setAttribute(
      "aria-label",
      etiqueta === "Misiones" ? "Misiones" : etiqueta,
    );
    $("mas-boton").setAttribute(
      "aria-label",
      dentro > masVisto ? `Más, ${dentro} avisos` : "Más",
    );
  }

  /** Avisos de misiones cumplidas; con un diálogo abierto esperan */
  let misionesPorAvisar: Cumplida[] = [];
  let regresoPorMostrar: Regreso | null = null;
  function avisarMisiones() {
    if (document.querySelector("dialog[open]")) return;
    const estado = almacen.leer();
    if (regresoPorMostrar && !estado.sinAvisos) {
      const r = regresoPorMostrar;
      regresoPorMostrar = null;
      return misionesUi.regreso(r);
    }
    regresoPorMostrar = null;
    const lista = misionesPorAvisar.slice(0, 2);
    misionesPorAvisar = [];
    if (estado.sinAvisos) return;
    for (const c of lista) {
      const aviso = crear(
        "p",
        c.tipo === "semanal"
          ? `Misión de la semana cumplida: ${c.texto} Ganaste un cofre.`
          : `Misión cumplida: ${c.texto} +1 barro, +1 sello.`,
        "tarjeta nota",
      );
      const sacar = () => {
        clearTimeout(vidas.get(aviso)?.id);
        aviso.remove();
        // El que no entraba (pantalla baja) aparece al irse el anterior
        ubicarCarteles();
      };
      aviso.onclick = sacar;
      $("carteles").append(aviso);
      // Si no entra (pantalla baja), espera: sus 5 s corren desde que se ve
      vidas.set(aviso, {
        restante: 5000,
        desde: null,
        id: undefined,
        sacar,
      });
    }
    ubicarCarteles();
  }

  /** Anota lo que pasó y cobra las misiones que se cumplan */
  async function registrarMision(
    hecho: Hecho | ((e: Estado, ahora: number) => Hecho | null),
  ) {
    // Sin la hora del servidor no se sortea ni se cobra nada (reloj del equipo)
    if (!confirmada) return false;
    // Leer, anotar y guardar bajo el bloqueo entre pestañas: cada misión se
    // cobra una sola vez y no se pisa con la de otra pestaña
    const cumplidas = await exclusivo(() =>
      almacen.cambiar((e) => {
        const ahora = ahoraReal();
        const accion = typeof hecho === "function" ? hecho(e, ahora) : hecho;
        return accion && registrarEnMisiones(e, accion, ahora);
      }),
    );
    if (!cumplidas) return false;
    for (const c of cumplidas)
      medir("mision", { tipo: c.tipo, id: c.id, completada: true });
    if (cumplidas.length) {
      misionesPorAvisar.push(...cumplidas);
      revisar();
      avisarMisiones();
    }
    pintarMisiones();
    return true;
  }

  /** Las misiones de hoy y el cofre por volver, con la hora del servidor */
  let diaVisto = -1;
  function nuevoDia() {
    if (!confirmada) return;
    const dia = diaDe(ahoraReal());
    if (dia === diaVisto) return;
    diaVisto = dia;
    const regreso = almacen.cambiar((e) => {
      asegurar(e, ahoraReal());
      return visitar(e, ahoraReal());
    });
    revisar();
    if (regreso) {
      medir("regreso", { dias: regreso.ausente });
      regresoPorMostrar = regreso;
      avisarMisiones();
    }
    efemerideDeHoy();
    avisarEfemeride();
    void avisosUi.sincronizar();
    pintarMisiones();
  }
  $("misiones-boton").onclick = () => misionesUi.abrir();

  // --- Libreta y ánimo ---
  const libreta = crearLibreta({
    datos: datos.libreta,
    cargarTodo: tramos.cargarTodo,
    estado: almacen.leer,
    hora: () => (confirmada ? ahoraReal() : null),
    abrir: () => abrir("libreta"),
    registrar: registrarMision,
    anotarPagina: (id) =>
      exclusivo(() =>
        almacen.cambiar((e) => {
          if (e.paginasLeidas.includes(id)) return false;
          e.paginasLeidas.push(id);
          // Queda pendiente hasta que se cobre con la hora confirmada
          e.paginasSinCobrar.push(id);
          return true;
        }),
      ),
  });

  // --- Nido ---
  const nidoAbrir = crearNido({
    estado: almacen.leer,
    accesorios: datos.accesorios,
    icono: (id) => PIEZAS[id]?.icono,
    abrir: () => abrir("nido"),
    mejorar: async () => {
      // Gastar y guardar bajo el bloqueo entre pestañas, sin repetir el cobro
      const resultado = await exclusivo(() =>
        almacen.cambiar((e) => mejorarNido(e)),
      );
      if (resultado === "ok") {
        medir("nido", { nivel: almacen.leer().nido });
        revisar();
        pintarMisiones();
      }
      return resultado;
    },
  });

  // --- Colecciones y cofres ---
  const coleccionesAbrir = crearColecciones({
    estado: almacen.leer,
    accesorios: datos.accesorios,
    icono: (id) => PIEZAS[id]?.icono,
    abrir: () => {
      abrir("colecciones");
      // El fondo no se desplaza mientras el panel está abierto
      document.documentElement.style.overflow = "hidden";
    },
    abrirCofres: () => misionesUi.abrir(),
  });

  // --- Efemérides ---
  const efemeridesUi = crearEfemerides({
    estado: almacen.leer,
    accesorios: datos.accesorios,
    ahora: () => (confirmada ? ahoraReal() : null),
    abrir: () => {
      abrir("efemeride");
      document.documentElement.style.overflow = "hidden";
    },
  });
  type PorMostrar =
    | { fiesta: Fiesta; dia: number; nueva: string | null }
    | { sensible: Sensible; fecha: number };
  /** En cola: pueden ser dos fiestas a la vez; se muestran de a una */
  let efemeridesPorMostrar: PorMostrar[] = [];
  function avisarEfemeride() {
    if (!efemeridesPorMostrar.length || document.querySelector("dialog[open]"))
      return;
    const p = efemeridesPorMostrar.shift()!;
    const real = ahoraReal();
    // Un mensaje sensible de ayer no se muestra hoy: se evalúa el día nuevo
    if ("sensible" in p && p.fecha !== diaDe(real)) {
      efemerideDeHoy();
      return avisarEfemeride();
    }
    // Recién ahora se da por vista: si se recarga antes, vuelve a salir
    almacen.cambiar((x) => {
      if ("sensible" in p) x.efemerideSensible = p.fecha;
      else
        x.efemerideVista = [
          ...new Set([...x.efemerideVista, claveDe(p.fiesta, real)]),
        ].slice(-16);
    });
    // Con los avisos apagados la pieza ya se entregó; el cartel no sale
    if (almacen.leer().sinAvisos) return avisarEfemeride();
    if ("sensible" in p) efemeridesUi.sensible(p.sensible);
    else efemeridesUi.fiesta(p.fiesta, p.dia, p.nueva);
  }
  /** Una vez por día con la hora del servidor: fiestas de estos días o fecha sensible */
  function efemerideDeHoy() {
    if (!confirmada) return;
    const real = ahoraReal();
    const e = almacen.leer();
    // Durante el tutorial no: al terminarlo se vuelve a mirar
    if (!e.tutorial) return;
    // Lo que quedó de otro día sin mostrar se descarta
    efemeridesPorMostrar = efemeridesPorMostrar.filter(
      (p) => !("sensible" in p) || p.fecha === diaDe(real),
    );
    const sensible = sensibleDeHoy(real);
    if (sensible) {
      if (e.efemerideSensible === diaDe(real)) return;
      if (efemeridesPorMostrar.some((p) => "sensible" in p)) return;
      // El bloqueo de minijuegos rige desde que se sabe la fecha
      if (e.sensibleDia !== diaDe(real))
        almacen.cambiar((x) => (x.sensibleDia = diaDe(real)));
      medir("efemeride", { id: sensible.id, sensible: true });
      efemeridesPorMostrar.push({ sensible, fecha: diaDe(real) });
      return;
    }
    let nuevas = false;
    for (const activa of fiestasActivas(real)) {
      const clave = claveDe(activa.fiesta, real);
      if (
        e.efemerideVista.includes(clave) ||
        efemeridesPorMostrar.some(
          (p) => "fiesta" in p && p.fiesta.id === activa.fiesta.id,
        )
      )
        continue;
      const nueva = almacen.cambiar((x) => entregar(x, activa.fiesta));
      medir("efemeride", { id: activa.fiesta.id, pieza: nueva });
      efemeridesPorMostrar.push({
        fiesta: activa.fiesta,
        dia: activa.dia,
        nueva,
      });
      nuevas = true;
    }
    if (nuevas) revisar();
  }

  // --- Avisos al celular ---
  const avisosUi = crearAvisos({
    estado: almacen.leer,
    cambiar: (cambio) => almacen.cambiar(cambio),
    hoy: () => diaDe(confirmada ? ahoraReal() : Date.now()),
    abrir: (nombre) => abrir(nombre),
    medir,
  });
  /** La oferta sale después de jugar, nunca al entrar, y una sola vez */
  let ofertaPorMostrar = false;
  function avisarOferta() {
    if (!ofertaPorMostrar || document.querySelector("dialog[open]")) return;
    ofertaPorMostrar = false;
    avisosUi.ofrecer();
  }
  function pensarOferta() {
    if (almacen.leer().dias < DIAS_OFERTA) return;
    void avisosUi.puedeOfrecer().then((ok) => {
      ofertaPorMostrar = ok;
      // Con red lenta puede responder después de cerrar el desenlace
      avisarOferta();
    });
  }

  // --- Minijuegos ---
  const minijuegosUi = crearMinijuegos({
    almacen,
    datos,
    abrir: () => abrir("minijuegos"),
    hora: () => (confirmada ? ahoraReal() : null),
    calmo: () => calmo.matches,
    monto,
    exclusivo,
    medir,
    alTerminar: (_juego, r, practica) => {
      revisar();
      // Las medallas de las misiones son de partidas pagas; "jugá uno", de cualquiera
      void registrarMision({
        tipo: "minijuego",
        paga: !practica && !r.anulada,
        medalla: r.medalla,
      });
    },
    alPronosticar: () => {
      revisar();
      void avisosUi.sincronizar();
      void registrarMision({ tipo: "pronostico" });
    },
    alResolver: () => {
      revisar();
      void avisosUi.sincronizar();
    },
  });
  $("minijuegos-boton").onclick = () => minijuegosUi.abrir();

  // --- Cotización principal ---
  let confirmando = false;
  function pintarPrincipal() {
    const estado = almacen.leer();
    const { principal } = estado;
    const otra = !!principal && principal.casa !== estado.casa;
    $("principal").hidden = !otra || !estado.tutorial;
    if (!otra) return void (confirmando = false);
    const suya = NOMBRES_MANGO[principal.casa].toLowerCase();
    const nueva = NOMBRES_MANGO[estado.casa].toLowerCase();
    const espera = esperaPrincipal(estado, ahoraReal());
    poner(
      "principal-texto",
      confirmando
        ? `Si elegís el ${nueva}, no la podés cambiar por ${DIAS_PRINCIPAL} días.`
        : `Tus piezas salen con el dólar ${suya}.${
            espera
              ? ` La podés cambiar en ${espera} ${espera === 1 ? "día" : "días"}.`
              : ""
          }`,
    );
    const boton = $<HTMLButtonElement>("principal-boton");
    boton.hidden = espera > 0;
    boton.textContent = confirmando
      ? "Confirmar"
      : `Hacer principal el ${nueva}`;
  }
  /** null: sin conexión */
  const horaDelServidor = () =>
    fetch(location.pathname, { method: "HEAD", cache: "no-store" })
      .then((r) => {
        const real = Date.parse(r.headers.get("date") ?? "");
        if (!Number.isFinite(real)) return null;
        servidor0 = real;
        t0 = performance.now();
        confirmada = true;
        libreta.refrescar();
        // Para borrar fechas del futuro, solo si el equipo ya está en hora
        if (Math.abs(real - Date.now()) < 12 * 3_600_000)
          almacen.cambiar((e) => corregirFechas(e, real));
        return real;
      })
      .catch(() => null);

  $("principal-boton").onclick = async () => {
    if (!confirmando) {
      confirmando = true;
      return pintarPrincipal();
    }
    confirmando = false;
    const { casa } = almacen.leer();
    // Con la hora del equipo alcanzaría con adelantarlo para cambiarla antes
    const real = await horaDelServidor();
    if (real === null) {
      pintarPrincipal();
      return poner(
        "principal-texto",
        "Para cambiar la principal necesito conexión. Probá de nuevo.",
      );
    }
    if (almacen.cambiar((e) => cambiarPrincipal(e, casa, real)))
      medir("principal", { casa });
    pintarEstado();
    // El cartel desaparece: el foco no puede quedar en la nada
    $("casa").focus();
  };

  /** El resumen de monedas del último día terminado, una sola vez */
  function medirDia() {
    const ayer = almacen.leer().ayer;
    if (!ayer) return;
    almacen.cambiar((e) => (e.ayer = null));
    medir("dia", {
      ganado: ayer.ganado,
      fuentes: ayer.fuentes,
      saldo: almacen.leer().monedas,
      tope: ayer.ganado >= ECONOMIA.topeDiario,
    });
  }

  // --- Logros ---
  function filaLogro(l: Datos["logros"][number], estado: Estado) {
    const tiene = estado.logros.includes(l.id);
    const oculto = l.secreto && !tiene;
    const fila = crear("li", "", tiene ? "ganado" : "");
    const insignia = crear("img", "", "insignia");
    insignia.src = `/mango/premios/insignias/${l.id}${tiene ? "" : "-bloqueada"}.png`;
    insignia.alt = "";
    insignia.width = insignia.height = 48;
    insignia.loading = "lazy";
    const texto = crear("div");
    texto.append(
      crear("strong", oculto ? "???" : l.nombre),
      crear("small", tiene ? l.descripcion : (l.pista ?? l.condicion)),
    );
    const pie = crear(
      "small",
      tiene
        ? "Conseguido"
        : oculto
          ? "Secreto"
          : l.tipo === "pronto"
            ? "Pronto"
            : l.meta > 1
              ? `${progreso(l, estado, contexto)} de ${l.meta}`
              : "Sin conseguir",
    );
    if (!oculto && l.monedas) pie.append(" · ", monto(l.monedas));
    const pieza = datos.accesorios.find((a) => a.id === l.pieza);
    if (!oculto && pieza) pie.append(` · Premio: ${pieza.nombre}`);
    texto.append(pie);
    fila.append(insignia, texto);
    return fila;
  }

  function pintarLogros() {
    const estado = almacen.leer();
    const secretos = datos.logros.filter((l) => l.secreto).length;
    const conseguidos = datos.logros.filter((l) =>
      estado.logros.includes(l.id),
    ).length;
    $("logros-total").textContent =
      `${conseguidos} de ${datos.logros.length} · hay ${secretos} secretos`;
    const categorias = [...new Set(datos.logros.map((l) => l.categoria))];
    $("logros-lista").replaceChildren(
      ...categorias.flatMap((categoria) => {
        const lista = crear("ul", "", "logros");
        lista.append(
          ...datos.logros
            .filter((l) => l.categoria === categoria)
            .map((l) => filaLogro(l, estado)),
        );
        return [crear("h3", categoria), lista];
      }),
    );
    $("marcas").replaceChildren(
      ...datos.marcas
        .filter((m) => estado.marcas.includes(m.id))
        .map((m) => crear("p", m.texto)),
    );
  }

  // --- Controles ---
  const casa = $<HTMLSelectElement>("casa");
  casa.onchange = () => elegirCasa(casa.value as CasaMango);
  const personalidad = $<HTMLSelectElement>("personalidad");
  personalidad.value = personalidadActual();
  personalidad.onchange = () => {
    revisar((e) => {
      if (e.personalidad !== personalidad.value) anotar(e, "cambio-de-humor");
      e.personalidad = personalidad.value;
      if (e.personalidad === "turro" && anio !== null && anio >= 1650)
        if (anio <= 1659) anotar(e, "todo-piola");
    });
    const dicho = frase("volver");
    globoEn("opciones-globo", dicho);
    decir(dicho);
  };
  $("ayuda").onclick = abrirTutorial;
  const gestoMate = $<HTMLInputElement>("gesto-mate");
  gestoMate.onchange = () => {
    void exclusivo(() =>
      almacen.cambiar((e) => {
        e.sinMate = !gestoMate.checked;
        if (e.sinMate) quitarMate(e);
      }),
    ).then(() => pintarMisiones());
  };
  const verAvisos = $<HTMLInputElement>("ver-avisos");
  verAvisos.onchange = () => {
    void exclusivo(() =>
      almacen.cambiar((e) => {
        e.sinAvisos = !verAvisos.checked;
      }),
    ).then(() => pintarMisiones());
  };
  $("ajustes").onclick = () => {
    void avisosUi.pintar();
    gestoMate.checked = !almacen.leer().sinMate;
    verAvisos.checked = !almacen.leer().sinAvisos;
    globoEn("opciones-globo", "");
    abrir("opciones");
  };
  $("ver-logros").onclick = () => {
    pintarLogros();
    abrir("logros");
  };

  // --- «Más»: hoja inferior con los accesos que se usan menos ---
  const hoja = $<HTMLDialogElement>("mas");
  $("mas-boton").onclick = () => {
    abrir("mas");
    // Se apaga al abrirlo
    masVisto = Number.MAX_SAFE_INTEGER;
    pintarAccesos();
    // El fondo no se desplaza mientras la hoja está abierta
    document.documentElement.style.overflow = "hidden";
  };
  hoja.addEventListener("close", () => {
    // Si de la hoja se pasó a «Colecciones», el fondo sigue quieto
    if (
      !$<HTMLDialogElement>("colecciones").open &&
      !$<HTMLDialogElement>("efemeride").open
    )
      document.documentElement.style.overflow = "";
  });
  $("mas-x").onclick = () => hoja.close();
  // Tocar afuera cierra solo si el toque empezó y terminó en el fondo
  // (el toque se mide por dónde empieza y dónde termina: con el dedo, el
  // evento de soltar llega al elemento donde empezó)
  function cerrarAfuera(d: HTMLDialogElement) {
    let empezoAfuera = false;
    let terminoAfuera = false;
    const esFondo = (e: PointerEvent) =>
      document.elementFromPoint(e.clientX, e.clientY) === d;
    d.addEventListener("pointerdown", (e) => {
      empezoAfuera = esFondo(e);
      terminoAfuera = false;
    });
    d.addEventListener("pointerup", (e) => {
      terminoAfuera = esFondo(e);
    });
    d.addEventListener("pointercancel", () => {
      empezoAfuera = false;
    });
    d.addEventListener("click", (e) => {
      if (empezoAfuera && terminoAfuera && e.target === d) d.close();
      empezoAfuera = false;
      terminoAfuera = false;
    });
  }
  cerrarAfuera(hoja);
  $<HTMLDialogElement>("colecciones").addEventListener("close", () => {
    document.documentElement.style.overflow = "";
  });
  // «Efemérides»: ✕, tocar afuera y fondo quieto, como «Colecciones»
  const efemeride = $<HTMLDialogElement>("efemeride");
  cerrarAfuera(efemeride);
  $("efe-x").onclick = () => efemeride.close();
  efemeride.addEventListener("close", () => {
    document.documentElement.style.overflow = "";
  });
  // «Colecciones»: ✕ y tocar afuera, como «Más»
  cerrarAfuera($<HTMLDialogElement>("colecciones"));
  $("col-x").onclick = () => $<HTMLDialogElement>("colecciones").close();
  // Cada acceso de adentro cierra la hoja y abre lo suyo
  const desdeMas = (id: string, accion: () => void) => {
    $(id).onclick = () => {
      hoja.close();
      accion();
    };
  };
  const libretaAbrir = libreta;
  desdeMas("libreta-boton", () => libretaAbrir());
  desdeMas("nido-boton", () => nidoAbrir());
  desdeMas("colecciones-boton", () => coleccionesAbrir());
  desdeMas("efemerides-boton", () => efemeridesUi.calendario());
  desdeMas("mas-logros", () => $("ver-logros").click());
  desdeMas("mas-ajustes", () => $("ajustes").click());
  $("ropero").onclick = () => {
    ropero.abrir(() => abrir("vestidor"));
    // Con el diálogo ya abierto, el aviso espera a que se cierre
    void registrarMision({ tipo: "ropero" });
    void registrarMision({ tipo: "monedas" });
  };
  $("ver-evento").onclick = mostrarEvento;
  $("saltear").onclick = () => (salto ? terminarSalto() : llegar());
  $("volver").onclick = () => {
    vista.camara = vista.mango;
    pintarEstado();
  };

  // Explorar: arrastrar con inercia o flechas
  const limitar = (x: number) =>
    Math.min(xDeAnio(zona[1] + 30), Math.max(xDeAnio(zona[0] - 30), x));
  const mover = (dx: number) => {
    // Si Mango está lejos de la zona, se puede mirar desde donde está
    const cerca = Math.abs(vista.mango - limitar(vista.mango)) < 1;
    vista.camara = cerca ? limitar(vista.camara + dx) : vista.camara + dx;
    pintarEstado();
  };
  let arrastre: { x: number; t: number } | null = null;
  let inercia = 0;
  /** Tocarlo mientras no está hablando: diez veces es un secreto */
  const tocar = () => {
    registrarMision({ tipo: "toque" });
    if (!$("dicho").hidden || !almacen.leer().tutorial) return;
    revisar((e) => {
      e.toques += 1;
      if (e.toques >= TOQUES_EN_SILENCIO) anotar(e, "silencio");
    });
  };
  const sobreMango = (x: number, y: number) => {
    const marco = lienzo.getBoundingClientRect();
    const cabeza = escena.cabeza(vista);
    const px = 1 / escena.proporcion();
    const dx = x - marco.left - cabeza.x;
    const dy = y - marco.top - cabeza.y;
    return Math.abs(dx) < 32 * px && dy > 0 && dy < 75 * px;
  };
  let apoyo = 0;
  lienzo.onpointerdown = (e) => {
    if (salto) return terminarSalto();
    if (viaje) return llegar();
    apoyo = e.clientX;
    lienzo.setPointerCapture(e.pointerId);
    arrastre = { x: e.clientX, t: e.timeStamp };
    inercia = 0;
  };
  lienzo.onpointermove = (e) => {
    if (!arrastre) return;
    const dx = (arrastre.x - e.clientX) * escena.proporcion();
    inercia = calmo.matches ? 0 : dx;
    arrastre = { x: e.clientX, t: e.timeStamp };
    mover(dx);
  };
  lienzo.onpointerup = lienzo.onpointercancel = (e) => {
    // Un toque es apoyar y soltar casi en el mismo lugar
    if (
      arrastre &&
      e.type === "pointerup" &&
      Math.abs(e.clientX - apoyo) < 6 &&
      sobreMango(e.clientX, e.clientY)
    )
      tocar();
    if (arrastre && e.timeStamp - arrastre.t > 80) inercia = 0;
    arrastre = null;
  };
  lienzo.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return tocar();
    }
    const sentido = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!sentido) return;
    e.preventDefault();
    if (viaje) llegar();
    mover(sentido * PX_ANIO * (e.shiftKey ? 10 : 1));
  };

  // Lugar que ocupan los controles de abajo, con el botón flotante incluido
  const barra = document.querySelector<HTMLElement>(".barra")!;
  /** Viajar, misiones, juegos y más: una fila fija arriba de la barra */
  const barra2 = document.querySelector<HTMLElement>(".accesos")!;
  const reservaBase = () => {
    const fila = barra2.offsetHeight ? barra2.offsetHeight + 8 : 0;
    return barra.offsetHeight + fila + 12 + 56;
  };
  /** En una cinemática, lo que tapa son sus barras y sus opciones */
  let reservaCine: number | null = null;
  const medirTablero = () => {
    escena.medir(reservaCine ?? reservaBase());
    sucio = true;
    ubicarGlobo();
  };
  cine = crearCine({
    ventana: $<HTMLDialogElement>("evento"),
    vista,
    calmo,
    lienzo,
    repintar: () => (sucio = true),
    reservar: (px) => {
      reservaCine = px;
      escena.reservar(px ?? reservaBase());
      sucio = true;
    },
    alTerminar: () => {
      const id = eventoAbierto;
      if (id)
        almacen.cambiar((e) => {
          if (!e.cines.includes(id)) e.cines = [...e.cines, id].slice(-300);
        });
    },
  });
  const tamanio = new ResizeObserver(medirTablero);
  tamanio.observe(lienzo.parentElement!);
  tamanio.observe(barra);
  tamanio.observe(barra2);
  medirTablero();

  let ultimoCuadro = 0;
  // Con el tablero fuera de la pantalla no se anima
  let aLaVista = true;
  new IntersectionObserver(([e]) => (aLaVista = e.isIntersecting)).observe(
    lienzo,
  );
  calmo.addEventListener("change", () => (sucio = true));
  const cuadro = (ahora: number) => {
    requestAnimationFrame(cuadro);
    if (!aLaVista) return;
    moverViaje(ahora);
    moverSalto(ahora);
    if (!arrastre && Math.abs(inercia) > 0.5) {
      mover(inercia);
      inercia *= 0.92;
    }
    vista.quieta = calmo.matches;
    // Unos 20 cuadros por segundo; quieta, solo cuando algo cambia
    if (!sucio && (calmo.matches || ahora - ultimoCuadro < 48)) return;
    sucio = false;
    ultimoCuadro = ahora;
    escena.pintar(vista, ahora);
    ubicarGlobo();
  };
  requestAnimationFrame(cuadro);

  setInterval(() => {
    if (document.visibilityState === "hidden") return;
    // Sin la hora del servidor (viaje retomado, misiones, regreso) se reintenta,
    // también si todavía no hay cotización
    if (!confirmada && !consultando && almacen.leer().tutorial) {
      consultando = true;
      void horaDelServidor()
        .then((real) => {
          if (real === null) return;
          nuevoDia();
          cerrarViajeVencido();
          pintarEstado();
        })
        .finally(() => setTimeout(() => (consultando = false), 4000));
    }
    nuevoDia();
    if (anio === null) return;
    cerrarViajeVencido();
    turnos(anio);
    pedirCine();
    contar();
    medirDia();
  }, 1000);

  void horaDelServidor().then((real) => {
    if (real === null) return;
    nuevoDia();
    cerrarViajeVencido();
    revisar();
    pintarEstado();
  });

  window.addEventListener("storage", (e) => {
    if (e.key !== CLAVE) return;
    actualizar(true);
    // Otra pestaña ya salió de viaje: la lista de destinos abierta quedó vieja
    if (almacen.leer().travesia && $<HTMLDialogElement>("travesia").open)
      $<HTMLDialogElement>("travesia").close();
    // Otra pestaña ya jugó o terminó ese evento: el diálogo quedó viejo
    const abierto = $<HTMLDialogElement>("evento");
    if (
      abierto.open &&
      eventoAbierto &&
      eventoAbierto !== (eventoActual()?.evento.id ?? null) &&
      !despuesDelEvento
    )
      abierto.close();
  });

  mantenerCotizaciones(null, (c, fallo) => {
    cotizaciones = c;
    sinFuente = fallo;
    actualizar();
  });
  actualizar();

  // Partidas de antes de la cotización principal: la pueden cambiar ya
  almacen.cambiar((e) => {
    if (e.tutorial) e.principal ??= { casa: e.casa, dia: 0 };
  });
  saludar();
  medirDia();
  cerrarViajeVencido();
  $("sin-guardado").hidden = almacen.persiste();
  if (!almacen.leer().tutorial) abrirTutorial();
}
