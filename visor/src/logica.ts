/**
 * La lógica del visor liviano en funciones puras, sin MapLibre ni DOM, para poder probarlas
 * (pruebas/visor.test.ts): los bloques y sus tipos, lo encendido y el enlace, las expresiones de los
 * filtros, los textos de la ficha, la agrupación de los lugares cercanos por manzana y las capas de la ciudad
 * (estrato, amenazas del POT y metro, v1.1).
 *
 * El contrato de los datos está en `src/ciudad-liviana.ts`.
 */
import { BIT_AMENAZA, BIT_CATEGORIA, CAPA_AMENAZA, CAPA_CONSTRUCCIONES, CAPA_METRO, SUBTIPOS, type ArchivoEquipamientos, type IdAmenaza, type ComoSePego, type Equipamiento, type IdCategoriaLiviana, type Subtipo } from "../../src/ciudad-liviana";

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
const NOMBRES: Record<IdCategoriaLiviana, string> = { salud: "Salud", educacion: "Educación", seguridad: "Seguridad y emergencias", cultura: "Cultura", movilidad: "Movilidad", servicios: "Servicios" };
export const CATEGORIAS: readonly Categoria[] = (["educacion", "salud", "seguridad", "movilidad", "cultura", "servicios"] as const).map((id) => ({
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
  urgencias: ["Urgencias", "Servicio de urgencias"],
  vacunacion: ["Puntos de vacunación", "Punto de vacunación"],
  wifi: ["Wifi gratis", "Punto de wifi gratis"],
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
  /** Para el estilo: revisada, con aviso, solo de Catastro (v1.4) o sin dato. */
  estado: "revisada" | "aviso" | "catastro" | "sin-dato";
}

/**
 * La dirección y su revisión, como las dice el visor:
 *  - `casa`: «Dirección revisada con Catastro» (se muestra la de la placa; si no vino, la de la fuente).
 *  - `no-casa`: la de la fuente, con el aviso «No casa con las placas de Catastro».
 *  - `sin-revisar` (v1.3): la de la fuente, con «Como la publica la fuente; sin revisar con Catastro».
 *  - `solo-catastro` (v1.4): la de la placa del predio, con «Dirección según Catastro (la fuente no la publica)».
 *  - `sin-dato`: «La fuente no publica la dirección».
 */
export function textoDeDireccion(e: Pick<Equipamiento, "revision" | "direccion_fuente" | "direccion_catastro">): TextoDeDireccion {
  const limpia = (t: string | null) => (t && t.trim() ? t.trim() : null);
  const fuente = limpia(e.direccion_fuente);
  const catastro = limpia(e.direccion_catastro);
  if (e.revision === "casa" && (catastro ?? fuente)) return { direccion: catastro ?? fuente, nota: "Dirección revisada con Catastro", estado: "revisada" };
  if (e.revision === "no-casa" && fuente) return { direccion: fuente, nota: "No casa con las placas de Catastro", estado: "aviso" };
  if (e.revision === "sin-revisar" && fuente) return { direccion: fuente, nota: "Como la publica la fuente; sin revisar con Catastro", estado: "aviso" };
  if (e.revision === "solo-catastro" && catastro) return { direccion: catastro, nota: "Dirección según Catastro (la fuente no la publica)", estado: "catastro" };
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
 * Junta `equipamientos.json` con `servicios.json` (v1.3): las fuentes y los lugares de los dos, en ese orden.
 * Si falta el segundo, queda el primero tal cual.
 */
export function juntarArchivos(a: ArchivoEquipamientos, b: ArchivoEquipamientos | null): ArchivoEquipamientos {
  if (!b) return a;
  return { ...a, fuentes: [...a.fuentes, ...b.fuentes], equipamientos: [...a.equipamientos, ...b.equipamientos] };
}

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
      ["casa", "no-casa", "sin-dato", "sin-revisar", "solo-catastro"].includes(String(x["revision"]));
    if (!bien) return mal(`El lugar número ${i + 1} del archivo de equipamientos no tiene la forma del contrato.`);
  }
  return { archivo: d as unknown as ArchivoEquipamientos & { ejemplo?: string }, problema: null };
}

/**
 * Una fuente de un archivo de teselas, como la traen sus metadatos (`fuentes`): la forma de
 * `ArchivoEquipamientos.fuentes`. `capa` es opcional: si viene, une la fuente con su capa; si no, se une por el
 * id de la ficha del catálogo.
 */
export interface FuenteDeArchivo {
  capa?: string;
  id: string;
  nombre: string;
  bajada: string;
  licencia: string;
  url: string;
}
/** El nombre de la v1, para lo verde. */
export type FuenteVerde = FuenteDeArchivo;

/** Las fuentes que traen los metadatos de un archivo de teselas, si tienen la forma esperada; las demás se ignoran. */
export function fuentesDelArchivo(metadatos: Record<string, unknown> | null | undefined): FuenteDeArchivo[] {
  const lista = metadatos?.["fuentes"];
  if (!Array.isArray(lista)) return [];
  return lista.filter((f): f is FuenteDeArchivo => {
    const x = f as Record<string, unknown>;
    return typeof x === "object" && x !== null && ["id", "nombre", "bajada", "licencia", "url"].every((k) => typeof x[k] === "string") && (x["capa"] === undefined || typeof x["capa"] === "string");
  });
}

/** Las fuentes de `verde.pmtiles` (con o sin `capa`). */
export const fuentesDeLoVerde = fuentesDelArchivo;

/** La fuente de una capa: la que trae su `capa` o, si ninguna la trae, la del id de su ficha del catálogo. */
export function fuenteDeCapa(fuentes: readonly FuenteDeArchivo[], capa: string, idFicha: string): FuenteDeArchivo | undefined {
  return fuentes.find((f) => f.capa === capa) ?? fuentes.find((f) => f.capa === undefined && f.id === idFicha);
}

// ───────────────────────────── Capas de la ciudad (v1.1) ─────────────────────────────

export type IdCapa = "estrato" | IdAmenaza | "metro";

export interface CapaDeLaCiudad {
  id: IdCapa;
  /** Su nombre en el panel. */
  nombre: string;
  /** La ficha del catálogo de donde sale: su nombre y su licencia, si el archivo no los trae. */
  ficha: string;
  /** Su capa dentro de `capas.pmtiles`, o null si sale de `bogota.pmtiles` (el estrato). */
  capa: string | null;
}

/** Las cuatro amenazas del POT, en el orden del panel. */
export const AMENAZAS: readonly IdAmenaza[] = ["inundacion", "jarillon", "movimiento", "incendio"];

/** Cada amenaza: su nombre en el panel, cómo se dice en una frase («en amenaza alta de …») y su ficha. */
const NOMBRES_DE_AMENAZA: Record<IdAmenaza, { nombre: string; frase: string; ficha: string }> = {
  inundacion: { nombre: "Inundación por desbordamiento", frase: "inundación por desbordamiento", ficha: "pot-amenaza-inundacion-desbordamiento" },
  jarillon: { nombre: "Rompimiento de jarillón", frase: "inundación por rompimiento de jarillón", ficha: "pot-amenaza-inundacion-rompimiento-jarillon" },
  movimiento: { nombre: "Movimiento en masa", frase: "movimiento en masa", ficha: "pot-amenaza-movimiento-masa-urbano" },
  incendio: { nombre: "Incendio forestal", frase: "incendio forestal", ficha: "pot-amenaza-incendio-forestal-urbano" },
};

/** Las capas que se encienden en el panel, en su orden: el estrato, las cuatro amenazas y la Línea 1 del Metro. */
export const CAPAS: readonly CapaDeLaCiudad[] = [
  { id: "estrato", nombre: "Estrato", ficha: "sdp-estratificacion-manzana", capa: null },
  ...AMENAZAS.map((id) => ({ id, nombre: NOMBRES_DE_AMENAZA[id].nombre, ficha: NOMBRES_DE_AMENAZA[id].ficha, capa: CAPA_AMENAZA[id] })),
  { id: "metro", nombre: "Línea 1 del Metro", ficha: "metro-linea1-trazado", capa: CAPA_METRO },
];
export const TODAS_LAS_CAPAS: readonly IdCapa[] = CAPAS.map((c) => c.id);

export function capaDeLaCiudad(id: IdCapa): CapaDeLaCiudad {
  return CAPAS.find((c) => c.id === id)!;
}

export function esCapa(texto: string): texto is IdCapa {
  return (TODAS_LAS_CAPAS as readonly string[]).includes(texto);
}

export function esAmenaza(id: IdCapa): id is IdAmenaza {
  return (AMENAZAS as readonly string[]).includes(id);
}

/** Las capas encendidas, en el orden del panel y sin repetir. */
export function ordenarCapas(capas: readonly IdCapa[]): IdCapa[] {
  return TODAS_LAS_CAPAS.filter((c) => capas.includes(c));
}

export function alternarCapa(id: IdCapa, encendidas: readonly IdCapa[]): IdCapa[] {
  return ordenarCapas(encendidas.includes(id) ? encendidas.filter((c) => c !== id) : [...encendidas, id]);
}

/** Las amenazas encendidas, en el orden del panel. */
export function amenazasEncendidas(capas: readonly IdCapa[]): IdAmenaza[] {
  return AMENAZAS.filter((a) => capas.includes(a));
}

/**
 * Las capas que trae el enlace (`capas=estrato,inundacion,metro`). Sin `capas`, todas apagadas: así abre el
 * visor. Lo que no es una capa se ignora.
 */
export function capasDelEnlace(busqueda: string): IdCapa[] {
  const capas = new URLSearchParams(busqueda).get("capas");
  if (!capas) return [];
  return ordenarCapas(capas.split(",").map((c) => c.trim()).filter(esCapa));
}

/** El enlace con las capas encendidas; sin ninguna, el enlace no lleva `capas`. */
export function enlaceConCapas(url: string, capas: readonly IdCapa[]): string {
  const u = new URL(url);
  const lista = ordenarCapas(capas);
  if (lista.length === 0) u.searchParams.delete("capas");
  else u.searchParams.set("capas", lista.join(","));
  return u.toString().replace(/%2C/g, ",");
}

// ── Qué traen los archivos ──

/** Qué capas se pueden encender con los archivos que hay. Lo que falta se muestra como no disponible. */
export interface Disponibles {
  /** `bogota.pmtiles` trae `s`. */
  estrato: boolean;
  /** `bogota.pmtiles` trae `x`: se pueden resaltar las construcciones en amenaza alta. */
  amenazaPorConstruccion: boolean;
  /** `capas.pmtiles` trae las zonas de cada amenaza. */
  zonas: Record<IdAmenaza, boolean>;
  /** `capas.pmtiles` trae el trazado del metro. */
  metro: boolean;
}

/** Nada disponible: así queda mientras abre el mapa o si no abre. */
export const NADA_DISPONIBLE: Disponibles = { estrato: false, amenazaPorConstruccion: false, zonas: { inundacion: false, jarillon: false, movimiento: false, incendio: false }, metro: false };

/** Las capas que declara un archivo en `vector_layers`, o null si los metadatos no las dicen. */
function capasDeclaradas(metadatos: Record<string, unknown> | null | undefined): Record<string, unknown>[] | null {
  const capas = metadatos?.["vector_layers"];
  if (!Array.isArray(capas)) return null;
  return capas.filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null);
}

