import { NOMBRE_DOMINIO, NOMBRE_SISTEMA, type Dominio, type Frecuencia, type Fuente } from "./esquema";

/**
 * El catálogo del gemelo en DCAT-AP 3.0.1, el perfil europeo para describir catálogos de datos abiertos:
 * el que leen data.europa.eu, los portales de los países de la Unión Europea y los gemelos digitales
 * locales que se conectan entre sí (convocatorias LDT4SSC del programa Europa Digital).
 *
 * Trae dos clases de conjuntos de datos:
 *   - cada fuente oficial de `catalogo/fuentes/`, tal como la dice su ficha (entidad, enlace, licencia,
 *     frecuencia y límites);
 *   - cada archivo que produce el gemelo con esas fuentes (`muestras/`), con su tamaño, su huella y la
 *     lista de fuentes de las que sale (`dct:source`), leída del propio archivo.
 *
 * Reglas: lo que una ficha no confirma no se afirma. Una licencia sin confirmar no va en `dct:license`
 * sino en `dct:rights`, como aviso. Los códigos de formato, frecuencia, tema, idioma y licencia son los de
 * los vocabularios oficiales de la Oficina de Publicaciones de la Unión Europea.
 *
 * Funciones puras: lo que se lee del disco está en `src/catalogo/dcat-archivos.ts` y el comando que
 * escribe el archivo es `npm run dcat`.
 */

export const VERSION_DCAT_AP = "3.0.1";
export const SITIO = "https://estado-x.github.io/gemelo-bogota/";
/** Dónde queda el catálogo, en el repositorio y en la página (la misma ruta). */
export const RUTA_DCAT = "catalogo/dcat-ap.jsonld";
export const URL_DCAT = `${SITIO}${RUTA_DCAT}`;
export const REPO = "https://github.com/Estado-X/gemelo-bogota";

const UE = "http://publications.europa.eu/resource/authority/";
/** Bogotá en GeoNames (capital de Colombia, código 3688689). */
const BOGOTA_GEONAMES = "https://sws.geonames.org/3688689/";

/* ───────────── Vocabularios de la Unión Europea ───────────── */

/** Frecuencia de la ficha → vocabulario `frequency`. */
export const FRECUENCIA_UE: Record<Frecuencia, string> = {
  "tiempo-real": "UPDATE_CONT",
  diaria: "DAILY",
  semanal: "WEEKLY",
  mensual: "MONTHLY",
  anual: "ANNUAL",
  irregular: "IRREG",
  desconocida: "UNKNOWN",
};

/** Los temas del vocabulario `data-theme` que usa este catálogo. */
export const TEMAS_UE = ["REGI", "TRAN", "ENVI", "SOCI", "ECON", "GOVE", "HEAL", "EDUC", "JUST", "ENER", "TECH"] as const;
type TemaUe = (typeof TEMAS_UE)[number];

/** Tema por dominio de la ficha, cuando su prefijo no dice algo más preciso. */
const TEMA_POR_DOMINIO: Record<Dominio, TemaUe> = {
  movilidad: "TRAN",
  territorio: "REGI",
  ambiente: "ENVI",
  riesgo: "ENVI",
  servicios: "ENVI",
  poblacion: "SOCI",
  economia: "ECON",
  gobierno: "GOVE",
};

/**
 * Tema por prefijo del id de la ficha: salud, educación, cultura y deporte, seguridad y emergencias,
 * energía y telecomunicaciones no son dominios del catálogo, pero sí temas de la Unión Europea.
 */
const TEMA_POR_PREFIJO: readonly (readonly [string, TemaUe])[] = [
  ["sds-", "HEAL"],
  ["sed-", "EDUC"],
  ["idartes-", "EDUC"],
  ["idrd-", "EDUC"],
  ["alcaldia-agenda-cultural", "EDUC"],
  ["scj-", "JUST"],
  ["bomberos-", "JUST"],
  ["sdp-red-gas", "ENER"],
  ["uaesp-alumbrado", "ENER"],
  ["sdp-estaciones-telecomunicacion", "TECH"],
  ["sg-wifi", "TECH"],
  ["dane-", "SOCI"],
  ["sdde-", "ECON"],
];

