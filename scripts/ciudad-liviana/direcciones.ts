/**
 * Normalizar direcciones de Bogotá para compararlas con las placas domiciliarias de Catastro.
 *
 * Una dirección de la malla de Bogotá tiene tres números: la vía principal, la vía generadora y la placa
 * («Calle 45 A Sur # 52 A - 51»). Cada fuente la escribe a su modo (Calle, Cl, CL; Carrera, Kr, Cra; Avenida
 * Carrera; #, No., -; Bis; Sur, Este). Aquí todas se llevan a una sola forma:
 *
 *     CL 45A # 52A - 51 SUR
 *
 * Reglas:
 *  - Tipo de vía: Calle → CL, Carrera → KR, Diagonal → DG, Transversal → TV. La Avenida Calle (AC) cuenta como
 *    calle y la Avenida Carrera (AK) como carrera: es la misma vía con el mismo número. Una avenida con nombre
 *    («Avenida Chile») no se traduce a número: no se inventa, y queda sin casar.
 *  - Cada número junta sus letras y su Bis: «68 D BIS» → 68DBIS. La placa va sin ceros a la izquierda (08 → 8).
 *  - Sur y Este se juntan al final, estén donde estén (SUR antes que ESTE).
 *  - Una «E» suelta puede ser la letra E o Este: se prueban las dos. Una «S» suelta es Sur.
 *  - Varias direcciones («… -- …») o varias placas («67/65») dan varias formas; casan si una casa.
 *  - Lo que sigue a la placa (interior, local, módulo) no cuenta.
 */

const TIPOS: Readonly<Record<string, string>> = {
  CALLE: "CL",
  CL: "CL",
  CLL: "CL",
  CALL: "CL",
  AC: "CL",
  CARRERA: "KR",
  KR: "KR",
  KRA: "KR",
  CRA: "KR",
  CR: "KR",
  CARR: "KR",
  AK: "KR",
  DIAGONAL: "DG",
  DG: "DG",
  DIAG: "DG",
  TRANSVERSAL: "TV",
  TV: "TV",
  TR: "TV",
  TRANSV: "TV",
};
const AVENIDA = new Set(["AVENIDA", "AV", "AVDA"]);
const SUR = new Set(["SUR", "S"]);
const ESTE = new Set(["ESTE"]);
const SEPARADORES = new Set(["#", "-"]);