/**
 * Lo que se puede encender, leído de los metadatos:
 *  - el estrato y el resaltado de amenaza alta, si `bogota.pmtiles` declara `s` y `x` en `vector_layers`
 *    (sin la declaración no se puede saber sin leer todas las teselas, así que cuentan como no disponibles);
 *  - las zonas y el metro, si está `capas.pmtiles` (con `vector_layers`, solo las capas que declara).
 */
export function capasDisponibles(metadatosCiudad: Record<string, unknown> | null | undefined, metadatosCapas: Record<string, unknown> | null | undefined, hayCapas: boolean): Disponibles {
  const construcciones = capasDeclaradas(metadatosCiudad)?.find((c) => c["id"] === CAPA_CONSTRUCCIONES);
  const campos = typeof construcciones?.["fields"] === "object" && construcciones["fields"] !== null ? (construcciones["fields"] as Record<string, unknown>) : {};
  const declaradas = hayCapas ? capasDeclaradas(metadatosCapas) : null;
  const esta = (capa: string) => hayCapas && (declaradas === null || declaradas.some((c) => c["id"] === capa));
  return {
    estrato: "s" in campos,
    amenazaPorConstruccion: "x" in campos,
    zonas: Object.fromEntries(AMENAZAS.map((a) => [a, esta(CAPA_AMENAZA[a])])) as Record<IdAmenaza, boolean>,
    metro: esta(CAPA_METRO),
  };
}