/** Todo el catálogo es de una ciudad: cada conjunto lleva «Regiones y ciudades» y, si lo hay, su tema propio. */
export function temasDe(f: Pick<Fuente, "id" | "dominio">): TemaUe[] {
  const propio = TEMA_POR_PREFIJO.find(([prefijo]) => f.id.startsWith(prefijo))?.[1] ?? TEMA_POR_DOMINIO[f.dominio];
  return propio === "REGI" ? ["REGI"] : ["REGI", propio];
}

/** Los códigos del vocabulario `file-type` que usa este catálogo. */
export const FORMATOS_UE = ["GEOJSON", "JSON", "CSV", "GPKG", "SHP", "ZIP", "KMZ", "ODS", "TIFF", "PNG", "DXF", "DBF", "HTML", "GTFS", "WMS_SRVC", "WFS_SRVC", "MAP_SRVC", "REST", "OCTET"] as const;
export type FormatoUe = (typeof FORMATOS_UE)[number];

const FORMATO_DE_ARCHIVO: Record<string, FormatoUe> = {
  geojson: "GEOJSON",
  json: "JSON",
  csv: "CSV",
  gpkg: "GPKG",
  shp: "SHP",
  shapefile: "SHP",
  zip: "ZIP",
  kmz: "KMZ",
  ods: "ODS",
  tiff: "TIFF",
  png: "PNG",
  dxf: "DXF",
  dbf: "DBF",
  html: "HTML",
  gtfs: "GTFS",
  "gtfs-realtime": "OCTET",
  protobuf: "OCTET",
};

/**
 * El formato de la forma de acceso de una ficha. Un servicio de ArcGIS es «ArcGIS Map Service» si es un
 * MapServer y «Esri REST» si es un FeatureServer o un ImageServer; un servicio OGC, WMS o WFS. Una
 * descarga, una API o un dato en vivo, el primero de sus formatos que tenga código.
 */
export function formatoDeAcceso(f: Pick<Fuente, "acceso">): FormatoUe {
  const url = f.acceso.url.toLowerCase();
  if (/[?&]service=wfs\b/.test(url)) return "WFS_SRVC";
  if (/[?&]service=wms\b/.test(url)) return "WMS_SRVC";
  if (url.includes("/mapserver")) return "MAP_SRVC";
  if (url.includes("/featureserver") || url.includes("/imageserver") || url.includes("/rest/services/")) return "REST";
  for (const formato of f.acceso.formatos) {
    const codigo = FORMATO_DE_ARCHIVO[formato.toLowerCase()];
    if (codigo) return codigo;
  }
  return "OCTET";
}

/** La especificación abierta que sigue una forma de acceso, cuando hay una. */
function especificacionDe(f: Pick<Fuente, "acceso">): string | null {
  const formatos = f.acceso.formatos.map((x) => x.toLowerCase());
  if (formatos.includes("gtfs-realtime")) return "https://gtfs.org/documentation/realtime/reference/";
  if (formatos.includes("gtfs")) return "https://gtfs.org/documentation/schedule/reference/";
  if (f.acceso.url.toLowerCase().includes("/gbfs/")) return "https://github.com/MobilityData/gbfs";
  return null;
}

/** Las licencias del vocabulario `licence` que reconoce este catálogo. */
export const LICENCIAS_UE = ["CC_BY_4_0", "CC_BYSA_4_0", "CC_BYNC_4_0", "CC_BYNCND_4_0", "CC_BYNCSA_4_0", "CC_BYND_4_0", "MIT"] as const;
export type LicenciaUe = (typeof LICENCIAS_UE)[number];

