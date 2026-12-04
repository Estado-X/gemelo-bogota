/**
 * La lógica del visor liviano en funciones puras, sin MapLibre ni DOM, para poder probarlas
 * (pruebas/visor.test.ts): los bloques y sus tipos, lo encendido y el enlace, las expresiones de los
 * filtros, los textos de la ficha y la agrupación de los lugares cercanos por manzana.
 *
 * El contrato de los datos está en `src/ciudad-liviana.ts`.
 */
import { BIT_CATEGORIA, SUBTIPOS, type ArchivoEquipamientos, type ComoSePego, type Equipamiento, type IdCategoriaLiviana, type Subtipo } from "../../src/ciudad-liviana";

export interface Categoria {
  id: IdCategoriaLiviana;
  nombre: string;
  bit: number;
  /** La variable de estilos.css con su color. */
  color: string;
  /** Sus tipos de lugar, en el orden del panel. */
  tipos: readonly Subtipo[];
}

/**
 * Los cinco bloques, en el orden del panel: Educación, Salud, Seguridad y emergencias, Movilidad y Cultura.
 * Los nombres son los de `CATEGORIAS_EQUIPAMIENTO` de `src/edificios.ts`; se copian aquí para no traerse al
 * visor ese módulo (y con él el esquema del catálogo y zod). La prueba comprueba que sigan iguales.
 */
const NOMBRES: Record<IdCategoriaLiviana, string> = { salud: "Salud", educacion: "Educación", seguridad: "Seguridad y emergencias", cultura: "Cultura", movilidad: "Movilidad" };
export const CATEGORIAS: readonly Categoria[] = (["educacion", "salud", "seguridad", "movilidad", "cultura"] as const).map((id) => ({
  id,
  nombre: NOMBRES[id],
  bit: BIT_CATEGORIA[id],
  color: `--cat-${id}`,
  tipos: SUBTIPOS[id],
}));

/** Cada tipo de lugar: su nombre en plural (panel) y en singular (ficha), y su bloque. */
export interface Tipo {
  id: Subtipo;
  categoria: IdCategoriaLiviana;
  nombre: string;
  uno: string;
}

const NOMBRES_DE_TIPO: Record<Subtipo, [string, string]> = {
  ips: ["Instituciones de salud (IPS)", "Institución de salud (IPS)"],
  colegio: ["Colegios", "Colegio"],
  policia: ["Estaciones de policía", "Estación de policía"],
  cai: ["CAI", "CAI (Comando de Atención Inmediata)"],
  bomberos: ["Estaciones de bomberos", "Estación de bomberos"],
  cultural: ["Lugares de cultura", "Lugar de cultura"],
  transmilenio: ["Estaciones de TransMilenio", "Estación de TransMilenio"],
  metro: ["Estaciones del metro", "Estación del metro"],
};

/** Todos los tipos, en el orden del panel. */
export const TIPOS: readonly Tipo[] = CATEGORIAS.flatMap((c) => c.tipos.map((id) => ({ id, categoria: c.id, nombre: NOMBRES_DE_TIPO[id][0], uno: NOMBRES_DE_TIPO[id][1] })));
export const TODOS_LOS_TIPOS: readonly Subtipo[] = TIPOS.map((t) => t.id);

/**
 * Los nombres de los grupos de uso de Catastro, en el orden de `GRUPOS_DE_USO` de `src/edificios.ts`
 * (el índice es `u` en las teselas). Copiados por la misma razón; la prueba comprueba que sigan iguales.
 */
export const NOMBRES_DE_USO: readonly string[] = ["Vivienda", "Comercio, hoteles y restaurantes", "Oficinas", "Industria y bodegas", "Educación", "Salud", "Institucional y oficial", "Cultura", "Culto", "Recreación y deporte", "Parqueaderos", "Otros usos"];

export function categoria(id: IdCategoriaLiviana): Categoria {
  return CATEGORIAS.find((c) => c.id === id)!;
}

export function tipo(id: Subtipo): Tipo {
  return TIPOS.find((t) => t.id === id)!;
}

