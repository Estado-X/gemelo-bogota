import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MapaGL, Marker, addProtocol, setWorkerUrl, type ExpressionSpecification, type FilterSpecification, type GeoJSONSource, type MapGeoJSONFeature, type StyleSpecification } from "maplibre-gl";
import urlDelTrabajador from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { PMTiles, Protocol } from "pmtiles";
import type { Feature as FeatureGeo, GeoJSON as GeoJsonDatos, Geometry, Position } from "geojson";

import { CAPA_AGUA, CAPA_AMENAZA, CAPA_ARBOLES, CAPA_CONSTRUCCIONES, CAPA_ESTRUCTURA, CAPA_METRO, CAPA_PARQUES, type Equipamiento, type IdAmenaza, type IdCategoriaLiviana, type Subtipo } from "../../src/ciudad-liviana";
import { AMENAZAS, CATEGORIAS, ESTRATOS, NADA_DISPONIBLE, TIPOS, capasDisponibles, categoria, colorDeConstrucciones, colorDeZona, filtroDePuntos, filtroDelBloque, pintanLasCapas, type Disponibles, type IdCapa } from "./logica";
import { conMovimiento, variable } from "./dom";
import { imagenDelSigno, marcaPara } from "./signos";

/**
 * El mapa liviano: sin mapa base de terceros, sin `glyphs` ni `sprite`. El estilo empieza con el papel,
 * el relieve de los cerros en gris, lo verde (estructura ecológica, parques y árboles, siempre a la vista) y
 * las construcciones de toda la ciudad en un solo gris. Encima van los lugares como puntos de color, con el
 * signo de su tipo, y las construcciones de los bloques encendidos en su color.
 *
 * Las capas de la ciudad (v1.1) arrancan apagadas: las zonas de amenaza y el metro van en el suelo, debajo de las
 * construcciones; el estrato y la amenaza alta cambian el color de las construcciones (ver `colorDeConstrucciones`
 * en logica.ts) y, mientras lo hacen, los bloques dejan de pintar sus edificios y quedan como puntos.
 */

setWorkerUrl(urlDelTrabajador);

const protocolo = new Protocol();
addProtocol("pmtiles", protocolo.tile);

/** La vista con que abre: La Candelaria y Santa Fe, inclinada, mirando al oriente, hacia Monserrate. */
export const VISTA_DEL_CENTRO = { center: [-74.0762, 4.5975] as [number, number], zoom: 15, bearing: 70, pitch: 70 };

/**
 * En el celular (v1.2) el 3D va moderado para que no se trabe: menos inclinación, sin suavizado de bordes, a lo
 * sumo dos píxeles por punto de pantalla y menos columnas de árboles a la vez.
 */
const INCLINACION_CELULAR = 50;
const INCLINACION_MAXIMA_CELULAR = 60;
const TOPE_DE_COLUMNAS_CELULAR = 8_000;
/** El zoom al ir a donde estás: se alcanzan a ver las construcciones de la cuadra y las de alrededor. */
const ZOOM_DONDE_ESTAS = 16.2;

/** El ritmo de Paradero (src/theme/motion.ts, MIT; ver CREDITOS.md): 500 ms al aparecer, 200 ms al salir. */
const APARECE_MS = 500;
const SALE_MS = 200;

/** La curva `bezier(0.22, 1, 0.36, 1)` de Paradero: llega rápido y se asienta, sin rebotar. */
export function asienta(t: number): number {
  // Se resuelve x(s) = t por Newton y se devuelve y(s).
  const [x1, y1, x2, y2] = [0.22, 1, 0.36, 1];
  const bx = (s: number) => 3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s ** 2 * x2 + s ** 3;
  const by = (s: number) => 3 * (1 - s) ** 2 * s * y1 + 3 * (1 - s) * s ** 2 * y2 + s ** 3;
  const dx = (s: number) => 3 * (1 - s) ** 2 * x1 + 6 * (1 - s) * s * (x2 - x1) + 3 * s ** 2 * (1 - x2);
  let s = t;
  for (let i = 0; i < 6; i++) {
    const d = dx(s);
    if (Math.abs(d) < 1e-6) break;
    s = Math.min(1, Math.max(0, s - (bx(s) - t) / d));
  }
  return by(s);
}

const GRIS = "edificios";
const ELEGIDO_FORMA = "elegido-forma";
const PUNTOS = "puntos";
const PUNTO_ELEGIDO = "punto-elegido";
const ESTRUCTURA = "verde-estructura";
const ESTRUCTURA_BORDE = "verde-estructura-borde";
const PARQUES = "verde-parques";
const PARQUES_BORDE = "verde-parques-borde";
const ARBOLES = "arboles";
const COLUMNAS = "arboles-columnas";
const AGUA = "agua";
const AGUA_BORDE = "agua-borde";
const AGUA_LINEA = "agua-linea";
const METRO = "metro";
const METRO_BORDE = "metro-borde";
/** v1.3: lo en vivo, en GeoJSON que arma principal.ts con lo que se pidió al momento (nada se guarda). */
const VIVO_LINEAS = "vivo-lineas";
const VIVO_PUNTOS = "vivo-puntos";
const VIVO_OBRAS = "vivo-obras";
const VIVO_SENSORES = "vivo-sensores";
const zonaDe = (id: IdAmenaza) => `zona-${id}`;
const bordeDeZona = (id: IdAmenaza) => `zona-${id}-borde`;
const POLIGONOS: ExpressionSpecification = ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false];
const LINEAS: ExpressionSpecification = ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false];
const capaDe = (id: IdCategoriaLiviana) => `encendido-${id}`;
const imagenDe = (s: Subtipo) => `signo-${s}`;

