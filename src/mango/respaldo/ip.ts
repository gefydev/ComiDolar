/**
 * IP del visitante para los límites. `x-real-ip` la pone Vercel con quien se
 * conectó. `cf-connecting-ip` solo vale si quien se conectó es Cloudflare: a
 * Vercel también se puede llegar directo, inventando ese encabezado.
 *
 * Rangos: https://www.cloudflare.com/ips/ (copiados el 29/11/2026).
 */
const CLOUDFLARE = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

/** La dirección como número y cuántos bits tiene; null si no es una IP */
function numero(ip: string): [bigint, number] | null {
  const v4 = ip.split(".");
  if (v4.length === 4 && v4.every((p) => /^\d{1,3}$/.test(p) && +p < 256))
    return [v4.reduce((n, p) => (n << 8n) | BigInt(p), 0n), 32];
  const [antes, despues, sobra] = ip.split("::");
  const partir = (t = "") => (t ? t.split(":") : []);
  const a = partir(antes);
  const b = partir(despues);
  const faltan = 8 - a.length - b.length;
  if (sobra !== undefined || (despues === undefined ? faltan : faltan < 1))
    return null;
  const grupos = [...a, ...Array<string>(faltan).fill("0"), ...b];
  if (!grupos.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return null;
  return [grupos.reduce((n, g) => (n << 16n) | BigInt(`0x${g}`), 0n), 128];
}

const RANGOS = CLOUDFLARE.map((rango) => {
  const [base, largo] = rango.split("/");
  const [n, bits] = numero(base)!;
  const corte = BigInt(bits - Number(largo));
  return { bits, corte, prefijo: n >> corte };
});

export function esDeCloudflare(ip: string) {
  const d = numero(ip);
  return (
    !!d && RANGOS.some((r) => r.bits === d[1] && d[0] >> r.corte === r.prefijo)
  );
}

/** En IPv6 cada conexión tiene millones de direcciones: cuenta el /64 */
function agrupar(ip: string) {
  const d = numero(ip);
  return d?.[1] === 128 ? `${(d[0] >> 64n).toString(16)}::/64` : ip;
}

export function ipDe(h: Headers) {
  const conectada =
    h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const delVisitante = h.get("cf-connecting-ip");
  if (delVisitante && esDeCloudflare(conectada)) return agrupar(delVisitante);
  return agrupar(conectada) || "sin-ip";
}
