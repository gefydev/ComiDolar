/** Un tramo de historias (una década de las épocas lejanas), como archivo estático */
import type { APIRoute, GetStaticPaths } from "astro";
import { contenidoDeTramo, decadasDeTramos } from "@/mango/datos";

export const prerender = true;

export const getStaticPaths = (() =>
  decadasDeTramos().map((decada) => ({
    params: { decada: String(decada) },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(contenidoDeTramo(Number(params.decada))), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