/** Desde este zoom los árboles se levantan como columnas finas; más lejos son puntos. */
export /** Un texto de la tesela, o undefined si no viene o está vacío. */
function texto(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

/** Inclinación del mapa cuando la ficha sube desde abajo en pantalla angosta. */
const INCLINACION_CON_HOJA = 45;
const COLUMNAS_DESDE_ZOOM = 16;
/** La altura de un árbol sin dato en la fuente, en metros. El panel lo dice. */
export const ALTURA_ARBOL_SIN_DATO = 4;
/** Más columnas que estas a la vez no se arman: con tantas, los puntos ya dicen lo mismo. */
const TOPE_DE_COLUMNAS = 40_000;
/** El lado del signo en el mapa, en píxeles de pantalla, al zoom más cercano. */
const LADO_DEL_SIGNO = 26;
/** El tamaño del signo según el zoom: pequeño de lejos para no tapar la ciudad, claro de cerca. */
const TAMANO_DEL_SIGNO: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 10, 0.3, 12, 0.4, 14, 0.58, 16, 0.8, 18, 1];

export interface Relieve {
  ruta: string;
  minzoom: number;
  maxzoom: number;
  caja: [number, number, number, number];
  codificacion: "mapbox" | "terrarium";
}

export interface EdificioTocado {
  a: number;
  c: number;
  u: number | undefined;
  /** El estrato de su manzana (`s`, v1.1), si la tesela lo trae. */
  s: number | undefined;
  /** Las amenazas altas en que cae (`x`, v1.1), como suma de bits. */
  x: number | undefined;
  e: number | null;
  /** El código de su manzana catastral (`m` en la tesela), si cae en una. */
  m: string | undefined;
  /** La huella, tal como llegó en la tesela, para resaltarla aunque no tenga `e`. */
  forma: Geometry;
  /** Dónde se tocó, en el suelo. */
  donde: [number, number];
}

export interface CabeceraDeTeselas {
  minzoom: number;
  maxzoom: number;
  metadatos: Record<string, unknown>;
  /** [oeste, sur, este, norte] de lo que cubre el archivo, según su cabecera. */
  caja: [number, number, number, number] | null;
}

async function leerCabecera(url: string): Promise<{ cabecera: CabeceraDeTeselas | null; problema: string | null }> {
  const archivo = new PMTiles(url);
  try {
    const h = await archivo.getHeader();
    const metadatos = ((await archivo.getMetadata()) ?? {}) as Record<string, unknown>;
    protocolo.add(archivo);
    const caja: [number, number, number, number] | null = [h.minLon, h.minLat, h.maxLon, h.maxLat].every(Number.isFinite) && h.minLon < h.maxLon && h.minLat < h.maxLat ? [h.minLon, h.minLat, h.maxLon, h.maxLat] : null;
    return { cabecera: { minzoom: h.minZoom, maxzoom: h.maxZoom, metadatos, caja }, problema: null };
  } catch (error) {
    return { cabecera: null, problema: error instanceof Error ? error.message : String(error) };
  }
}

/** El punto de un árbol: el suyo, o el centro de su cuadrito si viene como polígono. */
function centroDe(g: Geometry): [number, number] | null {
  if (g.type === "Point") return g.coordinates as [number, number];
  if (g.type === "MultiPoint") return (g.coordinates[0] as [number, number]) ?? null;
  const anillo: Position[] | undefined = g.type === "Polygon" ? g.coordinates[0] : g.type === "MultiPolygon" ? g.coordinates[0]?.[0] : undefined;
  if (!anillo || anillo.length === 0) return null;
  let x = 0;
  let y = 0;
  const n = anillo.length > 1 ? anillo.length - 1 : 1;
  for (let i = 0; i < n; i++) {
    x += anillo[i]![0]!;
    y += anillo[i]![1]!;
  }
  return [x / n, y / n];
}

export class Mapa {
  readonly gl: MapaGL;
  private visibles = new Set<IdCategoriaLiviana>();
  private opacidad = new Map<IdCategoriaLiviana, number>();
  private animaciones = new Map<IdCategoriaLiviana, number>();
  private conRelieve = false;
  private conVerde = false;
  private conAgua = false;
  private conCapas = false;
  /** Qué capas de la ciudad se pueden encender con los archivos que hay. */
  disponibles: Disponibles = NADA_DISPONIBLE;
  /** Las capas de la ciudad encendidas. */
  private capas: IdCapa[] = [];
  /** Lo último que se encendió en el panel de lugares, para volver a pintar los bloques si cambian las capas. */
  private ultimo: { encendidos: readonly Subtipo[]; todos: readonly Equipamiento[] } = { encendidos: [], todos: [] };
  /** El id `e` de la construcción elegida, o null. */
  private elegida: number | null = null;
  /** La vista con que se armaron las columnas de los árboles, para no rehacerlas si no cambió. */
  private vistaDeColumnas = "";
  /** Cuántas teselas de lo verde han llegado: si llegan más, las columnas se rearman aunque la vista no cambie. */
  private teselasVerdes = 0;
  private esperaDeColumnas: ReturnType<typeof setTimeout> | undefined;
  /** En el celular el 3D va moderado (ver `INCLINACION_CELULAR`). */
  private readonly celular: boolean;
  /** El punto «Tú estás aquí», si hay ubicación. Solo vive en la página: no se guarda ni se manda. */
  private tuUbicacion: Marker | null = null;

  private constructor(gl: MapaGL, celular: boolean) {
    this.gl = gl;
    this.celular = celular;
  }

  /** La vista del Centro: en el celular, con la inclinación moderada. */
  private vistaDelCentro() {
    return this.celular ? { ...VISTA_DEL_CENTRO, pitch: INCLINACION_CELULAR } : VISTA_DEL_CENTRO;
  }