export function esCategoria(texto: string): texto is IdCategoriaLiviana {
  return CATEGORIAS.some((c) => c.id === texto);
}

export function esTipo(texto: string): texto is Subtipo {
  return TIPOS.some((t) => t.id === texto);
}

/** Las categorías de una construcción, leídas de su suma de bits `c`. */
export function categoriasDe(c: unknown): IdCategoriaLiviana[] {
  const n = typeof c === "number" && Number.isFinite(c) ? Math.trunc(c) : 0;
  return CATEGORIAS.filter((k) => Math.floor(n / k.bit) % 2 === 1).map((k) => k.id);
}

// ───────────────────────────── Lo encendido ─────────────────────────────

/** Cómo está un bloque: con todos sus tipos encendidos, con algunos o con ninguno. */
export type EstadoDelBloque = "todo" | "parte" | "nada";

export function estadoDelBloque(id: IdCategoriaLiviana, encendidos: readonly Subtipo[]): EstadoDelBloque {
  const tipos = categoria(id).tipos;
  const n = tipos.filter((t) => encendidos.includes(t)).length;
  return n === 0 ? "nada" : n === tipos.length ? "todo" : "parte";
}

/** Los tipos encendidos, en el orden del panel y sin repetir. */
export function ordenar(tipos: readonly Subtipo[]): Subtipo[] {
  return TODOS_LOS_TIPOS.filter((t) => tipos.includes(t));
}

/** Enciende o apaga un bloque entero. */
export function alternarBloque(id: IdCategoriaLiviana, encendidos: readonly Subtipo[]): Subtipo[] {
  const tipos = categoria(id).tipos;
  const prender = estadoDelBloque(id, encendidos) !== "todo";
  return ordenar(prender ? [...encendidos, ...tipos] : encendidos.filter((t) => !tipos.includes(t)));
}

/** Enciende o apaga un tipo. */
export function alternarTipo(id: Subtipo, encendidos: readonly Subtipo[]): Subtipo[] {
  return ordenar(encendidos.includes(id) ? encendidos.filter((t) => t !== id) : [...encendidos, id]);
}

// ───────────────────────────── El enlace ─────────────────────────────

/** En el enlace, «nada encendido» se escribe así: sin `ver`, todo abre encendido. */
const NADA = "nada";

/**
 * Lo encendido que trae el enlace. Sin `ver`, todo encendido (así abre el visor). `ver` lleva bloques enteros
 * (`salud`) o tipos sueltos (`cai`), separados por comas; `ver=nada` es todo apagado. Lo que no es ni bloque ni
 * tipo se ignora. Los enlaces de la v0.5 (`?ver=salud,cultura`) siguen sirviendo.
 */
export function filtrosDelEnlace(busqueda: string): Subtipo[] {
  const ver = new URLSearchParams(busqueda).get("ver");
  if (ver === null) return [...TODOS_LOS_TIPOS];
  const pedidos = ver.split(",").map((t) => t.trim());
  const tipos: Subtipo[] = [];
  for (const p of pedidos) {
    if (esCategoria(p)) tipos.push(...categoria(p).tipos);
    else if (esTipo(p)) tipos.push(p);
  }
  return ordenar(tipos);
}

/** El enlace con lo encendido, para compartir la misma vista: los bloques enteros por su nombre y los demás tipo por tipo. */
export function enlaceConFiltros(url: string, encendidos: readonly Subtipo[]): string {
  const u = new URL(url);
  const lista = ordenar(encendidos);
  if (lista.length === TODOS_LOS_TIPOS.length) u.searchParams.delete("ver");
  else if (lista.length === 0) u.searchParams.set("ver", NADA);
  else
    u.searchParams.set(
      "ver",
      CATEGORIAS.flatMap((c) => {
        const estado = estadoDelBloque(c.id, lista);
        return estado === "todo" ? [c.id] : estado === "parte" ? c.tipos.filter((t) => lista.includes(t)) : [];
      }).join(","),
    );
  return u.toString().replace(/%2C/g, ",");
}

// ───────────────────────────── Expresiones de MapLibre ─────────────────────────────

type Expresion = unknown[];

