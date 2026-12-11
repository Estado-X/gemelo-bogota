/**
 * Lo en vivo en pantalla (v1.3): pide las fuentes de `en-vivo-datos.ts`, calcula lo cercano a ti (o al centro del
 * mapa, si no hay ubicación) y llena la franja «En vivo» y su sección con `mostrarEnVivo` (en-vivo.ts). También
 * pone en el mapa las obras y los sensores. Nada se guarda: si cierras la página, no queda nada.
 *
 * Cada fuente se pide por su lado y a su ritmo: si una no responde, las demás siguen y la sección lo dice.
 */
import { el } from "./dom";
import { mostrarEnVivo } from "./en-vivo";
import {
  SAB_VIEJO_MS,
  TIPO_LLUVIA,
  TIPO_NIVEL,
  clasificarLluvia,
  masCercanos,
  obrasCerca,
  pedirBicis,
  pedirObras,
  pedirSab,
  vigente,
  type EstacionBici,
  type Obra,
  type Punto,
  type SensorSab,
} from "./en-vivo-datos";
import { ARCHIVO_AGENDA, type ArchivoAgenda } from "../../src/ciudad-liviana";
import { textoDeDistancia, textoDeHace } from "./logica";

/** Lo que este módulo necesita del mapa (para no importar mapa.ts, que trae MapLibre). */
export interface MapaEnVivo {
  ponerEnVivo(lineas: GeoJSON.FeatureCollection | null, puntos: GeoJSON.FeatureCollection | null): void;
}

interface Estado<T> {
  datos: T | null;
  /** Cuándo se pidió bien por última vez (ms). */
  pedido: number | null;
  error: boolean;
}

const lluvia: Estado<SensorSab[]> = { datos: null, pedido: null, error: false };
const nivel: Estado<SensorSab[]> = { datos: null, pedido: null, error: false };
const obras: Estado<Obra[]> = { datos: null, pedido: null, error: false };
const bicis: Estado<{ estaciones: EstacionBici[]; cuando: number | null }> = { datos: null, pedido: null, error: false };
/** La copia diaria de la agenda: viene de este mismo sitio, no de la fuente al momento. */
const agenda: Estado<ArchivoAgenda> = { datos: null, pedido: null, error: false };

/** Cada cuánto se vuelve a pedir cada fuente, mientras la página está abierta y a la vista. */
const CADA = { sab: 2 * 60_000, bicis: 60_000, obras: 30 * 60_000 };
/** Qué tan lejos se buscan las obras y las bicicletas «cerca de ti». */
const RADIO_OBRAS = 600;
const RADIO_BICIS = 1500;

let mapa: MapaEnVivo | null = null;
let desde: () => Punto = () => ({ lon: -74.0759, lat: 4.5981 });

const fecha = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" });
const mm = (n: number) => `${n.toLocaleString("es-CO", { maximumFractionDigits: 1 })} mm`;
const metrosDeAgua = (n: number) => `${n.toLocaleString("es-CO", { maximumFractionDigits: 2 })} m`;

async function pedir<T>(estado: Estado<T>, como: () => Promise<T>): Promise<void> {
  try {
    estado.datos = await como();
    estado.pedido = Date.now();
    estado.error = false;
  } catch {
    estado.error = true;
  }
  pintar();
}

