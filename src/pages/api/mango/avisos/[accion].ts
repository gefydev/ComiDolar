import type { APIRoute } from "astro";
import { juegoHabilitado } from "@/mango/acceso";
import { atenderAvisos } from "@/mango/avisos/servidor";
import { elegirAlmacen } from "@/mango/respaldo/almacen";

export const prerender = false;

// Mismo permiso que el juego y que el respaldo: antes del lanzamiento no hay API
const config = juegoHabilitado(process.env)
  ? elegirAlmacen(process.env, import.meta.env.DEV)
  : null;

export const ALL: APIRoute = ({ params, request }) =>
  atenderAvisos(params.accion ?? "", request, config, process.env);