/**
 * ¿Tiene la construcción esta categoría? MapLibre no trae operaciones de bits, así que se lee el bit
 * con aritmética: `floor(c / bit) % 2 == 1`. Sin `c`, cuenta como 0.
 */
export function tieneCategoria(id: IdCategoriaLiviana): Expresion {
  return ["==", ["%", ["floor", ["/", ["coalesce", ["get", "c"], 0], BIT_CATEGORIA[id]]], 2], 1];
}

/**
 * Qué construcciones de un bloque se pintan con su color, o null si ninguna:
 *  - con el bloque entero encendido, todas las que tienen su bit;
 *  - con solo algunos tipos, las que tienen su bit y además un lugar de esos tipos (por su id `e`);
 *  - con el bloque apagado, ninguna.
 */
export function filtroDelBloque(id: IdCategoriaLiviana, encendidos: readonly Subtipo[], todos: readonly Equipamiento[]): Expresion | null {
  const estado = estadoDelBloque(id, encendidos);
  if (estado === "nada") return null;
  if (estado === "todo") return tieneCategoria(id);
  const ids = [...new Set(todos.filter((x) => x.categoria === id && encendidos.includes(x.subtipo) && x.edificio !== null).map((x) => x.edificio!))].sort((a, b) => a - b);
  if (ids.length === 0) return null;
  return ["all", tieneCategoria(id), ["in", ["get", "e"], ["literal", ids]]];
}

/** El filtro de los puntos: los lugares de los tipos encendidos (`s` en el GeoJSON de los puntos). */
export function filtroDePuntos(encendidos: readonly Subtipo[]): Expresion {
  return ["in", ["get", "s"], ["literal", ordenar(encendidos)]];
}

// ───────────────────────────── Textos de la ficha ─────────────────────────────

export interface TextoDeDireccion {
  /** La dirección que se muestra, o null si no hay ninguna. */
  direccion: string | null;
  /** Qué tan confiable es, en palabras claras. */
  nota: string;
  /** Para el estilo: revisada, con aviso o sin dato. */
  estado: "revisada" | "aviso" | "sin-dato";
}

/**
 * La dirección y su revisión, como las dice el visor:
 *  - `casa`: «Dirección revisada con Catastro» (se muestra la de la placa; si no vino, la de la fuente).
 *  - `no-casa`: la de la fuente, con el aviso «No casa con las placas de Catastro».
 *  - `sin-dato`: «La fuente no publica la dirección».
 */
export function textoDeDireccion(e: Pick<Equipamiento, "revision" | "direccion_fuente" | "direccion_catastro">): TextoDeDireccion {
  const limpia = (t: string | null) => (t && t.trim() ? t.trim() : null);
  const fuente = limpia(e.direccion_fuente);
  const catastro = limpia(e.direccion_catastro);
  if (e.revision === "casa" && (catastro ?? fuente)) return { direccion: catastro ?? fuente, nota: "Dirección revisada con Catastro", estado: "revisada" };
  if (e.revision === "no-casa" && fuente) return { direccion: fuente, nota: "No casa con las placas de Catastro", estado: "aviso" };
  return { direccion: null, nota: "La fuente no publica la dirección", estado: "sin-dato" };
}

/** Cómo quedó pegado el lugar a la construcción, en una frase. */
export function textoDeComo(como: ComoSePego): string {
  if (como === "adentro") return "El punto de la fuente cae dentro de esta construcción.";
  if (como === "a-30-m") return "El punto de la fuente queda a 30 m o menos de esta construcción, y es la más cercana.";
  return "El punto de la fuente no cae en ninguna construcción ni queda a 30 m de una.";
}

function metrosDe(a: unknown): number {
  return typeof a === "number" && Number.isFinite(a) && a > 0 ? a : 3;
}

/** Los pisos que dibuja la altura `a` (pisos × 3, mínimo 3). */
export function textoDePisos(a: unknown): string {
  const pisos = Math.max(1, Math.round(metrosDe(a) / 3));
  return pisos === 1 ? "1 piso" : `${pisos} pisos`;
}