  /**
   * Abre el mapa sobre el contenedor. Si falta un archivo de teselas, el mapa abre igual sin esa parte y lo
   * cuenta en `problema` o `problemaVerde`.
   */
  static async abrir(
    contenedor: HTMLElement,
    urls: { teselas: string; verde: string; capas: string },
    relieve: Relieve | null,
    margenIzquierdo: number,
    celular = false,
  ): Promise<{ mapa: Mapa; cabecera: CabeceraDeTeselas | null; problema: string | null; cabeceraVerde: CabeceraDeTeselas | null; problemaVerde: string | null; cabeceraCapas: CabeceraDeTeselas | null }> {
    const [ciudad, verde, capas] = await Promise.all([leerCabecera(urls.teselas), leerCabecera(urls.verde), leerCabecera(urls.capas)]);

    const estilo: StyleSpecification = {
      version: 8,
      sources: {},
      layers: [{ id: "papel", type: "background", paint: { "background-color": variable("--mapa-suelo") } }],
      transition: { duration: 0, delay: 0 },
    };
    const gl = new MapaGL({
      container: contenedor,
      style: estilo,
      ...(celular ? { ...VISTA_DEL_CENTRO, pitch: INCLINACION_CELULAR } : VISTA_DEL_CENTRO),
      maxPitch: celular ? INCLINACION_MAXIMA_CELULAR : 80,
      ...(celular ? { pixelRatio: Math.min(globalThis.devicePixelRatio || 1, 2) } : {}),
      minZoom: 10,
      maxZoom: 19,
      attributionControl: false,
      // Sin pedir nada afuera: ni fuentes de letras ni íconos.
      localIdeographFontFamily: false,
      canvasContextAttributes: { antialias: !celular },
    } as ConstructorParameters<typeof MapaGL>[0]);
    const mapa = new Mapa(gl, celular);
    mapa.margen(margenIzquierdo, false);
    // Sin el archivo de las construcciones no hay estrato ni amenaza por construcción, aunque los metadatos lo digan.
    mapa.disponibles = capasDisponibles(ciudad.cabecera?.metadatos, capas.cabecera?.metadatos, capas.cabecera !== null);
    await new Promise<void>((listo) => gl.once("load", () => listo()));
    if (relieve) mapa.ponerRelieve(relieve);
    if (verde.cabecera) mapa.ponerVerde(urls.verde, verde.cabecera);
    if (capas.cabecera) mapa.ponerCapas(urls.capas, capas.cabecera);
    if (ciudad.cabecera) mapa.ponerConstrucciones(urls.teselas, ciudad.cabecera);
    if (verde.cabecera) mapa.ponerArboles();
    mapa.ponerPuntos();
    mapa.ponerElegido();
    return { mapa, cabecera: ciudad.cabecera, problema: ciudad.problema, cabeceraVerde: verde.cabecera, problemaVerde: verde.problema, cabeceraCapas: capas.cabecera };
  }

  /** Deja libre a la izquierda el ancho del panel: el centro del mapa queda en el espacio que se ve. */
  margen(izquierda: number, animar = true): void {
    const actual = this.gl.getPadding();
    if (actual.left === izquierda) return;
    this.gl.easeTo({ padding: { left: izquierda, top: 0, right: 0, bottom: 0 }, duration: animar && conMovimiento() ? 300 : 0 });
  }

  private ponerRelieve(r: Relieve): void {
    const fuente = { type: "raster-dem" as const, tiles: [r.ruta], tileSize: 256, minzoom: r.minzoom, maxzoom: r.maxzoom, bounds: r.caja, encoding: r.codificacion };
    try {
      this.gl.addSource("relieve", fuente);
      this.gl.setTerrain({ source: "relieve", exaggeration: 1 });
      // El sombreado lleva su propia fuente de las mismas teselas: la del terreno no se comparte.
      this.gl.addSource("relieve-sombra", fuente);
      this.gl.addLayer({ id: "sombra", type: "hillshade", source: "relieve-sombra", paint: this.pinturaDeSombra() });
      this.conRelieve = true;
    } catch (error) {
      console.error("No se pudo poner el relieve", error);
    }
    this.ponerCielo();
  }

  private pinturaDeSombra() {
    return {
      "hillshade-shadow-color": variable("--relieve-sombra"),
      "hillshade-highlight-color": variable("--relieve-luz"),
      "hillshade-accent-color": variable("--relieve-acento"),
      "hillshade-exaggeration": 0.7,
      "hillshade-illumination-direction": 315,
      "hillshade-illumination-anchor": "map" as const,
    };
  }

  private ponerCielo(): void {
    try {
      this.gl.setSky({ "sky-color": variable("--cielo"), "horizon-color": variable("--horizonte"), "fog-color": variable("--bruma"), "sky-horizon-blend": 0.7, "horizon-fog-blend": 0.5, "fog-ground-blend": 0.6, "atmosphere-blend": 0 });
    } catch (error) {
      console.error("No se pudo poner el cielo", error);
    }
  }

