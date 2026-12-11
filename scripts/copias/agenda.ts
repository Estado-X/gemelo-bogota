/**
 * La agenda cultural de bogota.gov.co, leída del HTML de la página pública.
 *
 * La portada (`/que-hacer/agenda-cultural`) trae los eventos en tarjetas: las básicas con título, fechas
 * (`<time datetime>`), el lugar recortado y si es gratis; las destacadas, solo con título; y la barra de
 * «hoy y mañana», con la hora. La página de cada evento trae la fecha escrita, la hora, el lugar completo,
 * la dirección y el precio. Aquí se leen las dos y se juntan en un `EventoAgenda`.
 */
import type { EventoAgenda } from "../../src/ciudad-liviana";
import { decodificarEntidades, fechaIso, hoyEnBogota, nombreDeMes, numeroDeMes, sumarDias, textoPlano } from "./texto";
import { ubicarLugar, type IndiceLugares } from "./ubicar";

export const URL_AGENDA = "https://bogota.gov.co/que-hacer/agenda-cultural";
const BASE = "https://bogota.gov.co";

/** Lo que dice una tarjeta de la portada. Lo que la tarjeta no trae queda en null. */
export interface TarjetaAgenda {
  url: string;
  titulo: string;
  inicio: string | null;
  fin: string | null;
  /** El lugar como lo recorta la tarjeta («Teatro Jorge Eliécer Gaitán. ...»), sin los puntos suspensivos. */
  lugarCorto: string | null;
  gratis: boolean | null;
  /** La hora de la barra «hoy y mañana» («Desde las 8:00 p. m.»). */
  hora: string | null;
}

/** Lo que dice la página de un evento. */
export interface DetalleAgenda {
  fechaTexto: string | null;
  fechas: string[];
  hora: string | null;
  lugar: string | null;
  direccion: string | null;
  gratis: boolean | null;
}

const atributo = (etiqueta: string, nombre: string): string | null => {
  const m = new RegExp(`\\s${nombre}\\s*=\\s*"([^"]*)"`, "i").exec(etiqueta);
  return m ? decodificarEntidades(m[1]!) : null;
};

const absoluta = (href: string): string => {
  const limpio = href.trim();
  try {
    return new URL(limpio, BASE).toString();
  } catch {
    return limpio;
  }
};

/** Una fecha `datetime` de la tarjeta (en UTC) como fecha de Bogotá. */
function fechaDeDatetime(valor: string): string | null {
  const ms = Date.parse(valor);
  if (!Number.isFinite(ms)) return /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : null;
  return new Date(ms - 5 * 3600_000).toISOString().slice(0, 10);
}

/**
 * Una fecha que la página no pudo querer decir: el sitio a veces deja el fin en el año 2206 o 3036. Se toma
 * como sin fecha (null) si cae a más de dos años de hoy.
 */
export function fechaCreible(fecha: string | null, hoy: string): string | null {
  if (!fecha) return null;
  const anio = Number(fecha.slice(0, 4));
  const anioHoy = Number(hoy.slice(0, 4));
  return Math.abs(anio - anioHoy) <= 2 ? fecha : null;
}

const gratisPorTexto = (texto: string | null): boolean | null => {
  if (!texto) return null;
  if (/gratu|gratis|entrada libre|sin costo/i.test(texto)) return true;
  if (/pago|boleter|costo|\$/i.test(texto)) return false;
  return null;
};

const sinPuntoFinal = (texto: string): string => texto.replace(/\s*\.+\s*$/, "").trim();

