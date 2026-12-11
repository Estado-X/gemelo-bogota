/**
 * Los cortes de agua programados del Acueducto, leídos de la tabla de su página pública.
 *
 * La tabla trae filas de fecha («Miércoles 9 de diciembre de 2026», una sola celda) y, debajo, una fila por
 * corte: LOCALIDAD | BARRIOS | LUGAR | INICIO Y DURACIÓN | TIPO DE TRABAJO.
 *
 * Ojo: la página está detrás de un control de robots (Radware). Si responde con su página de verificación,
 * aquí no se intenta pasarlo: se avisa y no se toca la copia anterior.
 */
import type { CorteDeAgua } from "../../src/ciudad-liviana";
import { fechaIso, numeroDeMes, textoPlano } from "./texto";
import { ubicarBarrios, type IndiceBarrios } from "./ubicar";

export const URL_CORTES = "https://www.acueducto.com.co/wps/portal/EAB2/Home/atencion-al-usuario/programacion_cortes";

/** Una fila de la tabla, tal como viene, con la fecha de su encabezado. */
export interface FilaCorte {
  localidad: string;
  barrios: string;
  lugar: string;
  /** «10:00 a.m. · 24 horas». */
  inicioYDuracion: string;
  motivo: string | null;
  fechaTexto: string | null;
  fecha: string | null;
}

/** ¿Es la página de verificación de robots en vez de la página pedida? */
export function esPaginaDeBloqueo(html: string, urlFinal = ""): boolean {
  const titulo = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  return /captcha|radware|shieldsquare/i.test(titulo) || /botmanager|\/7f7c01e221604f25\//i.test(urlFinal) || /captcha-public|shieldsquare_styles/i.test(html.slice(0, 5000));
}

/** Las líneas de una celda (cada `<p>` o `<br>`), ya sin HTML. */
function lineasDeCelda(celda: string): string[] {
  return celda
    .split(/<br\s*\/?>|<\/p>|<\/div>/i)
    .map((l) => textoPlano(l))
    .filter((l) => l.length > 0);
}

/** «Miércoles 9 de diciembre de 2026» → 2026-12-09. */
export function fechaDeEncabezado(texto: string): string | null {
  const m = /(\d{1,2})\s+de\s+([a-záéíóú]+)\s+(?:de|del)\s+(\d{4})/i.exec(texto);
  if (!m) return null;
  const mes = numeroDeMes(m[2]!);
  return mes ? fechaIso(Number(m[3]), mes, Number(m[1])) : null;
}

/**
 * Lee la tabla de cortes. Devuelve null si en la página no hay una tabla con LOCALIDAD y BARRIOS (la página
 * cambió o no es la que se pidió); una lista vacía si la tabla está pero no trae cortes.
 */
export function leerCortes(html: string): FilaCorte[] | null {
  const tablas = [...html.matchAll(/<table\b[\s\S]*?<\/table>/gi)].map((m) => m[0]);
  const tabla = tablas.find((t) => /LOCALIDAD/i.test(t) && /BARRIOS/i.test(t));
  if (!tabla) return null;

  const filas: FilaCorte[] = [];
  let fechaTexto: string | null = null;
  let fecha: string | null = null;
  for (const tr of tabla.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const celdas = [...tr[1]!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => c[1]!);
    const textos = celdas.map((c) => textoPlano(c));
    if (textos.every((t) => t === "")) continue;
    if (/^LOCALIDAD$/i.test(textos[0] ?? "") && textos.some((t) => /BARRIOS/i.test(t))) continue;

    if (celdas.length === 1 || textos.filter(Boolean).length === 1) {
      const posible = textos.find(Boolean) ?? "";
      const leida = fechaDeEncabezado(posible);
      if (leida || /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b/i.test(posible)) {
        fechaTexto = posible;
        fecha = leida;
      }
      continue;
    }
    if (celdas.length < 5) continue;
    const [localidad, barrios, lugar, inicio, motivo] = celdas;
    filas.push({
      localidad: textoPlano(localidad!),
      barrios: textoPlano(barrios!),
      lugar: lineasDeCelda(lugar!).join("; "),
      inicioYDuracion: lineasDeCelda(inicio!).join(" · "),
      motivo: textoPlano(motivo!) || null,
      fechaTexto,
      fecha,
    });
  }
  return filas;
}

/** La hora de inicio (en minutos desde la medianoche) y la duración en horas de «10:00 a.m. · 24 horas». */
export function horaYDuracion(texto: string): { minutos: number | null; horas: number | null } {
  const h = /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b\.?/i.exec(texto);
  let minutos: number | null = null;
  if (h) {
    let hora = Number(h[1]) % 12;
    if (h[3]!.toLowerCase() === "p") hora += 12;
    minutos = hora * 60 + Number(h[2] ?? 0);
  }
  const d = /(\d+(?:[.,]\d+)?)\s*horas?\b/i.exec(texto);
  return { minutos, horas: d ? Number(d[1]!.replace(",", ".")) : null };
}

/**
 * ¿El corte todavía no ha terminado? Se suma la duración a la hora de inicio (en Bogotá, UTC−5). Si falta la
 * hora se toma la medianoche, y si falta la duración, un día. Sin fecha, se deja: la página lo anuncia.
 */
export function corteVigente(fila: FilaCorte, ahora: Date = new Date()): boolean {
  if (!fila.fecha) return true;
  const { minutos, horas } = horaYDuracion(fila.inicioYDuracion);
  const inicio = Date.parse(`${fila.fecha}T00:00:00-05:00`) + (minutos ?? 0) * 60_000;
  const fin = inicio + (horas ?? 24) * 3600_000;
  return fin > ahora.getTime();
}

/** Arma el corte del contrato y lo ubica por sus barrios. */
export function armarCorte(fila: FilaCorte, indice: IndiceBarrios): CorteDeAgua {
  const ubicacion = ubicarBarrios(fila.barrios, fila.localidad, indice);
  const cuando = [fila.fechaTexto, fila.inicioYDuracion].filter(Boolean).join(" · ");
  return {
    localidad: fila.localidad,
    barrios: fila.barrios,
    cuando,
    fecha: fila.fecha,
    motivo: fila.motivo,
    lon: ubicacion?.lon ?? null,
    lat: ubicacion?.lat ?? null,
  };
}