  /** La estructura ecológica y los parques, en el suelo y debajo de las construcciones. */
  private ponerVerde(url: string, cabecera: CabeceraDeTeselas): void {
    this.gl.addSource("verde", { type: "vector", url: `pmtiles://${url}`, minzoom: cabecera.minzoom, maxzoom: cabecera.maxzoom });
    const ancho = (fino: number, grueso: number): ExpressionSpecification => ["interpolate", ["linear"], ["zoom"], 11, fino, 17, grueso];
    this.gl.addLayer({ id: ESTRUCTURA, type: "fill", source: "verde", "source-layer": CAPA_ESTRUCTURA, paint: { "fill-color": variable("--verde-eco") } });
    this.gl.addLayer({ id: ESTRUCTURA_BORDE, type: "line", source: "verde", "source-layer": CAPA_ESTRUCTURA, layout: { "line-join": "round" }, paint: { "line-color": variable("--verde-borde"), "line-width": ancho(0.5, 1.2), "line-dasharray": [3, 2], "line-opacity": 0.7 } });
    this.gl.addLayer({ id: PARQUES, type: "fill", source: "verde", "source-layer": CAPA_PARQUES, paint: { "fill-color": variable("--verde-parque") } });
    // El agua va encima de los parques (un lago dentro de un parque se ve como lago), pero solo en su forma: el resto
    // del parque sigue a la vista. Los cuerpos de agua pueden venir como polígonos o, los canales, como líneas.
    this.gl.addLayer({ id: AGUA, type: "fill", source: "verde", "source-layer": CAPA_AGUA, filter: POLIGONOS, paint: { "fill-color": variable("--agua") } });
    this.gl.addLayer({ id: AGUA_BORDE, type: "line", source: "verde", "source-layer": CAPA_AGUA, filter: POLIGONOS, layout: { "line-join": "round" }, paint: { "line-color": variable("--agua-borde"), "line-width": ancho(0.4, 1.2), "line-opacity": 0.8 } });
    this.gl.addLayer({ id: AGUA_LINEA, type: "line", source: "verde", "source-layer": CAPA_AGUA, filter: LINEAS, layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": variable("--agua-borde"), "line-width": ancho(0.8, 3) } });
    this.gl.addLayer({ id: PARQUES_BORDE, type: "line", source: "verde", "source-layer": CAPA_PARQUES, layout: { "line-join": "round" }, paint: { "line-color": variable("--verde-borde"), "line-width": ancho(0.4, 1.4), "line-opacity": 0.8 } });
    this.conVerde = true;
    this.conAgua = true;
  }

  /**
   * Las capas de la ciudad que van en el suelo, apagadas al abrir: las zonas de cada amenaza del POT, pintadas por
   * su categoría, y el trazado de la Línea 1 del Metro. Quedan debajo de las construcciones.
   */
  private ponerCapas(url: string, cabecera: CabeceraDeTeselas): void {
    this.gl.addSource("capas", { type: "vector", url: `pmtiles://${url}`, minzoom: cabecera.minzoom, maxzoom: cabecera.maxzoom });
    const ancho = (fino: number, grueso: number): ExpressionSpecification => ["interpolate", ["linear"], ["zoom"], 11, fino, 17, grueso];
    for (const a of AMENAZAS) {
      if (!this.disponibles.zonas[a]) continue;
      this.gl.addLayer({ id: zonaDe(a), type: "fill", source: "capas", "source-layer": CAPA_AMENAZA[a], layout: { visibility: "none" }, paint: { "fill-color": this.colorDeZonas(), "fill-opacity": 0.5 } });
      this.gl.addLayer({ id: bordeDeZona(a), type: "line", source: "capas", "source-layer": CAPA_AMENAZA[a], layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": this.colorDeZonas(), "line-width": ancho(0.4, 1.2) } });
    }
    if (this.disponibles.metro) {
      this.gl.addLayer({ id: METRO_BORDE, type: "line", source: "capas", "source-layer": CAPA_METRO, layout: { visibility: "none", "line-join": "round", "line-cap": "round" }, paint: { "line-color": variable("--metro-borde"), "line-width": ancho(4, 10) } });
      this.gl.addLayer({ id: METRO, type: "line", source: "capas", "source-layer": CAPA_METRO, layout: { visibility: "none", "line-join": "round", "line-cap": "round" }, paint: { "line-color": variable("--metro"), "line-width": ancho(2, 5) } });
    }
    this.conCapas = true;
  }

  private colorDeZonas(): ExpressionSpecification {
    return colorDeZona([variable("--amenaza-baja"), variable("--amenaza-media"), variable("--amenaza-alta")]) as ExpressionSpecification;
  }

  /** El color de las construcciones grises según las capas encendidas (logica.ts, `colorDeConstrucciones`). */
  private colorDeLaCiudad(): ExpressionSpecification {
    return colorDeConstrucciones(this.capas, this.disponibles, {
      gris: variable("--edif-gris"),
      seleccion: variable("--seleccion"),
      amenaza: variable("--amenaza-edif"),
      estratos: ESTRATOS.map((s) => variable(`--estrato-${s}`)),
    }) as ExpressionSpecification;
  }

  /**
   * Enciende y apaga las capas de la ciudad. Las que no están disponibles se ignoran. Si el estrato o una amenaza
   * pintan las construcciones, los bloques dejan de pintar las suyas (sus puntos siguen).
   */
  ponerCapasEncendidas(capas: readonly IdCapa[]): void {
    this.capas = [...capas];
    const ver = (id: string, si: boolean) => {
      if (this.gl.getLayer(id)) this.gl.setLayoutProperty(id, "visibility", si ? "visible" : "none");
    };
    for (const a of AMENAZAS) {
      ver(zonaDe(a), capas.includes(a));
      ver(bordeDeZona(a), capas.includes(a));
    }
    ver(METRO, capas.includes("metro"));
    ver(METRO_BORDE, capas.includes("metro"));
    if (this.gl.getLayer(GRIS)) this.gl.setPaintProperty(GRIS, "fill-extrusion-color", this.colorDeLaCiudad());
    this.encender(this.ultimo.encendidos, this.ultimo.todos);
  }

  /**
   * Los árboles, como en la v0.1: de lejos, puntos; de cerca, columnas finas de 2 m con su altura `a`.
   * Las columnas se arman aquí con los árboles de las teselas cargadas, así que el archivo puede traerlos
   * como puntos o como cuadritos.
   */
  private ponerArboles(): void {
    // Los puntos van debajo de las construcciones: de lejos, un árbol detrás de un edificio no se ve.
    const debajo = this.gl.getLayer(GRIS) ? GRIS : undefined;
    this.gl.addLayer({
      id: ARBOLES,
      type: "circle",
      source: "verde",
      "source-layer": CAPA_ARBOLES,
      maxzoom: COLUMNAS_DESDE_ZOOM,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 0.6, 13, 1.2, 15, 2.2, 16, 2.8],
        "circle-color": variable("--arbol"),
        "circle-opacity": 0.85,
        "circle-pitch-alignment": "map",
      },
    }, debajo);
    this.gl.addSource(COLUMNAS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    this.gl.addLayer({
      id: COLUMNAS,
      type: "fill-extrusion",
      source: COLUMNAS,
      minzoom: COLUMNAS_DESDE_ZOOM,
      paint: { "fill-extrusion-color": variable("--arbol"), "fill-extrusion-height": ["coalesce", ["get", "a"], ALTURA_ARBOL_SIN_DATO], "fill-extrusion-base": 0, "fill-extrusion-vertical-gradient": true },
    });
    // Se rearman al terminar de mover el mapa y cuando llegan teselas nuevas de lo verde, con una pausa corta
    // para no rearmarlas por cada tesela.
    const pedir = () => {
      clearTimeout(this.esperaDeColumnas);
      this.esperaDeColumnas = setTimeout(() => this.armarColumnas(), 150);
    };
    this.gl.on("moveend", pedir);
    this.gl.on("sourcedata", (ev) => {
      if (ev.sourceId !== "verde" || !ev.tile) return;
      this.teselasVerdes += 1;
      pedir();
    });
  }

  /** Arma las columnas de los árboles de lo que se ve, si la vista cambió y está cerca. */
  private armarColumnas(): void {
    if (this.gl.getZoom() < COLUMNAS_DESDE_ZOOM - 0.25) return;
    const b = this.gl.getBounds();
    const vista = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((v) => v.toFixed(4)).join(",") + `:${this.teselasVerdes}`;
    if (vista === this.vistaDeColumnas) return;
    this.vistaDeColumnas = vista;
    const vistos = new Set<string>();
    const columnas: FeatureGeo[] = [];
    const [o, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    const mx = (e - o) * 0.15;
    const my = (n - s) * 0.15;
    for (const f of this.gl.querySourceFeatures("verde", { sourceLayer: CAPA_ARBOLES })) {
      const c = centroDe(f.geometry);
      if (!c || c[0] < o - mx || c[0] > e + mx || c[1] < s - my || c[1] > n + my) continue;
      // Un árbol que cae en el borde viene en dos teselas: se cuenta una vez.
      const clave = `${c[0].toFixed(6)},${c[1].toFixed(6)}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      const dy = 1 / 110_574;
      const dx = 1 / (111_320 * Math.cos((c[1] * Math.PI) / 180));
      const a = Number((f.properties as Record<string, unknown>)["a"]);
      columnas.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[[c[0] - dx, c[1] - dy], [c[0] + dx, c[1] - dy], [c[0] + dx, c[1] + dy], [c[0] - dx, c[1] + dy], [c[0] - dx, c[1] - dy]]] },
        properties: Number.isFinite(a) && a > 0 ? { a } : {},
      });
      if (columnas.length >= (this.celular ? TOPE_DE_COLUMNAS_CELULAR : TOPE_DE_COLUMNAS)) break;
    }
    (this.gl.getSource(COLUMNAS) as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: columnas });
  }

  /**
   * El color de una capa de construcciones: el suyo, o el de la selección si la construcción está elegida.
   * La elección va como estado de la construcción (`feature-state`, por su id `e`): cambiarla no obliga a
   * rearmar las teselas, como pasaría con un filtro.
   */
  private colorCon(variableCss: string): ExpressionSpecification {
    return ["case", ["boolean", ["feature-state", "elegido"], false], variable("--seleccion"), variable(variableCss)];
  }

  private ponerConstrucciones(url: string, cabecera: CabeceraDeTeselas): void {
    // `e` es el id de la construcción: el que usa el estado de la elegida.
    this.gl.addSource("ciudad", { type: "vector", url: `pmtiles://${url}`, minzoom: cabecera.minzoom, maxzoom: cabecera.maxzoom, promoteId: "e" });
    const altura: ExpressionSpecification = ["to-number", ["get", "a"], 3];
    this.gl.addLayer({
      id: GRIS,
      type: "fill-extrusion",
      source: "ciudad",
      "source-layer": CAPA_CONSTRUCCIONES,
      paint: { "fill-extrusion-color": this.colorDeLaCiudad(), "fill-extrusion-height": altura, "fill-extrusion-base": 0, "fill-extrusion-vertical-gradient": true },
    });
    // Una capa por bloque, encima del gris y con la misma forma. La de más arriba gana cuando una
    // construcción tiene dos encendidos: se ponen al revés para que gane el primero del panel.
    for (const c of [...CATEGORIAS].reverse()) {
      this.gl.addLayer({
        id: capaDe(c.id),
        type: "fill-extrusion",
        source: "ciudad",
        "source-layer": CAPA_CONSTRUCCIONES,
        filter: ["boolean", false],
        layout: { visibility: "none" },
        paint: { "fill-extrusion-color": this.colorCon(c.color), "fill-extrusion-height": altura, "fill-extrusion-base": 0, "fill-extrusion-opacity": 0, "fill-extrusion-vertical-gradient": true },
      });
    }
  }

  /** Los signos de cada tipo, en el color de su bloque y con los colores del tema que rige. */
  private ponerSignos(): void {
    const densidad = Math.max(1, Math.ceil(globalThis.devicePixelRatio ?? 1));
    for (const t of TIPOS) {
      const relleno = variable(categoria(t.categoria).color);
      const imagen = imagenDelSigno(t.id, LADO_DEL_SIGNO, densidad, { relleno, borde: variable("--tinta"), marca: marcaPara(relleno) });
      if (this.gl.hasImage(imagenDe(t.id))) this.gl.updateImage(imagenDe(t.id), imagen);
      else this.gl.addImage(imagenDe(t.id), imagen, { pixelRatio: densidad });
    }
  }

  /** Los lugares, como puntos de color con su signo. Se ven siempre de frente y crecen al acercarse. */
  private ponerPuntos(): void {
    this.ponerSignos();
    this.gl.addSource(PUNTOS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    this.gl.addLayer({
      id: PUNTOS,
      type: "symbol",
      source: PUNTOS,
      filter: ["boolean", false],
      layout: {
        "icon-image": ["concat", "signo-", ["get", "s"]],
        "icon-size": TAMANO_DEL_SIGNO,
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "icon-pitch-alignment": "viewport",
        "icon-rotation-alignment": "viewport",
        // Los de seguridad y movilidad quedan encima: son pocos y se pierden entre los demás.
        "symbol-sort-key": ["get", "k"],
        "symbol-z-order": "source",
      },
    });
  }

  /** Carga los lugares en la capa de puntos. */
  ponerLugares(todos: readonly Equipamiento[]): void {
    const peso: Record<IdCategoriaLiviana, number> = { salud: 1, educacion: 2, cultura: 3, movilidad: 4, seguridad: 5, servicios: 6 };
    (this.gl.getSource(PUNTOS) as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: todos.map((x) => ({ type: "Feature", geometry: { type: "Point", coordinates: [x.lon, x.lat] }, properties: { i: x.id, s: x.subtipo, k: peso[x.categoria] } })),
    });
  }

  /** Lo elegido que no tiene id (una construcción gris) y el anillo del punto elegido: van aparte, en GeoJSON. */
  private ponerElegido(): void {
    const altura: ExpressionSpecification = ["to-number", ["get", "a"], 3];
    this.gl.addSource(ELEGIDO_FORMA, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    this.gl.addLayer(
      {
        id: ELEGIDO_FORMA,
        type: "fill-extrusion",
        source: ELEGIDO_FORMA,
        // Un poco más alta que la gris de abajo (misma huella), para que su techo se vea entero.
        paint: { "fill-extrusion-color": variable("--seleccion"), "fill-extrusion-height": ["+", altura, 0.4], "fill-extrusion-base": 0 },
      },
      PUNTOS,
    );
    this.gl.addSource(PUNTO_ELEGIDO, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    this.gl.addLayer({
      id: PUNTO_ELEGIDO,
      type: "circle",
      source: PUNTO_ELEGIDO,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 7, 12, 8, 14, 11, 16, 14, 18, 17],
        "circle-color": "rgba(0, 0, 0, 0)",
        "circle-stroke-color": variable("--seleccion"),
        "circle-stroke-width": 3,
        "circle-pitch-alignment": "viewport",
      },
    });
  }

  /**
   * Enciende y apaga: los puntos de los tipos encendidos y, por bloque, sus construcciones en color. Un bloque
   * aparece y se va con el ritmo de Paradero (o de una vez, con «Reducir movimiento»).
   */
  encender(encendidos: readonly Subtipo[], todos: readonly Equipamiento[]): void {
    this.ultimo = { encendidos, todos };
    if (this.gl.getLayer(PUNTOS)) this.gl.setFilter(PUNTOS, filtroDePuntos(encendidos) as FilterSpecification);
    if (!this.gl.getSource("ciudad")) return;
    // Con el estrato o una amenaza encendidos, ellos pintan las construcciones: los bloques quedan como puntos.
    const apartados = pintanLasCapas(this.capas, this.disponibles);
    for (const c of CATEGORIAS) {
      const filtro = apartados ? null : filtroDelBloque(c.id, encendidos, todos);
      if (filtro) this.gl.setFilter(capaDe(c.id), filtro as FilterSpecification);
      const quiere = filtro !== null;
      if (quiere === this.visibles.has(c.id)) continue;
      if (quiere) this.visibles.add(c.id);
      else this.visibles.delete(c.id);
      this.fundir(c.id, quiere ? 1 : 0, quiere ? APARECE_MS : SALE_MS);
    }
  }

  private fundir(id: IdCategoriaLiviana, hasta: number, ms: number): void {
    const capa = capaDe(id);
    cancelAnimationFrame(this.animaciones.get(id) ?? 0);
    const desde = this.opacidad.get(id) ?? 0;
    const poner = (o: number) => {
      this.opacidad.set(id, o);
      this.gl.setPaintProperty(capa, "fill-extrusion-opacity", o);
      this.gl.setLayoutProperty(capa, "visibility", o > 0 ? "visible" : "none");
    };
    if (!conMovimiento() || ms === 0) return poner(hasta);
    if (hasta > 0) this.gl.setLayoutProperty(capa, "visibility", "visible");
    const inicio = performance.now();
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / ms);
      poner(desde + (hasta - desde) * asienta(t));
      if (t < 1) this.animaciones.set(id, requestAnimationFrame(paso));
    };
    this.animaciones.set(id, requestAnimationFrame(paso));
  }

  /** El lugar (su id) bajo un punto de la pantalla, o null. Se busca con un margen, para que sea fácil de tocar. */
  lugarEn(punto: { x: number; y: number }, margen = 6): number | null {
    if (!this.gl.getLayer(PUNTOS)) return null;
    const tocados = this.gl.queryRenderedFeatures(
      [
        [punto.x - margen, punto.y - margen],
        [punto.x + margen, punto.y + margen],
      ],
      { layers: [PUNTOS] },
    );
    let mejor: { id: number; d: number } | null = null;
    for (const f of tocados) {
      const id = Number((f.properties as Record<string, unknown>)["i"]);
      if (!Number.isFinite(id) || f.geometry.type !== "Point") continue;
      const p = this.gl.project(f.geometry.coordinates as [number, number]);
      const d = Math.hypot(p.x - punto.x, p.y - punto.y);
      if (!mejor || d < mejor.d) mejor = { id, d };
    }
    return mejor?.id ?? null;
  }

  /** La construcción bajo un punto de la pantalla, o null. */
  edificioEn(punto: { x: number; y: number }): EdificioTocado | null {
    if (!this.gl.getLayer(GRIS)) return null;
    const capas = [GRIS, ...CATEGORIAS.map((c) => capaDe(c.id)).filter((id) => this.gl.getLayoutProperty(id, "visibility") === "visible")];
    const tocados: MapGeoJSONFeature[] = this.gl.queryRenderedFeatures([punto.x, punto.y], { layers: capas });
    const f = tocados[0];
    if (!f) return null;
    const p = f.properties as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
    return { a: num(p["a"]) ?? 3, c: num(p["c"]) ?? 0, u: num(p["u"]), s: num(p["s"]), x: num(p["x"]), e: num(p["e"]) ?? null, m: texto(p["m"]), forma: f.geometry, donde: this.gl.unproject([punto.x, punto.y]).toArray() as [number, number] };
  }

  /** Los datos de una construcción por su id `e`, si su tesela ya está cargada. */
  construccion(e: number): { a: number; c: number; u: number | undefined; s: number | undefined; x: number | undefined; m: string | undefined } | null {
    if (!this.gl.getSource("ciudad")) return null;
    const f = this.gl.querySourceFeatures("ciudad", { sourceLayer: CAPA_CONSTRUCCIONES, filter: ["==", ["get", "e"], e] })[0];
    if (!f) return null;
    const p = f.properties as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
    return { a: num(p["a"]) ?? 3, c: num(p["c"]) ?? 0, u: num(p["u"]), s: num(p["s"]), x: num(p["x"]), m: texto(p["m"]) };
  }

  /** Resalta lo elegido: la construcción por su id `e` (la forma entera) o por la huella tocada, y el punto con un anillo. */
  elegir(eleccion: { e: number | null; forma?: Geometry; a?: number; punto?: [number, number] } | null): void {
    const e = eleccion?.e ?? null;
    if (this.gl.getSource("ciudad")) {
      const donde = { source: "ciudad", sourceLayer: CAPA_CONSTRUCCIONES };
      if (this.elegida !== null) this.gl.setFeatureState({ ...donde, id: this.elegida }, { elegido: false });
      if (e !== null) this.gl.setFeatureState({ ...donde, id: e }, { elegido: true });
      this.elegida = e;
    }
    const forma = this.gl.getSource(ELEGIDO_FORMA) as { setData(d: GeoJsonDatos): void } | undefined;
    const usarForma = eleccion && eleccion.e === null && eleccion.forma;
    forma?.setData({ type: "FeatureCollection", features: usarForma ? [{ type: "Feature", geometry: eleccion.forma!, properties: { a: eleccion.a ?? 3 } }] : [] });
    const punto = this.gl.getSource(PUNTO_ELEGIDO) as { setData(d: GeoJsonDatos): void } | undefined;
    punto?.setData({ type: "FeatureCollection", features: eleccion?.punto ? [{ type: "Feature", geometry: { type: "Point", coordinates: eleccion.punto }, properties: {} }] : [] });
  }

  /**
   * Si lo elegido quedó debajo del menú, mueve el mapa para que se vea en el espacio libre.
   * `tapa` es el rectángulo del menú en la pantalla.
   */
  mostrarJuntoA(donde: [number, number], tapa: DOMRect): void {
    const lienzo = this.gl.getCanvas().getBoundingClientRect();
    const p = this.gl.project(donde);
    const x = p.x + lienzo.left;
    const y = p.y + lienzo.top;
    if (x < tapa.left || x > tapa.right || y < tapa.top || y > tapa.bottom) return;
    this.gl.easeTo({ center: donde, offset: this.corrimiento(tapa), pitch: this.inclinacionJuntoA(tapa), duration: conMovimiento() ? 600 : 0, easing: asienta, essential: true });
  }

  /**
   * En pantalla angosta la ficha sube desde abajo y deja libre solo la parte de arriba, que con el mapa muy
   * inclinado es el horizonte: ahí lo elegido se vería lejos y pequeño. Se endereza un poco el mapa.
   */
  private inclinacionJuntoA(tapa: DOMRect | null): number {
    const actual = this.gl.getPitch();
    return tapa && this.esAngosto(tapa) ? Math.min(actual, INCLINACION_CON_HOJA) : actual;
  }

  private esAngosto(tapa: DOMRect): boolean {
    return tapa.width > this.gl.getCanvas().getBoundingClientRect().width * 0.8;
  }

  /** Cuánto correr el centro para que quede en el espacio que deja libre el menú (el panel ya va en el margen). */
  private corrimiento(tapa: DOMRect): [number, number] {
    const lienzo = this.gl.getCanvas().getBoundingClientRect();
    return this.esAngosto(tapa) ? [0, -Math.round((lienzo.bottom - tapa.top) / 2)] : [-Math.round((lienzo.right - tapa.left) / 2), 0];
  }

  volarA(lon: number, lat: number, tapa: DOMRect | null = null): void {
    this.gl.flyTo({ center: [lon, lat], offset: tapa ? this.corrimiento(tapa) : [0, 0], zoom: Math.max(this.gl.getZoom(), 16.6), pitch: tapa && this.esAngosto(tapa) ? INCLINACION_CON_HOJA : Math.max(this.gl.getPitch(), 55), duration: conMovimiento() ? 1400 : 0, curve: 1.3, essential: true, easing: asienta });
  }

  volverAlCentro(): void {
    this.gl.flyTo({ ...this.vistaDelCentro(), duration: conMovimiento() ? 1600 : 0, essential: true, easing: asienta });
  }

  /**
   * Pone (o quita, con null) el punto «Tú estás aquí». Es un elemento de la página encima del mapa: la ubicación
   * no sale del teléfono, no se guarda y no va en el enlace.
   */
  /**
   * Lo en vivo en el mapa (v1.3): las obras y desvíos vigentes como líneas punteadas en la calle, y los sensores
   * de lluvia y nivel y las estaciones de bicicletas como puntos pequeños. `null` lo quita. Va debajo de los
   * edificios y de los lugares, para no tapar nada.
   */
  ponerEnVivo(lineas: GeoJSON.FeatureCollection | null, puntos: GeoJSON.FeatureCollection | null): void {
    const vacio: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
    const fuente = (id: string, datos: GeoJSON.FeatureCollection) => {
      const f = this.gl.getSource(id) as GeoJSONSource | undefined;
      if (f) f.setData(datos);
      else this.gl.addSource(id, { type: "geojson", data: datos });
    };
    fuente(VIVO_LINEAS, lineas ?? vacio);
    fuente(VIVO_PUNTOS, puntos ?? vacio);
    const debajo = this.gl.getLayer(GRIS) ? GRIS : undefined;
    if (!this.gl.getLayer(VIVO_OBRAS))
      this.gl.addLayer(
        { id: VIVO_OBRAS, type: "line", source: VIVO_LINEAS, minzoom: 12, layout: { "line-join": "round", "line-cap": "butt" }, paint: { "line-color": ["match", ["get", "k"], "desvio", variable("--aviso"), variable("--alerta")], "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 17, 5], "line-dasharray": [2, 1.4], "line-opacity": 0.9 } },
        debajo,
      );
    if (!this.gl.getLayer(VIVO_SENSORES))
      this.gl.addLayer({
        id: VIVO_SENSORES,
        type: "circle",
        source: VIVO_PUNTOS,
        minzoom: 11,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.5, 16, 6],
          "circle-color": ["match", ["get", "k"], "lluvia", variable("--agua-borde"), "nivel", variable("--agua-borde"), "bici", variable("--bien"), variable("--apagado")],
          "circle-stroke-color": variable("--fondo"),
          "circle-stroke-width": 1.2,
          "circle-opacity": ["case", ["==", ["get", "apagada"], 1], 0.35, 0.95],
        },
      });
  }

  ponerTuUbicacion(punto: [number, number] | null): void {
    if (!punto) {
      this.tuUbicacion?.remove();
      this.tuUbicacion = null;
      return;
    }
    if (!this.tuUbicacion) {
      const nodo = document.createElement("div");
      nodo.className = "tu-ubicacion";
      nodo.setAttribute("role", "img");
      nodo.setAttribute("aria-label", "Tú estás aquí");
      const circulo = document.createElement("span");
      circulo.className = "tu-punto";
      const texto = document.createElement("span");
      texto.className = "tu-texto";
      texto.textContent = "Tú estás aquí";
      nodo.append(circulo, texto);
      this.tuUbicacion = new Marker({ element: nodo, anchor: "left", offset: [-11, 0], pitchAlignment: "viewport", rotationAlignment: "viewport" });
      this.tuUbicacion.setLngLat(punto).addTo(this.gl);
    } else this.tuUbicacion.setLngLat(punto);
  }

  /**
   * Va a un punto (donde estás) y lo deja en el espacio que deja libre la hoja de abajo. `deUna`: sin vuelo, para
   * abrir directo ahí.
   */
  irA(punto: [number, number], tapa: DOMRect | null, deUna = false): void {
    const opciones = { center: punto, offset: tapa ? this.corrimiento(tapa) : ([0, 0] as [number, number]), zoom: Math.max(this.gl.getZoom(), ZOOM_DONDE_ESTAS), pitch: this.celular ? Math.min(this.gl.getPitch(), INCLINACION_CON_HOJA) : this.gl.getPitch() };
    if (deUna || !conMovimiento()) this.gl.jumpTo(opciones);
    else this.gl.flyTo({ ...opciones, duration: 1200, curve: 1.3, essential: true, easing: asienta });
  }

  acercar(): void {
    this.gl.zoomIn({ duration: conMovimiento() ? 250 : 0 });
  }

  alejar(): void {
    this.gl.zoomOut({ duration: conMovimiento() ? 250 : 0 });
  }

  /** Vuelve a mirar al norte, sin cambiar la inclinación. */
  alNorte(): void {
    this.gl.easeTo({ bearing: 0, duration: conMovimiento() ? 400 : 0, easing: asienta });
  }

  /** El punto del suelo en el centro de lo que se ve por encima de la hoja de abajo (`tapa`). */
  centroVisible(tapa: DOMRect | null): { lon: number; lat: number } {
    const lienzo = this.gl.getCanvas().getBoundingClientRect();
    const abajo = tapa && this.esAngosto(tapa) ? Math.max(lienzo.top + 40, Math.min(lienzo.bottom, tapa.top)) : lienzo.bottom;
    const p = this.gl.unproject([lienzo.width / 2, (abajo - lienzo.top) / 2]);
    return { lon: p.lng, lat: p.lat };
  }

  /** Vuelve a leer los colores de estilos.css: el tema cambió. */
  repintar(): void {
    this.gl.setPaintProperty("papel", "background-color", variable("--mapa-suelo"));
    if (this.conRelieve) {
      for (const [k, v] of Object.entries(this.pinturaDeSombra())) this.gl.setPaintProperty("sombra", k as "hillshade-exaggeration", v as never);
      this.ponerCielo();
    }
    if (this.conVerde) {
      this.gl.setPaintProperty(ESTRUCTURA, "fill-color", variable("--verde-eco"));
      this.gl.setPaintProperty(PARQUES, "fill-color", variable("--verde-parque"));
      for (const borde of [ESTRUCTURA_BORDE, PARQUES_BORDE]) this.gl.setPaintProperty(borde, "line-color", variable("--verde-borde"));
    }
    if (this.conAgua) {
      this.gl.setPaintProperty(AGUA, "fill-color", variable("--agua"));
      for (const borde of [AGUA_BORDE, AGUA_LINEA]) this.gl.setPaintProperty(borde, "line-color", variable("--agua-borde"));
    }
    if (this.conCapas) {
      for (const a of AMENAZAS) {
        if (!this.gl.getLayer(zonaDe(a))) continue;
        this.gl.setPaintProperty(zonaDe(a), "fill-color", this.colorDeZonas());
        this.gl.setPaintProperty(bordeDeZona(a), "line-color", this.colorDeZonas());
      }
      if (this.gl.getLayer(METRO)) {
        this.gl.setPaintProperty(METRO, "line-color", variable("--metro"));
        this.gl.setPaintProperty(METRO_BORDE, "line-color", variable("--metro-borde"));
      }
    }
    if (this.gl.getLayer(ARBOLES)) {
      this.gl.setPaintProperty(ARBOLES, "circle-color", variable("--arbol"));
      this.gl.setPaintProperty(COLUMNAS, "fill-extrusion-color", variable("--arbol"));
    }
    if (this.gl.getLayer(GRIS)) {
      this.gl.setPaintProperty(GRIS, "fill-extrusion-color", this.colorDeLaCiudad());
      for (const c of CATEGORIAS) this.gl.setPaintProperty(capaDe(c.id), "fill-extrusion-color", this.colorCon(c.color));
    }
    this.ponerSignos();
    this.gl.setPaintProperty(ELEGIDO_FORMA, "fill-extrusion-color", variable("--seleccion"));
    this.gl.setPaintProperty(PUNTO_ELEGIDO, "circle-stroke-color", variable("--seleccion"));
  }

  /** [oeste, sur, este, norte] de lo que se ve. */
  caja(): [number, number, number, number] {
    const b = this.gl.getBounds();
    return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  }
}