/** La altura aproximada: la que dibuja el mapa, con los pisos de Catastro por 3 m. */
export function textoDeAltura(a: unknown): string {
  return `Unos ${cifra(metrosDe(a))} m`;
}

/** El grupo de uso de Catastro, por su índice `u` en `GRUPOS_DE_USO`. */
export function textoDeUso(u: unknown): string {
  const nombre = typeof u === "number" && Number.isInteger(u) ? NOMBRES_DE_USO[u] : undefined;
  return nombre ?? "Catastro no dice el uso";
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «2026-11-23» → «23 de noviembre de 2026». Si no es una fecha, la deja tal cual. */
export function fechaClara(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const mes = MESES[Number(m[2]) - 1];
  return mes ? `${Number(m[3])} de ${mes} de ${m[1]}` : iso;
}

/** «2026-11-23» → «23 nov 2026», para las líneas cortas del panel. */
export function fechaCorta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const mes = MESES[Number(m[2]) - 1];
  return mes ? `${Number(m[3])} ${mes.slice(0, 3)} ${m[1]}` : iso;
}

/** «Creative Commons Atribución-CompartirIgual 4.0» → «CC BY-SA 4.0». Otra licencia queda tal cual. */
export function licenciaCorta(nombre: string): string {
  const m = /^Creative Commons (.+?) (\d\.\d)$/.exec(nombre.trim());
  if (!m) return nombre;
  const partes: Record<string, string> = { Atribución: "BY", CompartirIgual: "SA", NoComercial: "NC", SinDerivadas: "ND" };
  const siglas = m[1]!.split("-").map((p) => partes[p.trim()]);
  if (siglas.some((s) => !s)) return nombre;
  return `CC ${siglas.join("-")} ${m[2]}`;
}