/** Lee las tarjetas de la portada de la agenda. Una URL que aparece en varias tarjetas se junta en una sola. */
export function leerTarjetas(html: string, hoy: string = hoyEnBogota()): TarjetaAgenda[] {
  const porUrl = new Map<string, TarjetaAgenda>();
  const enlace = /<a\s([^>]*)>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(enlace)) {
    const etiqueta = ` ${m[1]!}`;
    const clase = atributo(etiqueta, "class") ?? "";
    const href = atributo(etiqueta, "href");
    if (!href) continue;
    const esBasica = /agenda-cultural-v2__tarjeta-basica/.test(clase);
    const esDestacada = /agenda-cultural-v2__tarjeta-destacado__link/.test(clase);
    const esDeHoy = /agenda-cultural-v2__tarjeta-item-evento__link/.test(clase);
    if (!esBasica && !esDestacada && !esDeHoy) continue;
    const cuerpo = m[2]!;

    const titulo = textoPlano(/<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(cuerpo)?.[1] ?? /class="link__title"[^>]*>([\s\S]*?)<\/div>/i.exec(cuerpo)?.[1] ?? "");
    if (!titulo) continue;

    const fechas = [...cuerpo.matchAll(/datetime="([^"]+)"/gi)].map((d) => fechaDeDatetime(d[1]!)).filter((f): f is string => f !== null);
    const distintas = [...new Set(fechas)];
    const inicio = fechaCreible(distintas[0] ?? null, hoy);
    const fin = distintas.length > 1 ? fechaCreible(distintas.at(-1) ?? null, hoy) : null;

    const lugarCrudo = /class="evento-detalle-lugar"[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i.exec(cuerpo)?.[1];
    const lugarCorto = lugarCrudo ? sinPuntoFinal(textoPlano(lugarCrudo).replace(/\s*(\.\s*\.\s*\.|…)\s*$/, "")) || null : null;
    const pagoCrudo = /class="evento-detalle-es-pago"[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i.exec(cuerpo)?.[1];
    const gratis = gratisPorTexto(pagoCrudo ? textoPlano(pagoCrudo) : null);
    const horaCruda = /class="link__hora"[^>]*>([\s\S]*?)<\/div>/i.exec(cuerpo)?.[1];
    const hora = horaCruda ? sinPuntoFinal(textoPlano(horaCruda)) || null : null;

    const url = absoluta(href);
    const previa = porUrl.get(url);
    if (!previa) {
      porUrl.set(url, { url, titulo, inicio, fin, lugarCorto, gratis, hora });
      continue;
    }
    previa.inicio ??= inicio;
    previa.fin ??= fin;
    previa.lugarCorto ??= lugarCorto;
    previa.gratis ??= gratis;
    previa.hora ??= hora;
    if (esBasica) previa.titulo = titulo;
  }
  return [...porUrl.values()];
}

const DIAS_DE_SEMANA: Record<string, number> = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };

/** Las fechas escritas («11 Diciembre 2026», «02 Diciembre»), en ISO. Si falta el año, el más cercano a hoy. */
export function fechasEscritas(texto: string, hoy: string = hoyEnBogota()): string[] {
  const salida: string[] = [];
  const anioHoy = Number(hoy.slice(0, 4));
  for (const m of texto.matchAll(/(?:(lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo),?\s+)?(\d{1,2})\s+(?:de\s+)?([a-záéíóúñ]{3,})\.?(?:\s+(?:de\s+)?(\d{4}))?/gi)) {
    const mes = numeroDeMes(m[3]!);
    if (mes === null) continue;
    const dia = Number(m[2]);
    // Si la página escribe el día de la semana («Jueves 07 Mayo»), manda: solo sirve el año en que esa fecha cae ese día.
    const diaDeSemana = m[1] ? DIAS_DE_SEMANA[m[1].toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "")] : undefined;
    const cuadra = (f: string) => diaDeSemana === undefined || new Date(`${f}T12:00:00Z`).getUTCDay() === diaDeSemana;
    let fecha: string | null = null;
    if (m[4]) fecha = fechaIso(Number(m[4]), mes, dia);
    else {
      const anterior = salida[salida.length - 1];
      if (anterior) {
        // Sin año y después de otra fecha («Del 07 Mayo al 10 Mayo»): el año de la anterior, o el siguiente si
        // así no queda antes de ella. No se salta a otro año solo por quedar más cerca de hoy, ni por el día de la
        // semana: la página a veces lo escribe mal en la fecha de fin («Lunes 10 Mayo» de 2026, que fue domingo).
        const anio = Number(anterior.slice(0, 4));
        fecha = [anio, anio + 1].map((a) => fechaIso(a, mes, dia)).find((f): f is string => f !== null && f >= anterior) ?? null;
      } else {
        // Sin año: el de hoy, o el siguiente si así queda más cerca (una agenda de diciembre que anuncia enero).
        const candidatas = [anioHoy - 1, anioHoy, anioHoy + 1].map((a) => fechaIso(a, mes, dia)).filter((f): f is string => f !== null && cuadra(f));
        const distancia = (f: string) => Math.abs(Date.parse(f) - Date.parse(hoy));
        fecha = candidatas.sort((a, b) => distancia(a) - distancia(b))[0] ?? null;
      }
    }
    if (fecha) salida.push(fecha);
  }
  return salida;
}