/** Por la dirección de la licencia (lo más seguro) y, si no la hay, por su nombre en la ficha. */
const LICENCIA_POR_URL: readonly (readonly [RegExp, LicenciaUe])[] = [
  [/creativecommons\.org\/licenses\/by-nc-nd\/4\.0/, "CC_BYNCND_4_0"],
  [/creativecommons\.org\/licenses\/by-nc-sa\/4\.0/, "CC_BYNCSA_4_0"],
  [/creativecommons\.org\/licenses\/by-nc\/4\.0/, "CC_BYNC_4_0"],
  [/creativecommons\.org\/licenses\/by-nd\/4\.0/, "CC_BYND_4_0"],
  [/creativecommons\.org\/licenses\/by-sa\/4\.0/, "CC_BYSA_4_0"],
  [/creativecommons\.org\/licenses\/by\/4\.0/, "CC_BY_4_0"],
];
const LICENCIA_POR_NOMBRE: readonly (readonly [RegExp, LicenciaUe])[] = [
  [/Atribución-NoComercial-SinDerivadas 4\.0/i, "CC_BYNCND_4_0"],
  [/Atribución-NoComercial-CompartirIgual 4\.0/i, "CC_BYNCSA_4_0"],
  [/Atribución-NoComercial 4\.0/i, "CC_BYNC_4_0"],
  [/Atribución-SinDerivadas 4\.0/i, "CC_BYND_4_0"],
  [/Atribución-CompartirIgual 4\.0/i, "CC_BYSA_4_0"],
  [/Creative Commons Atribución 4\.0/i, "CC_BY_4_0"],
];

/** El código de la licencia de una ficha, solo si está confirmada y es una que el vocabulario tiene. */
export function licenciaUe(l: Fuente["licencia"]): LicenciaUe | null {
  if (!l.verificada) return null;
  if (l.url) {
    const porUrl = LICENCIA_POR_URL.find(([patron]) => patron.test(l.url ?? ""))?.[1];
    if (porUrl) return porUrl;
  }
  return LICENCIA_POR_NOMBRE.find(([patron]) => patron.test(l.nombre))?.[1] ?? null;
}

/**
 * La licencia de un archivo hecho con varias fuentes: Atribución si todas lo son; Atribución-CompartirIgual
 * si alguna lo es y las demás son Atribución (lo derivado se comparte igual). Con cualquier otra, o con una
 * sin confirmar, no se afirma ninguna.
 */
export function licenciaDeDerivado(licencias: readonly (LicenciaUe | null)[]): LicenciaUe | null {
  if (licencias.length === 0 || licencias.some((l) => l === null)) return null;
  if (licencias.every((l) => l === "CC_BY_4_0")) return "CC_BY_4_0";
  if (licencias.every((l) => l === "CC_BY_4_0" || l === "CC_BYSA_4_0")) return "CC_BYSA_4_0";
  return null;
}

/* ───────────── Los archivos que produce el gemelo ───────────── */

/** Un archivo de `muestras/` tal como entra al catálogo. Lo arma `leerArchivosDelGemelo()`. */
export interface ArchivoDelGemelo {
  /** Para el identificador del conjunto: minúsculas y guiones. */
  id: string;
  titulo: string;
  descripcion: string;
  /** Ruta en el repositorio. */
  ruta: string;
  /** Dirección pública en la página del gemelo. */
  url: string;
  /** Carpeta en GitHub donde se explica el archivo. */
  carpeta: string;
  formato: FormatoUe;
  /** La especificación del formato, si el vocabulario no tiene uno propio (PMTiles). */
  especificacion: string | null;
  /** Las fichas de las que sale, leídas del propio archivo. */
  fuentes: string[];
  /** Día en que se generó (AAAA-MM-DD). `null` si cambia cada día y no se fija aquí. */
  generado: string | null;
  frecuencia: Frecuencia;
  /** Tamaño y huella SHA-256: solo si el archivo no cambia cada día. */
  bytes: number | null;
  sha256: string | null;
  /** Qué tener en cuenta sobre su licencia, si no se puede afirmar una. */
  aviso_licencia: string | null;
}