/** «12.345»: los números como se escriben en Colombia, sin depender del idioma del navegador. */
export function cifra(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

type Fuente = ArchivoEquipamientos["fuentes"][number];

/** Las fuentes de los lugares de un tipo, sin repetir: de ahí salen su fecha, su fuente y su licencia en el panel. */
export function fuentesDelTipo(id: Subtipo, todos: readonly Equipamiento[], fuentes: readonly Fuente[]): Fuente[] {
  const usadas = new Set(todos.filter((x) => x.subtipo === id).map((x) => x.fuente));
  return fuentes.filter((f) => usadas.has(f.id));
}

/** Cuántos lugares hay de cada tipo. */
export function cuentasPorTipo(todos: readonly Equipamiento[]): Record<Subtipo, number> {
  const cuentas = Object.fromEntries(TODOS_LOS_TIPOS.map((t) => [t, 0])) as Record<Subtipo, number>;
  for (const x of todos) cuentas[x.subtipo] = (cuentas[x.subtipo] ?? 0) + 1;
  return cuentas;
}

// ───────────────────────────── Lugares cercanos por manzana ─────────────────────────────

const M_LAT = 110_574;
const M_LON = 111_320;

export function distanciaMetros(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const dx = (a.lon - b.lon) * M_LON * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const dy = (a.lat - b.lat) * M_LAT;
  return Math.hypot(dx, dy);
}

/**
 * Hasta dónde llegan «las manzanas vecinas»: los lugares a esta distancia o menos de lo elegido. El archivo
 * de equipamientos trae el código de cada manzana pero no su forma, así que la vecindad se mide en metros.
 */
export const RADIO_VECINAS_M = 250;

export interface LugarCercano {
  lugar: Equipamiento;
  /** Metros, en línea recta, desde lo elegido. */
  distancia: number;
}

export interface GrupoDeManzana {
  /** El código de la manzana catastral, o null para los que no caen en ninguna. */
  manzana: string | null;
  /** ¿Es la manzana de lo elegido? */
  misma: boolean;
  lugares: LugarCercano[];
}

/** Lo elegido: lugares del archivo, o el punto tocado en una construcción sin lugares (id negativo, sin manzana). */
export type Elegido = Pick<Equipamiento, "id" | "manzana" | "lon" | "lat">;

/**
 * Los otros lugares de una categoría en la manzana de lo elegido y en las vecinas, agrupados por manzana:
 * primero la misma manzana, después las demás de la más cercana a la más lejana. Dentro de cada una, del
 * más cercano al más lejano (y por nombre si empatan). Lo elegido no se repite en la lista.
 */
export function lugaresCercanos(elegidos: readonly Elegido[], todos: readonly Equipamiento[], id: IdCategoriaLiviana, radio = RADIO_VECINAS_M): GrupoDeManzana[] {
  if (elegidos.length === 0) return [];
  const yaEstan = new Set(elegidos.map((e) => e.id));
  const propias = new Set(elegidos.map((e) => e.manzana).filter((m): m is string => m !== null));
  const cercanos: LugarCercano[] = [];
  for (const lugar of todos) {
    if (lugar.categoria !== id || yaEstan.has(lugar.id)) continue;
    const distancia = Math.min(...elegidos.map((e) => distanciaMetros(e, lugar)));
    const enLaMisma = lugar.manzana !== null && propias.has(lugar.manzana);
    if (enLaMisma || distancia <= radio) cercanos.push({ lugar, distancia });
  }
  const grupos = new Map<string, GrupoDeManzana>();
  for (const c of cercanos) {
    const clave = c.lugar.manzana ?? "";
    let grupo = grupos.get(clave);
    if (!grupo) {
      grupo = { manzana: c.lugar.manzana, misma: c.lugar.manzana !== null && propias.has(c.lugar.manzana), lugares: [] };
      grupos.set(clave, grupo);
    }
    grupo.lugares.push(c);
  }
  const porDistancia = (a: LugarCercano, b: LugarCercano) => a.distancia - b.distancia || a.lugar.nombre.localeCompare(b.lugar.nombre, "es");
  const lista = [...grupos.values()];
  for (const g of lista) g.lugares.sort(porDistancia);
  const minima = (g: GrupoDeManzana) => g.lugares[0]?.distancia ?? Infinity;
  return lista.sort((a, b) => Number(b.misma) - Number(a.misma) || Number(a.manzana === null) - Number(b.manzana === null) || minima(a) - minima(b));
}

/**
 * La manzana de una construcción: la `m` de su tesela (v1, en todas las que caen en una manzana) o, si no la
 * trae, la de sus lugares. Null si no se sabe.
 */
export function manzanaDeLaConstruccion(m: unknown, lugares: readonly Pick<Equipamiento, "manzana">[]): string | null {
  if (typeof m === "string" && m.trim() !== "") return m.trim();
  return lugares.find((l) => l.manzana !== null)?.manzana ?? null;
}

export interface CercanosDelBloque {
  categoria: IdCategoriaLiviana;
  grupos: GrupoDeManzana[];
}

/**
 * Lo que hay en la manzana de lo elegido y en las vecinas, bloque por bloque, para cualquier construcción
 * (tenga lugares o no). Se mide desde sus lugares y desde el punto tocado, que lleva la manzana de la
 * construcción. Entran los bloques encendidos que tienen algo cerca y, siempre, los de sus propios lugares
 * (aunque no haya otros, para decirlo).
 */
export function cercanosDeLaFicha(
  lugares: readonly Equipamiento[],
  manzana: string | null,
  donde: { lon: number; lat: number } | null,
  todos: readonly Equipamiento[],
  encendidos: readonly Subtipo[],
): CercanosDelBloque[] {
  const elegidos: Elegido[] = [...lugares];
  if (donde) elegidos.push({ id: -1, manzana, lon: donde.lon, lat: donde.lat });
  if (elegidos.length === 0) return [];
  return CATEGORIAS.flatMap((c) => {
    const propio = lugares.some((l) => l.categoria === c.id);
    if (!propio && estadoDelBloque(c.id, encendidos) === "nada") return [];
    const grupos = lugaresCercanos(elegidos, todos, c.id);
    return propio || grupos.length > 0 ? [{ categoria: c.id, grupos }] : [];
  });
}

/** Los lugares de una construcción, por su id `e`: primero los de los tipos encendidos, en el orden del panel. */
export function equipamientosDelEdificio(e: number, todos: readonly Equipamiento[], encendidos: readonly Subtipo[] = []): Equipamiento[] {
  const orden = (x: Equipamiento) => (encendidos.includes(x.subtipo) ? 0 : 1) * 100 + TODOS_LOS_TIPOS.indexOf(x.subtipo);
  return todos.filter((x) => x.edificio === e).sort((a, b) => orden(a) - orden(b) || a.nombre.localeCompare(b.nombre, "es"));
}

/** Los lugares de los tipos encendidos dentro de una caja [oeste, sur, este, norte], del centro hacia afuera. */
export function lugaresEnLaCaja(todos: readonly Equipamiento[], encendidos: readonly Subtipo[], caja: readonly [number, number, number, number], centro: { lon: number; lat: number }): Equipamiento[] {
  return todos
    .filter((x) => encendidos.includes(x.subtipo) && x.lon >= caja[0] && x.lon <= caja[2] && x.lat >= caja[1] && x.lat <= caja[3])
    .map((x) => ({ x, d: distanciaMetros(x, centro) }))
    .sort((a, b) => a.d - b.d)
    .map((v) => v.x);
}

// ───────────────────────────── El archivo ─────────────────────────────

/**
 * Revisa que el archivo de equipamientos tenga la forma del contrato (versión 2) antes de usarlo. Devuelve el
 * archivo o un mensaje en palabras claras de qué falla.
 */
export function revisarArchivo(datos: unknown): { archivo: ArchivoEquipamientos & { ejemplo?: string }; problema: null } | { archivo: null; problema: string } {
  const mal = (problema: string) => ({ archivo: null, problema }) as const;
  if (typeof datos !== "object" || datos === null) return mal("El archivo de equipamientos no es un objeto JSON.");
  const d = datos as Record<string, unknown>;
  if (d["version"] !== 2) return mal("El archivo de equipamientos no es de la versión 2 del contrato: hay que armarlo de nuevo con npm run ciudad-liviana.");
  if (!Array.isArray(d["fuentes"])) return mal("El archivo de equipamientos no trae la lista de fuentes.");
  if (!Array.isArray(d["equipamientos"])) return mal("El archivo de equipamientos no trae la lista de equipamientos.");
  for (const [i, e] of (d["equipamientos"] as unknown[]).entries()) {
    const x = e as Record<string, unknown>;
    const bien =
      typeof x === "object" &&
      x !== null &&
      typeof x["id"] === "number" &&
      typeof x["categoria"] === "string" &&
      esCategoria(x["categoria"]) &&
      typeof x["subtipo"] === "string" &&
      (categoria(x["categoria"]).tipos as readonly string[]).includes(x["subtipo"]) &&
      typeof x["nombre"] === "string" &&
      typeof x["lon"] === "number" &&
      typeof x["lat"] === "number" &&
      (x["edificio"] === null || typeof x["edificio"] === "number") &&
      ["casa", "no-casa", "sin-dato"].includes(String(x["revision"]));
    if (!bien) return mal(`El lugar número ${i + 1} del archivo de equipamientos no tiene la forma del contrato.`);
  }
  return { archivo: d as unknown as ArchivoEquipamientos & { ejemplo?: string }, problema: null };
}

/** Una fuente de lo verde, como la trae `verde.pmtiles` en sus metadatos (`fuentes`). */
export interface FuenteVerde {
  capa: string;
  id: string;
  nombre: string;
  bajada: string;
  licencia: string;
  url: string;
}

/** Las fuentes que traen los metadatos de `verde.pmtiles`, si tienen la forma esperada; las demás se ignoran. */
export function fuentesDeLoVerde(metadatos: Record<string, unknown> | null): FuenteVerde[] {
  const lista = metadatos?.["fuentes"];
  if (!Array.isArray(lista)) return [];
  return lista.filter((f): f is FuenteVerde => {
    const x = f as Record<string, unknown>;
    return typeof x === "object" && x !== null && ["capa", "id", "nombre", "bajada", "licencia", "url"].every((k) => typeof x[k] === "string");
  });
}
