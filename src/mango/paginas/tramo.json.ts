/** Un tramo de historias (de las épocas lejanas) como archivo estático */
import type { APIRoute, GetStaticPaths } from "astro";
import { contenidoDeTramo, idsDeTramos } from "@/mango/datos";

export const prerender = true;

export const getStaticPaths = (() =>
  idsDeTramos().map((id) => ({
    params: { id },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(contenidoDeTramo(params.id!)), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