/** ¿Se puede encender esta capa? A una amenaza le basta con su zona o con el resaltado por construcción. */
export function capaDisponible(id: IdCapa, d: Disponibles): boolean {
  if (id === "estrato") return d.estrato;
  if (id === "metro") return d.metro;
  return d.zonas[id] || d.amenazaPorConstruccion;
}

// ── Cómo se pintan ──

/** Los estratos de la leyenda: 0 (sin estrato asignado) y del 1 al 6. */
export const ESTRATOS = [0, 1, 2, 3, 4, 5, 6] as const;

/** La suma de bits (`BIT_AMENAZA`) de unas amenazas. */
export function bitsDeAmenazas(ids: readonly IdAmenaza[]): number {
  return [...new Set(ids)].reduce((s, a) => s + BIT_AMENAZA[a], 0);
}

/** Las amenazas altas de una construcción, leídas de su suma de bits `x`. */
export function amenazasDe(x: unknown): IdAmenaza[] {
  const n = typeof x === "number" && Number.isFinite(x) ? Math.trunc(x) : 0;
  return AMENAZAS.filter((a) => Math.floor(n / BIT_AMENAZA[a]) % 2 === 1);
}

/**
 * ¿Cae la construcción en amenaza alta de alguna de estas? Como con las categorías, el bit se lee con
 * aritmética (`floor(x / bit) % 2 == 1`); sin `x`, cuenta como 0. Null si no hay ninguna amenaza.
 */
