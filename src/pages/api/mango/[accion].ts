import type { APIRoute } from "astro";
import { elegirAlmacen } from "@/mango/respaldo/almacen";
import { atender } from "@/mango/respaldo/servidor";

export const prerender = false;

// Una sola instancia: el almacén en memoria tiene que sobrevivir entre pedidos
const config = elegirAlmacen(process.env, import.meta.env.DEV);

export const ALL: APIRoute = ({ params, request }) =>
  atender(params.accion ?? "", request, config);