/** Lee el recuadro de datos de la página de un evento (fecha, hora, lugar, dirección y precio). */
export function leerDetalle(html: string, hoy: string = hoyEnBogota()): DetalleAgenda {
  const vacio: DetalleAgenda = { fechaTexto: null, fechas: [], hora: null, lugar: null, direccion: null, gratis: null };
  const inicio = html.indexOf("tarjeta-detalle-evento__main");
  if (inicio < 0) return vacio;
  const finRecuadro = html.indexOf("tarjeta-detalle-evento__social-media", inicio);
  const recuadro = html.slice(inicio, finRecuadro > inicio ? finRecuadro : inicio + 20_000);

  const salida = { ...vacio };
  const pines: string[] = [];
  for (const bloque of recuadro.split(/<div class="evento-item-detalle\b/).slice(1)) {
    const icono = /bog-ui-icon-(calendar|clock|pin|money)/.exec(bloque)?.[1];
    const textos = [...bloque.matchAll(/<span class="(evento_texto_\d[^"]*)">([\s\S]*?)<\/span>/g)]
      .filter((s) => !/\bhide\b/.test(s[1]!))
      .map((s) => textoPlano(s[2]!))
      .filter(Boolean);
    if (textos.length === 0) continue;
    if (icono === "calendar") {
      salida.fechaTexto = textos.join(" ").replace(/\s+/g, " ").trim();
      salida.fechas = fechasEscritas(salida.fechaTexto, hoy);
    } else if (icono === "clock") salida.hora = sinPuntoFinal(textos.join(" "));
    else if (icono === "pin") pines.push(sinPuntoFinal(textos.join(" ")));
    else if (icono === "money") salida.gratis = gratisPorTexto(textos.join(" "));
  }
  salida.lugar = pines[0] || null;
  const direccion = pines[1] ?? null;
  salida.direccion = direccion && !/^varias|^por confirmar|^sin direcci/i.test(direccion) ? direccion : null;
  return salida;
}

/** «Del 2 al 12 de diciembre de 2026», «11 de diciembre de 2026»: la fecha para cuando la página del evento no se pudo leer. */
function fechaDicha(inicio: string | null, fin: string | null): string {
  if (!inicio) return "Fecha por confirmar en la página";
  const partes = (f: string) => ({ a: f.slice(0, 4), m: nombreDeMes(Number(f.slice(5, 7))), d: String(Number(f.slice(8, 10))) });
  const i = partes(inicio);
  if (!fin || fin === inicio) return `${i.d} de ${i.m} de ${i.a}`;
  const f = partes(fin);
  if (i.a === f.a && i.m === f.m) return `Del ${i.d} al ${f.d} de ${f.m} de ${f.a}`;
  if (i.a === f.a) return `Del ${i.d} de ${i.m} al ${f.d} de ${f.m} de ${f.a}`;
  return `Del ${i.d} de ${i.m} de ${i.a} al ${f.d} de ${f.m} de ${f.a}`;
}

/** Junta la tarjeta y, si se pudo leer, la página del evento; ubica el lugar en el índice. */
export function armarEvento(tarjeta: TarjetaAgenda, detalle: DetalleAgenda | null, indice: IndiceLugares, hoy: string = hoyEnBogota()): EventoAgenda {
  const inicio = tarjeta.inicio ?? fechaCreible(detalle?.fechas[0] ?? null, hoy);
  const ultimaDetalle = detalle && detalle.fechas.length > 1 ? fechaCreible(detalle.fechas.at(-1) ?? null, hoy) : null;
  const finCrudo = tarjeta.fin ?? ultimaDetalle;
  const fin = finCrudo && inicio && finCrudo > inicio ? finCrudo : null;

  const fechaTexto = detalle?.fechaTexto ?? fechaDicha(inicio, fin);
  const hora = detalle?.hora ?? tarjeta.hora;
  const cuando = [fechaTexto, hora].filter(Boolean).join(" · ");

  const nombreLugar = detalle?.lugar ?? tarjeta.lugarCorto;
  const lugar = nombreLugar ? (detalle?.direccion ? `${nombreLugar}, ${detalle.direccion}` : nombreLugar) : null;
  const ubicacion = ubicarLugar(nombreLugar, indice);

  return {
    titulo: tarjeta.titulo,
    cuando,
    inicio,
    fin,
    lugar,
    gratis: detalle?.gratis ?? tarjeta.gratis,
    url: tarjeta.url,
    lon: ubicacion?.lon ?? null,
    lat: ubicacion?.lat ?? null,
    ubicado: ubicacion?.ubicado ?? null,
  };
}

/** Un evento sigue en pie si su último día (o el único) es hoy o después. Sin ninguna fecha, se deja: la página lo anuncia. */
export function sigueVigente(evento: { inicio: string | null; fin: string | null }, hoy: string = hoyEnBogota()): boolean {
  const ultimo = evento.fin ?? evento.inicio;
  return ultimo === null || ultimo >= hoy;
}

/** Si una tarjeta ya terminó según sus propias fechas, no vale la pena abrir su página. Se le da un día de gracia. */
export function tarjetaVencida(tarjeta: TarjetaAgenda, hoy: string = hoyEnBogota()): boolean {
  const ultimo = tarjeta.fin ?? tarjeta.inicio;
  return ultimo !== null && ultimo < sumarDias(hoy, -1);
}

/** Ordena por fecha de inicio (los sin fecha al final) y luego por título. */
export function ordenarEventos(eventos: EventoAgenda[]): EventoAgenda[] {
  return [...eventos].sort((a, b) => (a.inicio ?? "9999").localeCompare(b.inicio ?? "9999") || a.titulo.localeCompare(b.titulo, "es"));
}