export function enAmenazaAlta(ids: readonly IdAmenaza[]): Expresion | null {
  const lista = AMENAZAS.filter((a) => ids.includes(a));
  if (lista.length === 0) return null;
  const una = (a: IdAmenaza): Expresion => ["==", ["%", ["floor", ["/", ["coalesce", ["get", "x"], 0], BIT_AMENAZA[a]]], 2], 1];
  return lista.length === 1 ? una(lista[0]!) : ["any", ...lista.map(una)];
}

/** Los colores ya resueltos (del tema que rige) con que se pintan las construcciones. */
export interface ColoresDeConstrucciones {
  gris: string;
  seleccion: string;
  /** Las construcciones en amenaza alta de lo encendido. */
  amenaza: string;
  /** Del estrato 0 al 6, en ese orden. */
  estratos: readonly string[];
}

/**
 * El color de las construcciones según las capas encendidas. Gana, en este orden:
 *  1. la construcción elegida (su ficha está abierta);
 *  2. la amenaza alta de una amenaza encendida (si `bogota.pmtiles` trae `x`);
 *  3. el estrato, si está encendido (si trae `s`); la que no casó con la estratificación queda gris;
 *  4. si no, el gris (y encima, en su propia capa, el color de los bloques encendidos).
 */
export function colorDeConstrucciones(capas: readonly IdCapa[], d: Disponibles, colores: ColoresDeConstrucciones): Expresion {
  const casos: unknown[] = [["boolean", ["feature-state", "elegido"], false], colores.seleccion];
  const amenaza = d.amenazaPorConstruccion ? enAmenazaAlta(amenazasEncendidas(capas)) : null;
  if (amenaza) casos.push(amenaza, colores.amenaza);
  const base: unknown =
    d.estrato && capas.includes("estrato") ? ["match", ["number", ["coalesce", ["get", "s"], -1], -1], ...ESTRATOS.flatMap((s) => [s, colores.estratos[s]]), colores.gris] : colores.gris;
  return ["case", ...casos, base];
}

