/** Validación del contenido: si algo no cierra, el build falla. */
import { ESPACIOS } from "./ropero";
import { MOMENTOS, type Datos, type Evento, type Frases } from "./tipos";

const texto = (v: unknown) => typeof v === "string" && v.trim().length > 0;

export function validar(
  datos: Omit<Datos, "eventos" | "libreta"> & { eventos: Evento[] },
): string[] {
  const errores: string[] = [];
  const exigir = (ok: boolean, mensaje: string) => {
    if (!ok) errores.push(mensaje);
  };
  const accesorios = new Set(datos.accesorios.map((a) => a.id));
  const ids = new Set<string>();

  exigir(
    accesorios.size === datos.accesorios.length,
    "accesorios: id repetido",
  );
  for (const l of datos.logros) {
    const en = `logro ${l.id}`;
    exigir(
      (l.eventos ?? []).every((id) => datos.eventos.some((e) => e.id === id)),
      `${en}: historia inexistente`,
    );
    exigir(!l.pieza || accesorios.has(l.pieza), `${en}: pieza inexistente`);
    exigir(
      l.secreto ? !!l.pista : !!l.condicion,
      `${en}: sin condición o pista`,
    );
  }
  for (const a of datos.accesorios) {
    const en = `accesorio ${a.id}`;
    exigir(
      (ESPACIOS as readonly string[]).includes(a.espacio),
      `${en}: espacio`,
    );
    exigir(a.precio === null || a.precio > 0, `${en}: precio`);
    exigir(
      a.precio === null || a.rareza !== "legendario",
      `${en}: los legendarios no se venden`,
    );
    exigir(
      a.evento === null || datos.eventos.some((e) => e.id === a.evento),
      `${en}: historia inexistente (${a.evento})`,
    );
  }

  for (const e of datos.eventos) {
    const en = `evento ${e.id}`;
    exigir(!ids.has(e.id), `${en}: id repetido`);
    ids.add(e.id);
    exigir(texto(e.titulo) && texto(e.intro), `${en}: falta título o intro`);
    exigir(
      ["historico", "cotidiano", "inventado"].includes(e.tipo),
      `${en}: tipo desconocido`,
    );
    exigir(Number.isInteger(e.decada) && e.decada % 10 === 0, `${en}: década`);
    exigir(e.opciones.length >= 2, `${en}: menos de dos opciones`);
    exigir(
      e.opciones.every((o) => texto(o.texto) && texto(o.desenlace)),
      `${en}: opción incompleta`,
    );
    exigir(
      e.accesorio === null || accesorios.has(e.accesorio),
      `${en}: accesorio inexistente (${e.accesorio})`,
    );
    exigir(
      // Cotidianos compartidos, o un hecho que abarca varios años
      e.rango === null || e.rango[0] <= e.rango[1],
      `${en}: rango inválido`,
    );
    exigir(
      e.marca === null || datos.marcas.some((m) => m.id === e.marca),
      `${en}: marca inexistente (${e.marca})`,
    );
    exigir(typeof e.sensible === "boolean", `${en}: falta "sensible"`);
    exigir(
      e.opciones.every((o) =>
        e.sinAzar ? o.sinSuerte === null : texto(o.sinSuerte),
      ),
      `${en}: los desenlaces no coinciden con "sinAzar"`,
    );
    exigir(!e.sinAzar || e.sensible, `${en}: sin azar tiene que ser sensible`);
    exigir(
      !e.publicable || !e.sensible || e.sinAzar,
      `${en}: un evento sensible no puede tener azar`,
    );
    exigir(typeof e.publicable === "boolean", `${en}: falta "publicable"`);
    exigir(
      !e.publicable ||
        (e.fuentes.length > 0 &&
          e.fuentes.every(
            (f) => texto(f.titulo) && (!f.url || f.url.startsWith("https://")),
          )),
      `${en}: publicable sin fuente`,
    );
  }

  for (const [clave, f] of Object.entries(datos.frases) as [string, Frases][])
    for (const m of MOMENTOS)
      exigir(f[m]?.length > 0 && f[m].every(texto), `frases ${clave}: ${m}`);

  const [desde, hasta] = datos.manifiesto.zona;
  for (let d = desde; d <= hasta; d += 10)
    exigir(
      datos.manifiesto.escenas.filter((s) => d >= s.desde && d <= s.hasta)
        .length === 1,
      `década ${d}: tiene que tener exactamente una escena`,
    );
  for (const tramo of datos.manifiesto.escenas)
    exigir(
      datos.escenas.some((s) => s.id === tramo.id),
      `manifiesto: no existe la escena ${tramo.id}`,
    );
  for (const s of datos.escenas) {
    exigir(
      s.capas[2]?.parallax === 1,
      `escena ${s.id}: la tercera capa tiene que ser el campo`,
    );
    for (const o of s.objetos) {
      const en = `escena ${s.id}: ${o.id}`;
      exigir(
        ["escena", "mango", "vista"].includes(o.relativoA),
        `${en}: relativoA desconocido`,
      );
      exigir(
        s.capas.some((c) => c.id === o.capa),
        `${en}: capa desconocida`,
      );
      exigir(
        (o.modo === "disparo") === (o.relativoA === "vista"),
        `${en}: las apariciones van con relativoA "vista"`,
      );
      exigir(
        o.modo !== "disparo" || (!!o.azar && (o.velocidad ?? 0) > 0),
        `${en}: aparición sin azar o velocidad`,
      );
      exigir(
        o.requiere === null || accesorios.has(o.requiere),
        `${en}: requiere un accesorio inexistente`,
      );
    }
  }

  for (const l of datos.logros)
    exigir(l.meta > 0 && texto(l.nombre), `logro ${l.id}: incompleto`);

  exigir(datos.tutorial.length === 6, "tutorial: tienen que ser 6 pasos");
  return errores;
}