/** Mayúsculas, sin tildes, con los separadores y los números partidos en piezas. */
export function piezas(texto: string): string[] {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/\b(?:NO|NRO|NUM|NUMERO)\.?(?=[\s\d])|N[°º]\.?/g, " # ")
    .replace(/[°º]/g, " ")
    .replace(/BIS/g, " BIS ")
    .replace(/(\d)([A-Z])/g, "$1 $2")
    .replace(/([A-Z])(\d)/g, "$1 $2")
    .replace(/([#\-/])/g, " $1 ")
    .replace(/[.,;:()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

interface Numero {
  texto: string;
  /** Las otras placas («67/65»). */
  otras: string[];
}

/**
 * Las formas normalizadas de una dirección (más de una si hay varias direcciones, varias placas o una «E» suelta).
 * Lista vacía si no se pudo leer como dirección de la malla.
 */
export function variantesDeDireccion(texto: string | null | undefined): string[] {
  if (!texto) return [];
  const salida = new Set<string>();
  for (const parte of texto.split(/--|;|\sY\s/i)) for (const v of variantesDeUna(parte)) salida.add(v);
  return [...salida];
}

function variantesDeUna(texto: string): string[] {
  const t = piezas(texto);
  let i = 0;
  // El tipo de vía.
  let tipo: string | null = null;
  if (AVENIDA.has(t[i] ?? "")) {
    i += 1;
    if (TIPOS[t[i] ?? ""]) tipo = TIPOS[t[i++]!]!;
    else return []; // una avenida con nombre: no se traduce a número
  } else if (TIPOS[t[i] ?? ""]) tipo = TIPOS[t[i++]!]!;
  if (!tipo) return [];

  // Los números, con sus letras y su Bis; los cuadrantes, aparte. Una «E» suelta abre dos caminos.
  interface Camino {
    numeros: Numero[];
    sur: boolean;
    este: boolean;
  }
  let caminos: Camino[] = [{ numeros: [], sur: false, este: false }];
  for (; i < t.length; i++) {
    const p = t[i]!;
    const sigue = t[i + 1];
    if (SEPARADORES.has(p)) continue;
    if (/^\d+$/.test(p)) {
      if (caminos[0]!.numeros.length >= 3) break;
      const n = String(Number(p));
      for (const c of caminos) c.numeros.push({ texto: n, otras: [] });
      continue;
    }
    if (p === "/" && sigue && /^\d+$/.test(sigue)) {
      for (const c of caminos) c.numeros[c.numeros.length - 1]?.otras.push(String(Number(sigue)));
      i += 1;
      continue;
    }
    if (SUR.has(p)) {
      for (const c of caminos) c.sur = true;
      continue;
    }
    if (ESTE.has(p)) {
      for (const c of caminos) c.este = true;
      continue;
    }
    if (p === "E") {
      // La letra E (pegada al número) o Este.
      const comoLetra = caminos.map((c) => ({ ...c, numeros: c.numeros.map((n, k) => (k === c.numeros.length - 1 ? { ...n, texto: n.texto + "E" } : { ...n })) }));
      const comoEste = caminos.map((c) => ({ ...c, numeros: c.numeros.map((n) => ({ ...n })), este: true }));
      caminos = caminos[0]!.numeros.length > 0 && caminos[0]!.numeros.length < 3 ? [...comoLetra, ...comoEste] : comoEste;
      continue;
    }
    if (p === "BIS" || /^[A-Z]$/.test(p)) {
      // Las letras de la placa no cuentan; las de la vía y la generadora, sí.
      if (caminos[0]!.numeros.length === 0) return [];
      if (caminos[0]!.numeros.length < 3) for (const c of caminos) c.numeros[c.numeros.length - 1]!.texto += p;
      continue;
    }
    // Una palabra que no es de la dirección (interior, local, costado…): ahí termina, si ya están los tres números.
    break;
  }
  const salida: string[] = [];
  for (const c of caminos) {
    if (c.numeros.length < 3) continue;
    const [via, gen, placa] = c.numeros as [Numero, Numero, Numero];
    const cuadrante = [c.sur ? "SUR" : "", c.este ? "ESTE" : ""].filter(Boolean).join(" ");
    for (const pl of [placa.texto, ...placa.otras]) salida.push(`${tipo} ${via.texto} # ${gen.texto} - ${pl}${cuadrante ? ` ${cuadrante}` : ""}`);
  }
  return salida;
}

/** La forma normalizada de una dirección (la primera, si hay varias), o "" si no se pudo leer. */
export function normalizarDireccion(texto: string | null | undefined): string {
  return variantesDeDireccion(texto)[0] ?? "";
}

/** Si dos direcciones son la misma: alguna de sus formas normalizadas coincide. */
export function direccionesCasan(a: string | null | undefined, b: string | null | undefined): boolean {
  const va = variantesDeDireccion(a);
  if (va.length === 0) return false;
  const vb = new Set(variantesDeDireccion(b));
  return va.some((v) => vb.has(v));
}

/** La dirección de una placa de Catastro, para leerla: la vía (PDONVIAL) y el número de la placa (PDOTEXTO). */
export function direccionDePlaca(nvial: unknown, texto: unknown): string {
  const via = typeof nvial === "string" ? nvial.trim().replace(/\s+/g, " ") : "";
  const numero = typeof texto === "string" ? texto.trim().replace(/\s+/g, " ") : "";
  if (!via || !numero) return "";
  const [gen, ...resto] = numero.split(" ");
  return resto.length > 0 ? `${via} # ${gen} - ${resto.join(" ")}` : `${via} ${numero}`;
}