/**
 * ¿Pintan las capas las construcciones? Si sí, los bloques encendidos dejan de pintar sus edificios (sus lugares
 * siguen como puntos): una sola cosa pinta la ciudad a la vez, para que la leyenda se lea sin dudas.
 */
export function pintanLasCapas(capas: readonly IdCapa[], d: Disponibles): boolean {
  return (d.estrato && capas.includes("estrato")) || (d.amenazaPorConstruccion && amenazasEncendidas(capas).length > 0);
}

/** El color de una zona de amenaza por su categoría `g` (1 baja, 2 media, 3 alta). */
export function colorDeZona(colores: readonly [string, string, string]): Expresion {
  return ["match", ["number", ["coalesce", ["get", "g"], 0], 0], 1, colores[0], 2, colores[1], 3, colores[2], "rgba(0, 0, 0, 0)"];
}

// ── En la ficha ──

/** Lo que dice la ficha después de «Estrato:»; null si la construcción no lo trae. */
export function textoDeEstrato(s: unknown): string | null {
  if (typeof s !== "number" || !Number.isInteger(s) || s < 0 || s > 6) return null;
  return s === 0 ? "0 (sin estrato asignado)" : String(s);
}

/** Cómo se dice una amenaza en una frase: «inundación por desbordamiento», «movimiento en masa»… */
export function fraseDeAmenaza(id: IdAmenaza): string {
  return NOMBRES_DE_AMENAZA[id].frase;
}

/** «inundación por desbordamiento y movimiento en masa»: las amenazas altas de `x`, en una frase; null si ninguna. */
export function textoDeAmenazas(x: unknown): string | null {
  const frases = amenazasDe(x).map((a) => NOMBRES_DE_AMENAZA[a].frase);
  if (frases.length === 0) return null;
  return frases.length === 1 ? frases[0]! : `${frases.slice(0, -1).join(", ")} y ${frases.at(-1)}`;
}

/** ¿Declara el archivo esta capa en `vector_layers`? Null si los metadatos no lo dicen. */
export function declaraCapa(metadatos: Record<string, unknown> | null | undefined, capa: string): boolean | null {
  const capas = capasDeclaradas(metadatos);
  return capas === null ? null : capas.some((c) => c["id"] === capa);
}

// ───────────────────────────── El celular (v1.2): dónde estás, cerca de ti y la hoja ─────────────────────────────

export interface Punto {
  lon: number;
  lat: number;
}

/** [oeste, sur, este, norte]. */
export type Caja = readonly [number, number, number, number];

/**
 * ¿Sirve esta coordenada para medir distancias? Unos pocos lugares del archivo vienen en (0, 0), que no es un
 * lugar de Bogotá sino un dato vacío de la fuente: esos no entran en «Cerca de ti» ni en el buscador.
 */
export function coordenadaValida(p: Punto): boolean {
  return Number.isFinite(p.lon) && Number.isFinite(p.lat) && !(p.lon === 0 && p.lat === 0) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
}

export function dentroDeLaCaja(p: Punto, caja: Caja): boolean {
  return coordenadaValida(p) && p.lon >= caja[0] && p.lon <= caja[2] && p.lat >= caja[1] && p.lat <= caja[3];
}