/* ───────────── El documento JSON-LD ───────────── */

type Nodo = Record<string, unknown>;

export const CONTEXTO = {
  "@language": "es",
  dcat: "http://www.w3.org/ns/dcat#",
  dct: "http://purl.org/dc/terms/",
  foaf: "http://xmlns.com/foaf/0.1/",
  vcard: "http://www.w3.org/2006/vcard/ns#",
  spdx: "http://spdx.org/rdf/terms#",
  skos: "http://www.w3.org/2004/02/skos/core#",
  rdfs: "http://www.w3.org/2000/01/rdf-schema#",
  xsd: "http://www.w3.org/2001/XMLSchema#",
} as const;

const iri = (id: string, tipo?: string): Nodo => (tipo ? { "@id": id, "@type": tipo } : { "@id": id });
const fecha = (dia: string): Nodo => ({ "@value": dia, "@type": "xsd:date" });
/** Un texto sin idioma (identificadores, huellas). */
const literal = (valor: string): Nodo => ({ "@value": valor });
const entero = (n: number): Nodo => ({ "@value": String(n), "@type": "xsd:nonNegativeInteger" });

/** Los nombres oficiales en español de cada tema (DCAT-AP pide el nombre de cada concepto que se usa). */
const NOMBRE_TEMA: Record<TemaUe, string> = {
  REGI: "Regiones y ciudades",
  TRAN: "Transporte",
  ENVI: "Medio ambiente",
  SOCI: "Población y sociedad",
  ECON: "Economía y finanzas",
  GOVE: "Gobierno y sector público",
  HEAL: "Salud",
  EDUC: "Educación, cultura y deportes",
  JUST: "Justicia, sistema judicial y seguridad pública",
  ENER: "Energía",
  TECH: "Ciencia y tecnología",
};
const tema = (codigo: TemaUe): Nodo => ({ ...iri(`${UE}data-theme/${codigo}`, "skos:Concept"), "skos:prefLabel": NOMBRE_TEMA[codigo] });
/**
 * El algoritmo de la huella. El validador oficial de DCAT-AP 3.0.1 pide que la dirección empiece por
 * `https://spdx.org/rdf/terms` y que sea un `spdx:ChecksumAlgorithm`, así que se escribe así.
 */
const SHA256 = iri("https://spdx.org/rdf/terms#checksumAlgorithm_sha256", "spdx:ChecksumAlgorithm");
const formato = (codigo: FormatoUe): Nodo => iri(`${UE}file-type/${codigo}`, "dct:MediaTypeOrExtent");
const frecuencia = (f: Frecuencia): Nodo => iri(`${UE}frequency/${FRECUENCIA_UE[f]}`, "dct:Frequency");
const licencia = (codigo: LicenciaUe): Nodo => iri(`${UE}licence/${codigo}`, "dct:LicenseDocument");
const derechos = (texto: string): Nodo => ({ "@type": "dct:RightsStatement", "rdfs:label": texto });
const ESPANOL = iri(`${UE}language/SPA`, "dct:LinguisticSystem");
const PUBLICO = iri(`${UE}access-right/PUBLIC`, "dct:RightsStatement");
const LUGAR = [iri(`${UE}country/COL`, "dct:Location"), iri(BOGOTA_GEONAMES, "dct:Location")];
const documento = (url: string): Nodo => iri(url, "foaf:Document");

/** Un nombre de entidad como identificador estable: sin tildes, en minúsculas y con guiones. */
export function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

/**
 * El nombre de quien publica, hasta su sigla: «Secretaría Distrital de Salud (SDS), en el servidor de
 * IDECA» publica como «Secretaría Distrital de Salud (SDS)». La nota completa sigue en la ficha.
 */
