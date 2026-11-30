import type { APIRoute } from "astro";
import { juegoHabilitado } from "@/mango/acceso";
import { elegirAlmacen } from "@/mango/respaldo/almacen";
import { atender } from "@/mango/respaldo/servidor";

export const prerender = false;

// Una sola instancia: el almacén en memoria tiene que sobrevivir entre pedidos
// Hasta el lanzamiento tampoco hay API: mismo permiso que el juego
const config = juegoHabilitado(process.env)
  ? elegirAlmacen(process.env, import.meta.env.DEV)
  : null;

export const ALL: APIRoute = ({ params, request }) =>
  atender(params.accion ?? "", request, config);