/** La caja que encierra los lugares con coordenada válida, o null si no hay ninguno. */
export function cajaDeLosLugares(todos: readonly Punto[]): Caja | null {
  let caja: [number, number, number, number] | null = null;
  for (const x of todos) {
    if (!coordenadaValida(x)) continue;
    if (!caja) caja = [x.lon, x.lat, x.lon, x.lat];
    else caja = [Math.min(caja[0], x.lon), Math.min(caja[1], x.lat), Math.max(caja[2], x.lon), Math.max(caja[3], x.lat)];
  }
  return caja;
}

/**
 * Qué pasó al pedir la ubicación en el celular:
 *  - `pidiendo`: el navegador está preguntando o buscando la señal.
 *  - `aqui`: dio permiso y está dentro de Bogotá (de lo que cubre el mapa).
 *  - `fuera`: dio permiso pero está fuera.
 *  - `negada`: dijo que no.
 *  - `sin-senal`: dijo que sí, pero el teléfono no pudo saber dónde está (o tardó demasiado).
 *  - `no-se-puede`: el navegador no da la ubicación (por ejemplo, una página sin https).
 *  - `sin-pedir`: todavía no se ha pedido (en el computador no se pide al abrir).
 */
export type EstadoDeUbicacion = "sin-pedir" | "pidiendo" | "aqui" | "fuera" | "negada" | "sin-senal" | "no-se-puede";

/** El estado al recibir una posición: `aqui` si cae dentro de la caja de la ciudad, `fuera` si no. */
export function estadoConPosicion(p: Punto, caja: Caja | null): "aqui" | "fuera" {
  return caja !== null && dentroDeLaCaja(p, caja) ? "aqui" : "fuera";
}

/** El título de la sección de cercanía: «Cerca de ti» con la ubicación; si no, «Cerca del centro del mapa». */
export function tituloDeCerca(estado: EstadoDeUbicacion): string {
  return estado === "aqui" ? "Cerca de ti" : "Cerca del centro del mapa";
}

/**
 * La línea que explica por qué el mapa no abrió donde estás, o null si no hace falta. `corta`: sin la ayuda para
 * dar el permiso, para el aviso breve de arriba del mapa.
 */
export function fraseDeUbicacion(estado: EstadoDeUbicacion, corta = false): string | null {
  switch (estado) {
    case "pidiendo":
      return "Buscando dónde estás…";
    case "fuera":
      return "Estás fuera de Bogotá: el mapa abre en el Centro.";
    case "negada":
      return `Sin permiso para ver tu ubicación: el mapa abre en el Centro.${corta ? "" : " Si cambias de idea, dale permiso a esta página en tu navegador."}`;
    case "sin-senal":
      return "No pudimos saber dónde estás: el mapa abre en el Centro.";
    case "no-se-puede":
      return "Este navegador no da la ubicación: el mapa abre en el Centro.";
    default:
      return null;
  }
}

/** La distancia como se dice: «350 m» (de 10 en 10), «1,2 km» o, desde 10 km, «12 km». */
export function textoDeDistancia(metros: number): string {
  const m = Math.max(0, metros);
  const redondo = Math.round(m / 10) * 10;
  if (redondo < 1000) return `${cifra(redondo)} m`;
  if (m < 9950) return `${(Math.round(m / 100) / 10).toFixed(1).replace(".", ",")} km`;
  return `${cifra(m / 1000)} km`;
}

/** Un grupo de «Cerca de ti»: uno por tipo, salvo TransMilenio y el metro, que van juntos. */
export interface GrupoDeCerca {
  id: string;
  nombre: string;
  categoria: IdCategoriaLiviana;
  tipos: readonly Subtipo[];
}