const pedirLluvia = () => pedir(lluvia, () => pedirSab(TIPO_LLUVIA));
const pedirNivel = () => pedir(nivel, () => pedirSab(TIPO_NIVEL));
const pedirLasObras = () => pedir(obras, async () => (await pedirObras()).filter((o) => vigente(o, Date.now())));
const pedirLasBicis = () => pedir(bicis, pedirBicis);
const deEsteSitio = async <T>(archivo: string): Promise<T> => {
  const r = await fetch(new URL(`copias/${archivo}`, document.baseURI).href, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${r.status}`);
  return (await r.json()) as T;
};
const pedirAgenda = () => pedir(agenda, () => deEsteSitio<ArchivoAgenda>(ARCHIVO_AGENDA));

/**
 * Arranca lo en vivo: pide todo una vez y luego cada fuente a su ritmo, solo mientras la página se ve (si está
 * en segundo plano, no se gastan datos del teléfono).
 */
export function iniciarEnVivo(elMapa: MapaEnVivo, puntoDeReferencia: () => Punto): void {
  mapa = elMapa;
  desde = puntoDeReferencia;
  void Promise.all([pedirLluvia(), pedirNivel(), pedirLasObras(), pedirLasBicis(), pedirAgenda()]);
  const cada = (ms: number, fn: () => Promise<void>) =>
    setInterval(() => {
      if (document.visibilityState === "visible") void fn();
    }, ms);
  cada(CADA.sab, () => Promise.all([pedirLluvia(), pedirNivel()]).then(() => undefined));
  cada(CADA.bicis, pedirLasBicis);
  cada(CADA.obras, pedirLasObras);
}

/** El mapa abrió (puede ser después de que llegaron los datos): se le ponen las obras y los sensores. */
export function mapaListo(): void {
  pintadoEnMapa = { obras: -1, sab: -1, bicis: -1 };
  pintar();
}

/** Vuelve a calcular lo cercano (cuando te mueves o se mueve el mapa), sin pedir nada nuevo. */
export function refrescarEnVivo(): void {
  if (mapa) pintar();
}

// ───────────────────────────── Armar lo que se ve ─────────────────────────────

function grupo(titulo: string, ...hijos: (Node | null)[]): HTMLElement {
  return el("section", { clase: "vivo-grupo" }, el("h3", {}, titulo), ...hijos);
}

const fila = (principal: string, detalle: string | null, extra?: string | null) => el("li", { clase: "vivo-fila" }, el("span", { clase: "vivo-principal" }, principal), detalle ? el("span", { clase: "vivo-detalle" }, detalle) : null, extra ? el("span", { clase: "vivo-extra" }, extra) : null);
const nota = (texto: string) => el("p", { clase: "nota" }, texto);
const sinRespuesta = (quien: string) => nota(`${quien} no respondió. Se vuelve a intentar en unos minutos.`);

function seccionLluvia(aqui: Punto, ahora: number): HTMLElement {
  if (lluvia.error && !lluvia.datos) return grupo("Lluvia", sinRespuesta("El Sistema de Alerta de Bogotá"));
  if (!lluvia.datos) return grupo("Lluvia", nota("Preguntando a los sensores…"));
  const recientes = lluvia.datos.filter((s) => s.cuando !== null && ahora - s.cuando < SAB_VIEJO_MS);
  const lloviendo = recientes.filter((s) => (s.lectura ?? 0) > 0).length;
  const [cerca] = masCercanos(aqui, recientes, 1);
  const lista = el("ul", { clase: "vivo-lista" });
  if (cerca) {
    const hoy = cerca.acumuladoDia ?? 0;
    lista.append(fila(`${mm(hoy)} hoy · ${clasificarLluvia(hoy)}`, `Sensor ${titulo(cerca.estacion)}${cerca.localidad ? ` (${titulo(cerca.localidad)})` : ""}, a ${textoDeDistancia(cerca.metros)}`, cerca.cuando ? `Última lectura ${textoDeHace(cerca.cuando, ahora)}: ${mm(cerca.lectura ?? 0)}` : null));
  }
  return grupo(
    "Lluvia",
    cerca ? lista : nota("Ningún sensor de lluvia tiene una lectura de la última hora."),
    nota(`${lloviendo === 0 ? "No está lloviendo" : `Está lloviendo en ${lloviendo}`} de los ${recientes.length} sensores con lectura de la última hora. La clasificación (baja, moderada, alta) es la del Sistema de Alerta de Bogotá para la lluvia del día.`),
  );
}

function seccionNivel(aqui: Punto, ahora: number): HTMLElement {
  if (nivel.error && !nivel.datos) return grupo("Ríos y quebradas", sinRespuesta("El Sistema de Alerta de Bogotá"));
  if (!nivel.datos) return grupo("Ríos y quebradas", nota("Preguntando a los sensores…"));
  const conDato = nivel.datos.filter((s) => s.lectura !== null && s.cuando !== null && ahora - s.cuando < SAB_VIEJO_MS);
  const cerca = masCercanos(aqui, conDato, 2);
  const lista = el("ul", { clase: "vivo-lista" }, ...cerca.map((s) => fila(`${s.cauce ? titulo(s.cauce) : "Cauce"}: ${metrosDeAgua(s.lectura!)}`, `Sensor ${titulo(s.estacion)}, a ${textoDeDistancia(s.metros)}`, s.cuando ? `Lectura ${textoDeHace(s.cuando, ahora)}` : null)));
  return grupo(
    "Ríos y quebradas",
    cerca.length > 0 ? lista : nota("Ningún sensor de nivel tiene una lectura de la última hora."),
    nota(`Es la lectura del sensor, no una alerta: el gemelo todavía no dice si el nivel es alto, porque el Sistema de Alerta no publica cómo leer sus umbrales. ${nivel.datos.length - conDato.length} de ${nivel.datos.length} sensores no tienen una lectura reciente.`),
  );
}

function seccionObras(aqui: Punto): HTMLElement {
  const titulo = "Obras y cierres cerca";
  if (obras.error && !obras.datos) return grupo(titulo, sinRespuesta("La Secretaría de Movilidad"));
  if (!obras.datos) return grupo(titulo, nota("Preguntando a la Secretaría de Movilidad…"));
  const cerca = obrasCerca(aqui, obras.datos, RADIO_OBRAS, 4);
  const total = obrasCerca(aqui, obras.datos, RADIO_OBRAS, Infinity).length;
  if (cerca.length === 0) return grupo(titulo, nota(`No hay obras ni desvíos con plan de manejo vigente a menos de ${RADIO_OBRAS} m.`));
  const lista = el(
    "ul",
    { clase: "vivo-lista" },
    ...cerca.map((o) =>
      fila(
        `${o.estado ?? o.que}${o.desde ? ` · ${o.desde}` : ""}${o.hasta ? ` → ${o.hasta}` : ""}`,
        [o.que, o.cierre ? `cierre ${o.cierre.toLowerCase()}` : null, o.fin ? `hasta el ${fecha.format(o.fin)}` : null].filter(Boolean).join(" · "),
        `a ${textoDeDistancia(o.metros)}`,
      ),
    ),
  );
  return grupo(titulo, lista, total > cerca.length ? nota(`Y ${total - cerca.length} más a menos de ${RADIO_OBRAS} m. En el mapa van como líneas punteadas.`) : nota("En el mapa van como líneas punteadas."));
}

function seccionBicis(aqui: Punto, ahora: number): HTMLElement {
  const titulo = "Bicicletas compartidas";
  if (bicis.error && !bicis.datos) return grupo(titulo, sinRespuesta("El sistema de bicicletas compartidas"));
  if (!bicis.datos) return grupo(titulo, nota("Preguntando al sistema…"));
  const cerca = masCercanos(aqui, bicis.datos.estaciones, 3, RADIO_BICIS);
  if (cerca.length === 0) return grupo(titulo, nota(`No hay estaciones a menos de ${textoDeDistancia(RADIO_BICIS)}.`));
  const lista = el(
    "ul",
    { clase: "vivo-lista" },
    ...cerca.map((e) =>
      fila(e.enServicio ? `${e.bicis} ${e.bicis === 1 ? "bici" : "bicis"} · ${e.puestos} ${e.puestos === 1 ? "puesto libre" : "puestos libres"}` : "Fuera de servicio", `${e.nombre}${e.direccion ? ` · ${e.direccion}` : ""}`, `a ${textoDeDistancia(e.metros)}`),
    ),
  );
  return grupo(titulo, lista, bicis.datos.cuando ? nota(`Estado del sistema ${textoDeHace(bicis.datos.cuando, ahora)}.`) : null);
}

/** Cuándo se copió, en palabras: «copia de hoy a las 5:31 a. m.». */
const horaDeCopia = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });

const RADIO_AGENDA = 3000;

function seccionAgenda(aqui: Punto, ahora: number): HTMLElement | null {
  const titulo = "Agenda cultural cerca";
  if (!agenda.datos) return agenda.error ? null : grupo(titulo, nota("Abriendo la copia de la agenda…"));
  const hoy = new Date(ahora).toLocaleDateString("sv-SE", { timeZone: "America/Bogota" });
  const vigentes = agenda.datos.eventos.filter((e) => (e.fin ?? e.inicio ?? hoy) >= hoy);
  const ubicados = vigentes.filter((e): e is typeof e & Punto => e.lon !== null && e.lat !== null);
  const cerca = masCercanos(aqui, ubicados, 4, RADIO_AGENDA);
  const sinUbicar = vigentes.length - ubicados.length;
  const lista = el(
    "ul",
    { clase: "vivo-lista" },
    ...cerca.map((e) =>
      el(
        "li",
        { clase: "vivo-fila" },
        el("a", { clase: "vivo-principal", href: e.url, target: "_blank", rel: "noopener" }, e.titulo),
        el("span", { clase: "vivo-detalle" }, [e.cuando, e.lugar, e.gratis === true ? "gratis" : null].filter(Boolean).join(" · ")),
        el("span", { clase: "vivo-extra" }, `a ${textoDeDistancia(e.metros)}`),
      ),
    ),
  );
  return grupo(
    titulo,
    cerca.length > 0 ? lista : nota(`No hay eventos ubicados a menos de ${textoDeDistancia(RADIO_AGENDA)}.`),
    // Desde el 11 dic 2026 la copia solo se guarda cuando cambian los eventos: la fecha es la del último cambio, no la de la última revisión.
    nota(`Copia diaria de la agenda de bogota.gov.co: se revisa cada mañana y cambió por última vez el ${horaDeCopia.format(Date.parse(agenda.datos.origen.copiada))}. No es en vivo. ${vigentes.length} eventos vigentes${sinUbicar > 0 ? `, ${sinUbicar} sin un lugar que se pudiera ubicar en el mapa` : ""}.`),
  );
}

/** «RIO FUCHA» → «Río Fucha»: solo si viene todo en mayúsculas; si no, como lo escribe la fuente. */
function titulo(t: string): string {
  if (t !== t.toUpperCase()) return t;
  return t
    .toLowerCase()
    .replace(/(^|[\s(-])\p{L}/gu, (c) => c.toUpperCase())
    .replace(/ (De|Del|Y) /g, (c) => c.toLowerCase())
    .replace(/^Rio\b/, "Río");
}

function pintar(): void {
  const aqui = desde();
  const ahora = Date.now();
  // La franja: lo más útil en pocas palabras.
  const partes: string[] = [];
  const [sensor] = lluvia.datos ? masCercanos(aqui, lluvia.datos.filter((s) => s.cuando !== null && ahora - s.cuando < SAB_VIEJO_MS), 1) : [];
  if (sensor) partes.push(`${mm(sensor.acumuladoDia ?? 0)} de lluvia hoy`);
  if (obras.datos) {
    const n = obrasCerca(aqui, obras.datos, RADIO_OBRAS, Infinity).length;
    partes.push(n === 0 ? "sin obras cerca" : `${n} ${n === 1 ? "obra" : "obras"} cerca`);
  }
  const ultimos = [sensor?.cuando ?? null, bicis.datos?.cuando ?? null].filter((x): x is number => x !== null);
  mostrarEnVivo({
    franja: partes.length > 0 ? partes.join(" · ") : "Preguntando…",
    actualizado: ultimos.length > 0 ? Math.max(...ultimos) : undefined,
    procedencia:
      "La lluvia, los ríos, las obras y las bicicletas, al momento y directo de cada fuente, sin guardar nada: sensores del Sistema de Alerta de Bogotá (IDIGER; la lluvia por minuto tiene licencia no comercial), planes de manejo de tránsito y desvíos por obra vigentes (Secretaría de Movilidad) y estado del sistema de bicicletas compartidas (GBFS). Lo cercano se calcula en tu teléfono: a las fuentes se les pide toda la ciudad, así que no saben dónde estás. La agenda es una copia del día que guarda este sitio.",
    contenido: [seccionLluvia(aqui, ahora), seccionNivel(aqui, ahora), seccionObras(aqui), seccionBicis(aqui, ahora), seccionAgenda(aqui, ahora)].filter((x): x is HTMLElement => x !== null),
  });
  pintarMapa();
}

let pintadoEnMapa = { obras: -1, sab: -1, bicis: -1 };

function pintarMapa(): void {
  if (!mapa) return;
  // Solo se rehace el GeoJSON cuando llegan datos nuevos, no cada vez que te mueves.
  const clave = { obras: obras.pedido ?? 0, sab: Math.max(lluvia.pedido ?? 0, nivel.pedido ?? 0), bicis: bicis.pedido ?? 0 };
  if (clave.obras === pintadoEnMapa.obras && clave.sab === pintadoEnMapa.sab && clave.bicis === pintadoEnMapa.bicis) return;
  pintadoEnMapa = clave;
  const lineas: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: (obras.datos ?? []).map((o) => ({ type: "Feature", geometry: { type: "LineString", coordinates: o.linea }, properties: { k: o.que === "Desvío por obra" ? "desvio" : "obra" } })),
  };
  const puntos: GeoJSON.Feature[] = [];
  for (const s of lluvia.datos ?? []) puntos.push({ type: "Feature", geometry: { type: "Point", coordinates: [s.lon, s.lat] }, properties: { k: "lluvia" } });
  for (const s of nivel.datos ?? []) puntos.push({ type: "Feature", geometry: { type: "Point", coordinates: [s.lon, s.lat] }, properties: { k: "nivel" } });
  for (const e of bicis.datos?.estaciones ?? []) puntos.push({ type: "Feature", geometry: { type: "Point", coordinates: [e.lon, e.lat] }, properties: { k: "bici", apagada: e.enServicio ? 0 : 1 } });
  mapa.ponerEnVivo(lineas, { type: "FeatureCollection", features: puntos });
}
