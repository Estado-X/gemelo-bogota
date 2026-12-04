import type { Frecuencia } from "./catalogo/esquema";

/**
 * Qué tan fresco es un dato, dicho sin adornos. Es la regla de Paradero llevada a toda la ciudad:
 * cada dato dice de cuándo es, y un dato viejo nunca se presenta como actual.
 */
export type EstadoFrescura = "en-vivo" | "sin-conexion" | "al-dia" | "atrasado" | "sin-plazo" | "sin-fecha";

export interface Frescura {
  estado: EstadoFrescura;
  /** Días desde la última actualización, o null si la fuente no publica la fecha. */
  dias: number | null;
  /** Una frase lista para pantalla y para lectores de pantalla. */
  texto: string;
}

const MINUTO_EN_DIAS = 1 / 1440;

/** Cuánto puede pasar, en días, antes de que un dato de esta frecuencia deba llamarse atrasado. */
export const PLAZO_DIAS: Record<Frecuencia, number | null> = {
  "tiempo-real": 5 * MINUTO_EN_DIAS,
  diaria: 2,
  semanal: 10,
  mensual: 45,
  anual: 400,
  irregular: null,
  desconocida: null,
};

/** «hoy», «hace 1 día», «hace 3 meses»: siempre en palabras, nunca un número suelto. */
export function hace(dias: number): string {
  if (dias < MINUTO_EN_DIAS) return "hace menos de un minuto";
  if (dias < 1 / 24) {
    const minutos = Math.round(dias * 1440);
    return minutos === 1 ? "hace 1 minuto" : `hace ${minutos} minutos`;
  }
  if (dias < 1) {
    const horas = Math.round(dias * 24);
    return horas === 1 ? "hace 1 hora" : `hace ${horas} horas`;
  }
  const enteros = Math.floor(dias);
  if (enteros < 60) return enteros === 1 ? "hace 1 día" : `hace ${enteros} días`;
  if (enteros < 730) return `hace ${Math.round(enteros / 30)} meses`;
  return `hace ${Math.round(enteros / 365)} años`;
}

const SOLO_DIA = /^\d{4}-\d{2}-\d{2}$/;
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** El día de hoy en Bogotá (UTC-5, sin horario de verano), como «2026-11-22». */
function hoyEnBogota(ahora: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", dateStyle: "short" }).format(ahora);
}

/** «2026-11-22» dicho como «22 de noviembre de 2026». */
export function fechaEnPalabras(dia: string): string {
  const [anio, mes, dd] = dia.split("-").map(Number);
  const nombre = MESES[(mes ?? 0) - 1];
  return nombre === undefined || dd === undefined || anio === undefined ? dia : `${dd} de ${nombre} de ${anio}`;
}

/**
 * Cuándo se actualizó un dato. Si la ficha guarda solo el día («2026-11-22») no se inventa una hora: se cuentan
 * días de calendario en Bogotá y el mismo día se dice «hoy». Las horas solo se cuentan cuando la fecha trae hora.
 */
export function frescura(ultima: string | null, frecuencia: Frecuencia, ahora: Date = new Date()): Frescura {
  if (ultima === null) {
    return { estado: "sin-fecha", dias: null, texto: "La fuente no publica cuándo se actualizó." };
  }
  const momento = Date.parse(ultima);
  if (Number.isNaN(momento)) {
    return { estado: "sin-fecha", dias: null, texto: "La fecha de actualización no se pudo leer." };
  }
  const soloDia = SOLO_DIA.test(ultima);
  const dias = soloDia
    ? Math.max(0, Math.round((Date.parse(hoyEnBogota(ahora)) - momento) / 86_400_000))
    : Math.max(0, (ahora.getTime() - momento) / 86_400_000);
  const cuando = soloDia && dias === 0 ? "hoy" : hace(dias);
  const plazo = PLAZO_DIAS[frecuencia];

  if (frecuencia === "tiempo-real") {
    if (soloDia) {
      return { estado: "sin-conexion", dias, texto: `Todavía sin conexión en vivo: la ficha solo guarda el día del último dato visto (${fechaEnPalabras(ultima)}).` };
    }
    return dias <= (plazo ?? 0)
      ? { estado: "en-vivo", dias, texto: `En vivo: último reporte ${cuando}.` }
      : { estado: "atrasado", dias, texto: `No está llegando en vivo: último reporte ${cuando}.` };
  }
  if (plazo === null) {
    return { estado: "sin-plazo", dias, texto: `Actualizado ${cuando}. La fuente no dice cada cuánto se renueva.` };
  }
  return dias <= plazo
    ? { estado: "al-dia", dias, texto: `Al día: actualizado ${cuando}.` }
    : { estado: "atrasado", dias, texto: `Atrasado: debía renovarse y su último cambio fue ${cuando}.` };
}