/** Los grupos de «Cerca de ti», en su orden. */
export const GRUPOS_DE_CERCA: readonly GrupoDeCerca[] = [
  { id: "colegio", nombre: "Colegio", categoria: "educacion", tipos: ["colegio"] },
  { id: "urgencias", nombre: "Urgencias", categoria: "salud", tipos: ["urgencias"] },
  { id: "ips", nombre: "Salud (IPS)", categoria: "salud", tipos: ["ips"] },
  { id: "vacunacion", nombre: "Vacunación", categoria: "salud", tipos: ["vacunacion"] },
  { id: "cai", nombre: "CAI", categoria: "seguridad", tipos: ["cai"] },
  { id: "policia", nombre: "Estación de policía", categoria: "seguridad", tipos: ["policia"] },
  { id: "bomberos", nombre: "Bomberos", categoria: "seguridad", tipos: ["bomberos"] },
  { id: "transporte", nombre: "TransMilenio o metro", categoria: "movilidad", tipos: ["transmilenio", "metro"] },
  { id: "cultural", nombre: "Cultura", categoria: "cultura", tipos: ["cultural"] },
  { id: "wifi", nombre: "Wifi gratis", categoria: "servicios", tipos: ["wifi"] },
];

export interface CercaDelGrupo {
  grupo: GrupoDeCerca;
  /** Del más cercano al más lejano; el primero es «el más cercano», los demás salen con «Ver más». */
  lugares: LugarCercano[];
}

/**
 * Lo más cercano a un punto, grupo por grupo, solo de los tipos encendidos: hasta `cuantos` lugares por grupo,
 * del más cercano al más lejano (y por nombre si empatan). Un grupo sin nada encendido, o sin lugares, no sale.
 */
export function cercaDeTi(punto: Punto, todos: readonly Equipamiento[], encendidos: readonly Subtipo[], cuantos = 6): CercaDelGrupo[] {
  if (!coordenadaValida(punto) || cuantos < 1) return [];
  const porDistancia = (a: LugarCercano, b: LugarCercano) => a.distancia - b.distancia || a.lugar.nombre.localeCompare(b.lugar.nombre, "es");
  return GRUPOS_DE_CERCA.flatMap((grupo) => {
    const tipos = grupo.tipos.filter((t) => encendidos.includes(t));
    if (tipos.length === 0) return [];
    const mejores: LugarCercano[] = [];
    for (const lugar of todos) {
      if (!tipos.includes(lugar.subtipo) || !coordenadaValida(lugar)) continue;
      const c = { lugar, distancia: distanciaMetros(punto, lugar) };
      if (mejores.length < cuantos) {
        mejores.push(c);
        mejores.sort(porDistancia);
      } else if (porDistancia(c, mejores[mejores.length - 1]!) < 0) {
        mejores[mejores.length - 1] = c;
        mejores.sort(porDistancia);
      }
    }
    return mejores.length > 0 ? [{ grupo, lugares: mejores }] : [];
  });
}

/** Un texto sin tildes, en minúsculas y con un solo espacio, para buscar sin que importe cómo se escribió. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();
}

/**
 * Busca lugares por su nombre, sin que importen las tildes ni las mayúsculas: entran los que tienen todas las
 * palabras buscadas. Primero los que empiezan por lo buscado, luego los que tienen una palabra que empieza así y
 * al final los demás; dentro de cada grupo, por nombre. Con menos de dos letras no busca.
 */
export function buscarLugares(texto: string, todos: readonly Equipamiento[], tope = 8): Equipamiento[] {
  const buscado = normalizar(texto);
  if (buscado.replace(/ /g, "").length < 2) return [];
  const palabras = buscado.split(" ");
  const halla: { lugar: Equipamiento; rango: number }[] = [];
  for (const lugar of todos) {
    if (!coordenadaValida(lugar)) continue;
    const nombre = normalizar(lugar.nombre);
    if (!palabras.every((p) => nombre.includes(p))) continue;
    const rango = nombre.startsWith(buscado) ? 0 : nombre.split(" ").some((w) => w.startsWith(palabras[0]!)) ? 1 : 2;
    halla.push({ lugar, rango });
  }
  return halla
    .sort((a, b) => a.rango - b.rango || a.lugar.nombre.localeCompare(b.lugar.nombre, "es") || a.lugar.id - b.lugar.id)
    .slice(0, Math.max(0, tope))
    .map((h) => h.lugar);
}