export function nombreDeEntidad(entidad: string): string {
  return entidad.replace(/^(.*?\([^)]*\)).*$/s, "$1").trim();
}

/**
 * Tipo de quien publica, según el vocabulario de tipos de publicador de ADMS: el DANE y el IDEAM son
 * nacionales; el operador de las bicicletas es una empresa; las demás son entidades del Distrito
 * (secretarías, institutos, unidades y sus empresas públicas).
 */
function tipoDePublicador(nombre: string): TipoDePublicador {
  if (/\b(DANE|IDEAM)\b/.test(nombre)) return "NationalAuthority";
  if (/^Operador\b/.test(nombre)) return "Company";
  return "LocalAuthority";
}

/** Los tipos de ADMS que se usan, con su nombre oficial (en inglés: el vocabulario no lo trae en español). */
const NOMBRE_TIPO_DE_PUBLICADOR = {
  LocalAuthority: "Local Authority",
  NationalAuthority: "National authority",
  Company: "Company",
} as const;
type TipoDePublicador = keyof typeof NOMBRE_TIPO_DE_PUBLICADOR;
const tipoAdms = (tipo: TipoDePublicador): Nodo => ({
  ...iri(`http://purl.org/adms/publishertype/${tipo}`, "skos:Concept"),
  "skos:prefLabel": { "@value": NOMBRE_TIPO_DE_PUBLICADOR[tipo], "@language": "en" },
});

const ID_ESTADO_X = `${URL_DCAT}#estado-x`;
const ESTADO_X: Nodo = {
  "@id": ID_ESTADO_X,
  "@type": "foaf:Agent",
  "foaf:name": "Estado X",
  "dct:type": tipoAdms("Company"),
};
const CONTACTO: Nodo = {
  "@type": ["vcard:Kind", "vcard:Organization"],
  "vcard:fn": "Estado X · Gemelo de Bogotá",
  "vcard:hasURL": iri(`${REPO}/issues`),
};

const NOMBRE_ACCESO: Record<Fuente["acceso"]["tipo"], string> = {
  descarga: "Descarga desde la entidad.",
  api: "Interfaz de programación (API) de la entidad.",
  "servicio-mapa": "Servicio de mapas de la entidad.",
  "tiempo-real": "Dato en vivo de la entidad.",
};
const NOMBRE_ESTADO: Record<Fuente["verificacion"]["estado"], string> = {
  responde: "respondía",
  "no-responde": "no respondía",
  "sin-verificar": "sin verificar",
};

/** Qué decir de la licencia de una ficha cuando no se puede afirmar con un código. */
function avisoDeLicencia(l: Fuente["licencia"]): string {
  if (/no (declarada|indicada)/i.test(l.nombre)) return "La entidad no declara licencia para este conjunto: hay que confirmarla con ella antes de reutilizarlo.";
  return `La licencia que aparece es «${l.nombre}», pero no se pudo confirmar en la ficha oficial.`;
}

