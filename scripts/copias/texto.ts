/**
 * Piezas de texto para las copias diarias: leer bien las tildes de una página, quitarle el HTML a un pedazo
 * y comparar nombres de lugares sin que importen las mayúsculas, las tildes ni la puntuación.
 */

/** Las entidades HTML con nombre que aparecen en las páginas copiadas. Las numéricas se leen aparte. */
const ENTIDADES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  ntilde: "ñ",
  Ntilde: "Ñ",
  uuml: "ü",
  Uuml: "Ü",
  iquest: "¿",
  iexcl: "¡",
  laquo: "«",
  raquo: "»",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  deg: "°",
  ordm: "º",
  ordf: "ª",
};

/** Cambia `&aacute;`, `&#039;` y `&#x27;` por su letra. Lo que no conoce lo deja como está. */
export function decodificarEntidades(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (entera, cuerpo: string) => {
    if (cuerpo[0] === "#") {
      const codigo = cuerpo[1] === "x" || cuerpo[1] === "X" ? Number.parseInt(cuerpo.slice(2), 16) : Number.parseInt(cuerpo.slice(1), 10);
      return Number.isFinite(codigo) && codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : entera;
    }
    return ENTIDADES[cuerpo] ?? entera;
  });
}

/** El texto de un pedazo de HTML: sin etiquetas, con las entidades leídas y los espacios juntados. */
export function textoPlano(html: string): string {
  return decodificarEntidades(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[\s ]+/g, " ")
    .trim();
}

/**
 * Lee los bytes de una página con su codificación real. Primero la que dice el encabezado `Content-Type`,
 * luego la de `<meta charset>`; si ninguna lo dice, UTF-8, y si los bytes no son UTF-8 válido, windows-1252
 * (la de muchas páginas viejas en español).
 */
export function decodificarPagina(bytes: Uint8Array, contentType: string | null): { texto: string; codificacion: string } {
  const declarada = (texto: string | null): string | null => {
    const m = texto ? /charset\s*=\s*["']?([a-z0-9_-]+)/i.exec(texto) : null;
    return m ? m[1]!.toLowerCase() : null;
  };
  const cabeza = new TextDecoder("latin1").decode(bytes.subarray(0, 4096));
  const candidata = declarada(contentType) ?? declarada(/<meta[^>]+charset[^>]*>/i.exec(cabeza)?.[0] ?? null);

  const probar = (codificacion: string, estricto: boolean): string | null => {
    try {
      return new TextDecoder(codificacion, { fatal: estricto }).decode(bytes);
    } catch {
      return null;
    }
  };

  if (candidata && candidata !== "utf-8" && candidata !== "utf8") {
    const texto = probar(candidata, false);
    if (texto !== null) return { texto, codificacion: candidata };
  }
  const utf8 = probar("utf-8", true);
  if (utf8 !== null) return { texto: utf8, codificacion: "utf-8" };
  return { texto: probar("windows-1252", false) ?? new TextDecoder("latin1").decode(bytes), codificacion: "windows-1252" };
}

/** Un nombre para comparar: minúsculas, sin tildes, sin puntuación y con los espacios juntados. «Teatro Jorge Eliécer Gaitán.» → «teatro jorge eliecer gaitan». */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Igual que `normalizar`, y además sin el «de Bogotá» o «Bogotá D. C.» del final, que la agenda agrega a casi todo. */
export function normalizarLugar(texto: string): string {
  return normalizar(texto)
    .replace(/\s+(de\s+)?bogota(\s+d\s*c)?$/, "")
    .replace(/\s+d\s*c$/, "")
    .trim();
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"] as const;

/** El número del mes (1 a 12) por su nombre o sus tres primeras letras, o null. Acepta «setiembre». */
export function numeroDeMes(nombre: string): number | null {
  const n = normalizar(nombre).replace(/^setiembre$/, "septiembre");
  if (n.length < 3) return null;
  const i = MESES.findIndex((m) => m === n || m.startsWith(n));
  return i >= 0 ? i + 1 : null;
}

export function nombreDeMes(mes: number): string {
  return MESES[mes - 1] ?? "";
}

/** Una fecha ISO (AAAA-MM-DD) si existe en el calendario, o null. */
export function fechaIso(anio: number, mes: number, dia: number): string | null {
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  if (f.getUTCFullYear() !== anio || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== dia) return null;
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** La fecha de hoy en Bogotá (UTC−5, sin horario de verano) como AAAA-MM-DD. */
export function hoyEnBogota(ahora: Date = new Date()): string {
  return new Date(ahora.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}

/** Suma días a una fecha ISO. */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
}