// ── La hoja de abajo ──

/** Las tres alturas de la hoja de abajo en el celular, de la más baja a la más alta. */
export const ALTURAS_DE_LA_HOJA = ["asomada", "media", "completa"] as const;
export type AlturaDeLaHoja = (typeof ALTURAS_DE_LA_HOJA)[number];

/** Lo que se ve de la hoja asomada: el asa, el buscador y el título de «Cerca de ti». */
export const HOJA_ASOMADA_PX = 156;
/** Lo que queda libre arriba con la hoja completa, para la barra del título. */
export const HOJA_LIBRE_ARRIBA_PX = 64;

/**
 * Cuántos píxeles mide la hoja en cada altura, para una pantalla de `alto` píxeles y sus zonas seguras (la
 * muesca del iPhone arriba y la barra de inicio abajo). Siempre crecen: asomada < media < completa.
 */
export function alturasDeLaHoja(alto: number, seguraArriba = 0, seguraAbajo = 0): Record<AlturaDeLaHoja, number> {
  const h = Math.max(240, Math.round(alto));
  const asomada = Math.min(Math.round(HOJA_ASOMADA_PX + seguraAbajo), Math.round(h * 0.4));
  const completa = Math.max(asomada + 2, Math.round(h - seguraArriba - HOJA_LIBRE_ARRIBA_PX));
  const media = Math.min(Math.max(Math.round(h * 0.5), asomada + 1), completa - 1);
  return { asomada, media, completa };
}

/**
 * A qué altura queda la hoja al soltarla: con un movimiento rápido (más de 0,4 px por ms; positivo hacia arriba),
 * a la siguiente en esa dirección; si no, a la más cercana.
 */
export function alturaAlSoltar(px: number, velocidad: number, alturas: Record<AlturaDeLaHoja, number>): AlturaDeLaHoja {
  if (velocidad > 0.4) return ALTURAS_DE_LA_HOJA.find((a) => alturas[a] > px + 4) ?? "completa";
  if (velocidad < -0.4) return [...ALTURAS_DE_LA_HOJA].reverse().find((a) => alturas[a] < px - 4) ?? "asomada";
  let mejor: AlturaDeLaHoja = "asomada";
  for (const a of ALTURAS_DE_LA_HOJA) if (Math.abs(alturas[a] - px) < Math.abs(alturas[mejor] - px)) mejor = a;
  return mejor;
}

/** La altura de al lado: `paso` 1 sube, -1 baja; en los extremos se queda. */
export function otraAltura(actual: AlturaDeLaHoja, paso: 1 | -1): AlturaDeLaHoja {
  const i = ALTURAS_DE_LA_HOJA.indexOf(actual) + paso;
  return ALTURAS_DE_LA_HOJA[Math.min(ALTURAS_DE_LA_HOJA.length - 1, Math.max(0, i))]!;
}

/** Al tocar el asa: sube una altura; desde la completa, vuelve a la asomada. */
export function alturaAlTocarElAsa(actual: AlturaDeLaHoja): AlturaDeLaHoja {
  return actual === "completa" ? "asomada" : otraAltura(actual, 1);
}

/** El nombre de cada altura, para el asa y el lector de pantalla. */
export const NOMBRE_DE_ALTURA: Record<AlturaDeLaHoja, string> = { asomada: "abajo", media: "a media altura", completa: "completa" };

// ── Lo en vivo (lo llena otra parte del visor; ver en-vivo.ts) ──

/** «hace un momento», «hace 1 min», «hace 25 min», «hace 2 h»: cuánto hace que se actualizó un dato en vivo. */
export function textoDeHace(desde: number, ahora: number): string {
  const min = Math.floor(Math.max(0, ahora - desde) / 60_000);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.floor(min / 60)} h`;
}