function conjuntoDeFuente(f: Fuente, idEntidad: string): Nodo {
  const codigo = licenciaUe(f.licencia);
  const especificacion = especificacionDe(f);
  const distribucion: Nodo = {
    "@id": `${URL_DCAT}#fuente-${f.id}-acceso`,
    "@type": "dcat:Distribution",
    "dct:title": `${f.nombre} · acceso`,
    "dct:description": `${NOMBRE_ACCESO[f.acceso.tipo]} Formatos: ${f.acceso.formatos.join(", ")}. El ${f.verificacion.fecha} ${NOMBRE_ESTADO[f.verificacion.estado]} (${f.verificacion.como})`,
    "dcat:accessURL": iri(f.acceso.url),
    "dct:format": formato(formatoDeAcceso(f)),
    ...(especificacion ? { "dct:conformsTo": iri(especificacion, "dct:Standard") } : {}),
    ...(codigo
      ? { "dct:license": licencia(codigo) }
      : f.licencia.verificada
        ? { "dct:license": { "@type": "dct:LicenseDocument", "rdfs:label": f.licencia.nombre } }
        : { "dct:rights": derechos(avisoDeLicencia(f.licencia)) }),
  };
  const limites = f.limites.length > 0 ? `\n\nLímites:\n${f.limites.map((l) => `- ${l}`).join("\n")}` : "";
  return {
    "@id": `${URL_DCAT}#fuente-${f.id}`,
    "@type": "dcat:Dataset",
    "dct:identifier": literal(f.id),
    "dct:title": f.nombre,
    "dct:description": `${f.descripcion}${limites}`,
    "dct:publisher": iri(idEntidad),
    "dcat:landingPage": documento(f.url_ficha),
    "dcat:theme": temasDe(f).map(tema),
    "dcat:keyword": [NOMBRE_SISTEMA[f.sistema], NOMBRE_DOMINIO[f.dominio], "Bogotá"],
    "dct:language": ESPANOL,
    "dct:spatial": LUGAR,
    "dct:accessRights": PUBLICO,
    "dct:accrualPeriodicity": frecuencia(f.actualizacion.frecuencia),
    ...(f.actualizacion.ultima ? { "dct:modified": fecha(f.actualizacion.ultima) } : {}),
    "dcat:distribution": [distribucion],
  };
}

function conjuntoDeArchivo(a: ArchivoDelGemelo, porId: ReadonlyMap<string, Fuente>): Nodo {
  const fuentes = a.fuentes.map((id) => {
    const f = porId.get(id);
    if (!f) throw new Error(`${a.ruta} dice salir de «${id}», que no está en catalogo/fuentes/.`);
    return f;
  });
  const codigo = licenciaDeDerivado(fuentes.map((f) => licenciaUe(f.licencia)));
  const sinConfirmar = fuentes.filter((f) => licenciaUe(f.licencia) === null).map((f) => f.id);
  const aviso =
    a.aviso_licencia ??
    `Sale de fuentes con licencia sin confirmar o distinta de Atribución (${sinConfirmar.join(", ")}): hay que confirmarla antes de reutilizarlo.`;
  const distribucion: Nodo = {
    "@id": `${URL_DCAT}#archivo-${a.id}-descarga`,
    "@type": "dcat:Distribution",
    "dct:title": a.ruta.split("/").at(-1) ?? a.ruta,
    "dct:description": `En el repositorio: ${a.ruta}.`,
    "dcat:accessURL": iri(a.url),
    "dcat:downloadURL": iri(a.url),
    "dct:format": formato(a.formato),
    ...(a.especificacion ? { "dct:conformsTo": iri(a.especificacion, "dct:Standard") } : {}),
    ...(a.bytes !== null ? { "dcat:byteSize": entero(a.bytes) } : {}),
    ...(a.sha256
      ? {
          "spdx:checksum": {
            "@type": "spdx:Checksum",
            "spdx:algorithm": SHA256,
            "spdx:checksumValue": { "@value": a.sha256, "@type": "xsd:hexBinary" },
          },
        }
      : {}),
    ...(codigo ? { "dct:license": licencia(codigo) } : { "dct:rights": derechos(aviso) }),
    ...(a.generado ? { "dct:modified": fecha(a.generado) } : {}),
  };
  const temas = [...new Set(fuentes.flatMap((f) => temasDe(f)))].sort((x, y) => TEMAS_UE.indexOf(x) - TEMAS_UE.indexOf(y));
  return {
    "@id": `${URL_DCAT}#archivo-${a.id}`,
    "@type": "dcat:Dataset",
    "dct:identifier": literal(`gemelo-bogota/${a.id}`),
    "dct:title": a.titulo,
    "dct:description": a.descripcion,
    "dct:publisher": iri(ID_ESTADO_X),
    "dcat:contactPoint": CONTACTO,
    "dcat:landingPage": documento(a.carpeta),
    "dcat:theme": temas.map(tema),
    "dcat:keyword": ["Gemelo de Bogotá", "gemelo digital", "Bogotá"],
    "dct:language": ESPANOL,
    "dct:spatial": LUGAR,
    "dct:accessRights": PUBLICO,
    "dct:accrualPeriodicity": frecuencia(a.frecuencia),
    ...(a.generado ? { "dct:modified": fecha(a.generado) } : {}),
    "dct:source": fuentes.map((f) => iri(`${URL_DCAT}#fuente-${f.id}`)),
    "dcat:distribution": [distribucion],
  };
}

