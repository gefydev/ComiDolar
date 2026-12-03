/**
 * Dónde viven los respaldos. Intercambiable: Upstash Redis en producción y
 * memoria para desarrollar y probar. Solo servidor.
 */
export interface Almacen {
  leer(clave: string): Promise<string | null>;
  /** false si la clave ya existía */
  crear(clave: string, valor: string, ttl: number): Promise<boolean>;
  /** Reemplaza solo si la revisión guardada es la esperada */
  reemplazar(
    clave: string,
    rev: number,
    valor: string,
    ttl: number,
  ): Promise<"ok" | "conflicto" | "no-existe">;
  renovar(clave: string, ttl: number): Promise<void>;
  borrar(clave: string): Promise<void>;
  /** Suma 1 y devuelve el total; vence `ttl` segundos después del primero */
  contar(clave: string, ttl: number): Promise<number>;
  /** Guarda o reemplaza sin condiciones */
  poner(clave: string, valor: string, ttl: number): Promise<void>;
  /** Conjuntos (la lista de suscripciones de avisos) */
  agregarAlConjunto(clave: string, miembro: string): Promise<void>;
  quitarDelConjunto(clave: string, miembro: string): Promise<void>;
  miembros(clave: string): Promise<string[]>;
  /** Saca del conjunto solo si la clave del registro no existe (en un solo paso) */
  quitarSiAusente(
    conjunto: string,
    miembro: string,
    registro: string,
  ): Promise<void>;
}

export function almacenEnMemoria(ahora = () => Date.now()): Almacen {
  const datos = new Map<string, { valor: string; vence: number }>();
  const vivo = (clave: string) => {
    const d = datos.get(clave);
    if (d && d.vence <= ahora()) datos.delete(clave);
    return datos.get(clave);
  };
  const poner = (clave: string, valor: string, ttl: number) =>
    datos.set(clave, { valor, vence: ahora() + ttl * 1000 });
  const conjuntos = new Map<string, Set<string>>();

  return {
    async leer(clave) {
      return vivo(clave)?.valor ?? null;
    },
    async crear(clave, valor, ttl) {
      if (vivo(clave)) return false;
      poner(clave, valor, ttl);
      return true;
    },
    async reemplazar(clave, rev, valor, ttl) {
      const d = vivo(clave);
      if (!d) return "no-existe";
      if (JSON.parse(d.valor).rev !== rev) return "conflicto";
      poner(clave, valor, ttl);
      return "ok";
    },
    async renovar(clave, ttl) {
      const d = vivo(clave);
      if (d) d.vence = ahora() + ttl * 1000;
    },
    async borrar(clave) {
      datos.delete(clave);
    },
    async contar(clave, ttl) {
      const d = vivo(clave);
      if (!d) {
        poner(clave, "1", ttl);
        return 1;
      }
      d.valor = String(Number(d.valor) + 1);
      return Number(d.valor);
    },
    async poner(clave, valor, ttl) {
      poner(clave, valor, ttl);
    },
    async agregarAlConjunto(clave, miembro) {
      conjuntos.set(clave, (conjuntos.get(clave) ?? new Set()).add(miembro));
    },
    async quitarDelConjunto(clave, miembro) {
      conjuntos.get(clave)?.delete(miembro);
    },
    async quitarSiAusente(conjunto, miembro, registro) {
      if (!vivo(registro)) conjuntos.get(conjunto)?.delete(miembro);
    },
    async miembros(clave) {
      return [...(conjuntos.get(clave) ?? [])];
    },
  };
}

// En el servidor de Redis: comparar y escribir sin que se cuele otro pedido
const REEMPLAZAR = `local v = redis.call('GET', KEYS[1])
if not v then return -1 end
if cjson.decode(v).rev ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`;
const QUITAR_SI_AUSENTE = `if redis.call('EXISTS', KEYS[2]) == 0 then
  redis.call('SREM', KEYS[1], ARGV[1])
end
return 1`;
const CONTAR = `local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n`;

/** Cliente mínimo de la API REST de Upstash: un comando por pedido. */
export function almacenUpstash(
  url: string,
  token: string,
  pedir: typeof fetch = fetch,
): Almacen {
  const comando = async (...partes: (string | number)[]) => {
    const res = await pedir(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(partes),
      signal: AbortSignal.timeout(4000),
    });
    const json = (await res.json()) as { result?: unknown; error?: string };
    if (!res.ok || json.error)
      throw new Error(`Upstash: ${json.error ?? res.status}`);
    return json.result;
  };

  return {
    leer: async (clave) => (await comando("GET", clave)) as string | null,
    crear: async (clave, valor, ttl) =>
      (await comando("SET", clave, valor, "EX", ttl, "NX")) === "OK",
    async reemplazar(clave, rev, valor, ttl) {
      const r = await comando("EVAL", REEMPLAZAR, 1, clave, rev, valor, ttl);
      return r === 1 ? "ok" : r === 0 ? "conflicto" : "no-existe";
    },
    async renovar(clave, ttl) {
      await comando("EXPIRE", clave, ttl);
    },
    async borrar(clave) {
      await comando("DEL", clave);
    },
    contar: async (clave, ttl) =>
      Number(await comando("EVAL", CONTAR, 1, clave, ttl)),
    async poner(clave, valor, ttl) {
      await comando("SET", clave, valor, "EX", ttl);
    },
    async agregarAlConjunto(clave, miembro) {
      await comando("SADD", clave, miembro);
    },
    async quitarDelConjunto(clave, miembro) {
      await comando("SREM", clave, miembro);
    },
    async quitarSiAusente(conjunto, miembro, registro) {
      await comando("EVAL", QUITAR_SI_AUSENTE, 2, conjunto, registro, miembro);
    },
    async miembros(clave) {
      return ((await comando("SMEMBERS", clave)) as string[] | null) ?? [];
    },
  };
}

export interface Configurado {
  almacen: Almacen;
  /** Clave para ocultar las IP en los contadores */
  sal: string;
  /**
   * Clave de la huella de los códigos (`MANGO_HMAC_SECRETO`). No se puede
   * cambiar: las copias guardadas quedarían sin dueño.
   */
  secreto: string;
  /** Principio de todas las claves: previews y producción comparten la base */
  prefijo: string;
}

/**
 * Con las variables de Upstash, Upstash. En desarrollo o con
 * `MANGO_ALMACEN=memoria`, memoria. Si no, no hay respaldo: nunca se guarda en
 * memoria en producción creyendo que quedó a salvo.
 */
export function elegirAlmacen(
  env: Record<string, string | undefined>,
  desarrollo = false,
): Configurado | null {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  const secreto = env.MANGO_HMAC_SECRETO;
  if (url && token) {
    // En producción, sin la clave no hay respaldo; en previews, una de prueba
    if (!secreto && env.VERCEL_ENV === "production") return null;
    return {
      almacen: almacenUpstash(url, token),
      sal: token,
      secreto: secreto || "solo-pruebas",
      // En previews, con clave propia y con la de prueba no se mezclan datos
      prefijo:
        env.VERCEL_ENV === "production"
          ? "mango"
          : secreto
            ? "mango-previa"
            : "mango-prueba",
    };
  }
  if (env.MANGO_ALMACEN === "memoria" || desarrollo)
    return {
      almacen: almacenEnMemoria(),
      sal: "solo-desarrollo",
      secreto: "solo-pruebas",
      prefijo: "mango-prueba",
    };
  return null;
}
