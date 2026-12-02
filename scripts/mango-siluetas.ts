/**
 * Regenera las máscaras de Lluvia a partir del canal alfa de los sprites.
 * Requiere ImageMagick: bun scripts/mango-siluetas.ts
 */
const raiz = "public/mango";

function mascara(ruta: string, ancho: number, alto: number, cuadro = 0) {
  const proceso = Bun.spawnSync([
    "convert",
    `${raiz}/${ruta}.png`,
    "-crop",
    `${ancho}x${alto}+${cuadro * ancho}+0`,
    "+repage",
    "-alpha",
    "extract",
    "-depth",
    "8",
    "gray:-",
  ]);
  const alfa = proceso.stdout;
  if (proceso.exitCode !== 0 || alfa.length !== ancho * alto)
    throw new Error(`No se pudo leer ${ruta}, cuadro ${cuadro}`);

  const bits = new Uint8Array(Math.ceil(alfa.length / 8));
  for (let i = 0; i < alfa.length; i++) {
    if (alfa[i] >= 128) bits[i >> 3] |= 1 << (i & 7);
  }
  return Buffer.from(bits).toString("base64");
}

function mango(sufijo: string) {
  const hoja = (nombre: string, cuadro: number) =>
    mascara(`sprites/${nombre}${sufijo}`, 60, 60, cuadro);
  return {
    idle: [hoja("idle", 0)],
    caminata: Array.from({ length: 8 }, (_, i) => hoja("caminata", i)),
    expresiones: [hoja("expresiones", 0), hoja("expresiones", 2)],
  };
}

const datos = {
  mango: mango(""),
  sinCopete: mango("-sin-copete"),
  moneda: mascara("minijuegos/moneda", 16, 16),
  cascote: mascara("minijuegos/cascote", 14, 14),
};
await Bun.write(
  "src/mango/contenido/siluetas-lluvia.json",
  JSON.stringify(datos, null, 2) + "\n",
);