/**
 * Arma el documento JSON-LD del catálogo. Mismo resultado con las mismas entradas: no lee la hora, así
 * que el archivo solo cambia cuando cambian las fichas o los archivos del gemelo.
 */
export function armarCatalogoDcat(fuentes: readonly Fuente[], archivos: readonly ArchivoDelGemelo[]): Nodo {
  const ordenadas = [...fuentes].sort((a, b) => a.id.localeCompare(b.id));
  const porId = new Map(ordenadas.map((f) => [f.id, f]));

  const entidades = new Map<string, Nodo>();
  const idDeEntidad = (nombre: string): string => {
    const id = `${URL_DCAT}#entidad-${slug(nombre)}`;
    if (!entidades.has(id)) {
      entidades.set(id, {
        "@id": id,
        "@type": "foaf:Agent",
        "foaf:name": nombre,
        "dct:type": tipoAdms(tipoDePublicador(nombre)),
      });
    }
    return id;
  };

  const conjuntos = [
    ...ordenadas.map((f) => conjuntoDeFuente(f, idDeEntidad(nombreDeEntidad(f.entidad)))),
    ...archivos.map((a) => conjuntoDeArchivo(a, porId)),
  ];

  const fechas = [
    ...ordenadas.map((f) => f.verificacion.fecha),
    ...archivos.flatMap((a) => (a.generado ? [a.generado] : [])),
  ].sort();
  const modificado = fechas.at(-1);

  const catalogo: Nodo = {
    "@id": `${URL_DCAT}#catalogo`,
    "@type": "dcat:Catalog",
    "dct:title": "Gemelo de Bogotá · catálogo de datos",
    "dct:description":
      `Las ${ordenadas.length} fuentes de datos abiertos de Bogotá que usa el Gemelo de Bogotá, cada una tal como la dice su ficha oficial y verificada con fecha, ` +
      `y los ${archivos.length} archivos que el gemelo produce con ellas, cada uno con las fuentes de las que sale. ` +
      `Una licencia sin confirmar no se presenta como confirmada: va como aviso. ` +
      `Perfil DCAT-AP ${VERSION_DCAT_AP}. Propuesta de Estado X para Croma; no es un producto de Croma.`,
    "dct:publisher": iri(ID_ESTADO_X),
    "foaf:homepage": documento(SITIO),
    "dct:language": ESPANOL,
    "dct:license": licencia("MIT"),
    "dct:spatial": LUGAR,
    "dcat:themeTaxonomy": { ...iri(`${UE}data-theme`, "skos:ConceptScheme"), "dct:title": { "@value": "Data theme", "@language": "en" } },
    ...(modificado ? { "dct:modified": fecha(modificado) } : {}),
    "dcat:dataset": conjuntos,
  };

  return {
    "@context": CONTEXTO,
    "@graph": [catalogo, ESTADO_X, ...[...entidades.values()].sort((a, b) => String(a["@id"]).localeCompare(String(b["@id"])))],
  };
}

/** El documento como texto, tal como se guarda en `catalogo/dcat-ap.jsonld`. */
export function textoDelCatalogo(doc: Nodo): string {
  return `${JSON.stringify(doc, null, 2)}\n`;
}
