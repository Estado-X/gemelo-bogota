/**
 * Zonas de la ciudad como cajas en grados (WGS 84): oeste, sur, este, norte.
 * Es la forma más simple de pedirle a cualquier servicio de mapas «lo que hay aquí».
 */
export type Caja = readonly [oeste: number, sur: number, este: number, norte: number];

export interface Zona {
  id: string;
  nombre: string;
  caja: Caja;
  /** `detalle`: unos pocos km² con cada construcción, en 3D. `ciudad`: toda Bogotá, por UPL. */
  tipo: "detalle" | "ciudad";
  localidad: string | null;
  /** Por qué se eligió, en una o dos frases. */
  por_que: string;
  /**
   * Si la zona sigue un límite oficial y no una caja: las localidades que la forman (como las nombra
   * la capa de localidades de Planeación) y si se deja por fuera lo que cae en una UPL de vocación rural.
   * La caja, entonces, es solo la que envuelve ese límite.
   */
  limite?: { localidades?: readonly string[]; sin_rural?: boolean; manzanas_de_la_caja?: boolean; texto: string };
  /** Si es el sector de muestra de una localidad (v0.4): lo que se contó en su caja y el puntaje que lo eligió. */
  sector?: SectorDeMuestra;
}

/**
 * El sector de muestra de cada localidad (v0.4): la caja de 1,4 km × 1,4 km con más actividad junta.
 *
 * La regla, escrita una vez y usada igual por `npm run sectores` y por las pruebas:
 *
 *   puntaje = equipamientos / equipamientos de la ciudad
 *           + construcciones de comercio u oficinas / las de la ciudad
 *           + paraderos y estaciones / los de la ciudad
 *
 * Cada componente se divide por su total en toda la ciudad (así ninguno pesa más por tener más elementos)
 * y los tres se suman con el mismo peso. Un elemento cuenta si su punto cae en la caja (para una
 * construcción, el centro de la caja que envuelve su huella).
 */
export const COMPONENTES_DEL_SECTOR = [
  {
    id: "equipamientos",
    nombre: "Equipamientos",
    que_cuenta: "Instituciones de salud, colegios, equipamientos culturales, estaciones de policía y estaciones de bomberos.",
    capas: ["salud", "colegios", "equipamientos-culturales", "estaciones-policia", "estaciones-bomberos"],
  },
  {
    id: "comercio_y_oficinas",
    nombre: "Comercio y oficinas",
    que_cuenta: "Construcciones cuyo uso principal en Catastro (tabla «Predios», `src/edificios.ts`) es comercio u oficinas.",
    usos: ["comercio", "oficinas"],
  },
  {
    id: "transporte",
    nombre: "Transporte público",
    que_cuenta: "Paraderos del SITP y estaciones troncales de TransMilenio.",
    capas: ["paraderos-sitp", "estaciones-transmilenio"],
  },
] as const;

export type IdComponente = (typeof COMPONENTES_DEL_SECTOR)[number]["id"];
export type CifrasDeSector = Readonly<Record<IdComponente, number>>;

export interface SectorDeMuestra {
  /** Cuántos elementos de cada componente caen en la caja. */
  cifras: CifrasDeSector;
  /** `puntajeDeSector(cifras, TOTALES_DE_LA_CIUDAD)`, redondeado a 5 decimales. */
  puntaje: number;
  /** La fracción de la caja que queda dentro de la localidad (al menos 0,9), medida en celdas de 50 m. */
  en_localidad: number;
}

/** Lado de la caja de cada sector, en metros: unos 1,96 km², como las zonas de la v0.3. */
export const LADO_DEL_SECTOR_M = 1_400;

/** Lo mínimo de la caja que debe quedar dentro de su localidad. */
export const MINIMO_EN_LOCALIDAD = 0.9;

/**
 * Los totales de toda la ciudad con los que se dividen las cifras, contados por `npm run sectores` en la
 * copia de la ciudad bajada el 22 nov 2026 (capas de equipamientos y transporte, y las construcciones de
 * `<copia>/por-upl/` con el uso de Catastro).
 */
export const TOTALES_DE_LA_CIUDAD: CifrasDeSector = { equipamientos: 5_313, comercio_y_oficinas: 108_171, transporte: 7_756 };

/** La regla escrita: cada componente dividido por su total en la ciudad, sumados con el mismo peso. */
export function puntajeDeSector(cifras: CifrasDeSector, totales: CifrasDeSector = TOTALES_DE_LA_CIUDAD): number {
  let suma = 0;
  for (const { id } of COMPONENTES_DEL_SECTOR) {
    const total = totales[id];
    if (!(total > 0)) throw new Error(`El total de la ciudad para «${id}» debe ser mayor que cero.`);
    suma += cifras[id] / total;
  }
  return suma;
}

/** Ensancha una caja unos metros hacia cada lado (para dejar holgura entre sectores). */
export function ensanchar(caja: Caja, metros: number): Caja {
  const lat = (((caja[1] + caja[3]) / 2) * Math.PI) / 180;
  const dLat = metros / 110_574;
  const dLon = metros / (111_320 * Math.cos(lat));
  return [caja[0] - dLon, caja[1] - dLat, caja[2] + dLon, caja[3] + dLat];
}

/** La primera zona de muestra (v0.1): el corazón histórico y administrativo de Bogotá. */
export const CENTRO: Zona = {
  id: "centro",
  nombre: "Centro: La Candelaria, Las Nieves y el Centro Internacional",
  caja: [-74.08, 4.596, -74.066, 4.612],
  tipo: "detalle",
  localidad: null,
  por_que:
    "El corazón histórico y administrativo de Bogotá, y la primera zona de muestra (v0.1): la más alta en pisos de las que se han bajado y la toca la Línea 1 del Metro.",
};

/** Las zonas con detalle en 3D: cada construcción, cada árbol y cada manzana. */
/*
 * Las tres zonas de la v0.3 las eligieron los datos, no el ojo: `npm run calcular -- --elegir` recorre
 * cajas de 1,4 km × 1,4 km (unos 1,96 km²) que quedan al menos en un 90 % dentro de la localidad y
 * se queda con la mejor según un criterio escrito. Las cifras de cada `por_que` son las que da el conector
 * (construcciones que tocan la caja), con las muestras del 22 nov 2026.
 */

/** Ladera con amenaza: la caja de Ciudad Bolívar con más construcciones en amenaza alta por movimiento en masa. */
export const CIUDAD_BOLIVAR: Zona = {
  id: "ciudad-bolivar",
  nombre: "Ciudad Bolívar: ladera de la UPL Lucero",
  caja: [-74.16242, 4.54406, -74.1498, 4.55672],
  tipo: "detalle",
  localidad: "Ciudad Bolívar",
  por_que:
    "Es la caja de unos 2 km² de Ciudad Bolívar con más construcciones en amenaza alta por movimiento en masa: 1.643 de las 14.495 construcciones que la tocan, según el POT y Catastro.",
  limite: { manzanas_de_la_caja: true, texto: "Las manzanas catastrales enteras cuyo centro cae en la caja de 1,4 km × 1,4 km que eligieron los datos, más sus andenes y la mitad de sus calles (20 m alrededor): así el borde de la zona sigue las calles y no corta manzanas. Cada construcción, árbol o punto entra si su punto cae adentro, medido en una malla de 10 m; una vía, si alguno de sus vértices cae adentro; los polígonos grandes van recortados a la caja que envuelve la zona." },
};

/** Ciudad densa y Metro: la caja de Kennedy con más construcciones entre las que toca la Línea 1. */
export const KENNEDY: Zona = {
  id: "kennedy",
  nombre: "Kennedy: Patio Bonito y el arranque de la Línea 1",
  caja: [-74.17953, 4.63631, -74.16692, 4.64897],
  tipo: "detalle",
  localidad: "Kennedy",
  por_que:
    "Es la caja de unos 2 km² de Kennedy con más construcciones (31.523) entre las que toca la Línea 1 del Metro; adentro queda la Estación 1, Gibraltar, donde arranca la línea.",
  limite: { manzanas_de_la_caja: true, texto: "Las manzanas catastrales enteras cuyo centro cae en la caja de 1,4 km × 1,4 km que eligieron los datos, más sus andenes y la mitad de sus calles (20 m alrededor): así el borde de la zona sigue las calles y no corta manzanas. Cada construcción, árbol o punto entra si su punto cae adentro, medido en una malla de 10 m; una vía, si alguno de sus vértices cae adentro; los polígonos grandes van recortados a la caja que envuelve la zona." },
};

/** Borde de humedal: la caja de Suba con más construcciones entre las que tienen al menos 10 ha de humedal. */
export const SUBA: Zona = {
  id: "suba",
  nombre: "Suba: borde del Humedal de La Conejera",
  caja: [-74.12008, 4.74754, -74.10747, 4.76021],
  tipo: "detalle",
  localidad: "Suba",
  por_que:
    "Es la caja de unos 2 km² de Suba con más construcciones (18.361) entre las que tienen al menos 10 ha de humedal: 11,2 ha del Humedal de La Conejera, reserva distrital de la estructura ecológica principal.",
  limite: { manzanas_de_la_caja: true, texto: "Las manzanas catastrales enteras cuyo centro cae en la caja de 1,4 km × 1,4 km que eligieron los datos, más sus andenes y la mitad de sus calles (20 m alrededor): así el borde de la zona sigue las calles y no corta manzanas. Cada construcción, árbol o punto entra si su punto cae adentro, medido en una malla de 10 m; una vía, si alguno de sus vértices cae adentro; los polígonos grandes van recortados a la caja que envuelve la zona." },
};

/**
 * El Centro con su límite oficial (pulido de la v0.3): La Candelaria entera y la parte urbana de Santa Fe,
 * que trae Las Nieves y el Centro Internacional. La parte de Santa Fe que cae en la UPL Cerros Orientales,
 * de vocación rural, queda por fuera. La caja es la que envuelve ese límite, medida en la malla de 10 m.
 * La caja de la v0.1 (`CENTRO`) se queda como referencia: tiene construcciones de Los Mártires que esta no.
 */
export const CANDELARIA_SANTA_FE: Zona = {
  id: "candelaria-santa-fe",
  nombre: "Centro: La Candelaria y Santa Fe urbana",
  caja: [-74.08901, 4.57625, -74.05737, 4.62881],
  tipo: "detalle",
  localidad: "La Candelaria y Santa Fe",
  por_que:
    "El centro histórico, administrativo y de negocios de Bogotá con su límite oficial y no una caja: La Candelaria entera y la parte urbana de Santa Fe, con Las Nieves y el Centro Internacional.",
  limite: {
    localidades: ["CANDELARIA", "SANTA FE"],
    sin_rural: true,
    texto:
      "Las localidades La Candelaria y Santa Fe, con su polígono oficial de Planeación, sin la parte de Santa Fe que cae en la UPL Cerros Orientales (vocación rural en el POT). Cada construcción, árbol, manzana o punto entra si su punto cae adentro, medido en una malla de 10 m; una vía entra si alguno de sus vértices cae adentro; los polígonos grandes (amenazas, estructura ecológica, tratamiento, parques) van recortados a la caja de la zona.",
  },
};

/*
 * Los sectores de muestra de la v0.4: uno por cada localidad que no tenía zona, elegido por los datos con
 * `npm run sectores` según la regla de `COMPONENTES_DEL_SECTOR` (toda la actividad junta). Las cifras de cada
 * `por_que` son las que cuenta ese programa: los elementos cuyo punto cae en la caja de 1,4 km × 1,4 km, con la
 * copia de la ciudad bajada el 22 nov 2026 y las 33 UPL que armó `npm run calcular` esa noche. Sumapaz no tiene
 * sector: no tiene suelo urbano (su única UPL es de vocación rural).
 */

/** El mismo límite de las zonas de la v0.3: manzanas enteras, así el borde sigue las calles. */
const TEXTO_MANZANAS =
  "Las manzanas catastrales enteras cuyo centro cae en la caja de 1,4 km × 1,4 km que eligieron los datos, más sus andenes y la mitad de sus calles (20 m alrededor): así el borde de la zona sigue las calles y no corta manzanas. Cada construcción, árbol o punto entra si su punto cae adentro, medido en una malla de 10 m; una vía, si alguno de sus vértices cae adentro; los polígonos grandes van recortados a la caja que envuelve la zona.";

/** Antiguo Country, La Cabrera y El Retiro. */
export const CHAPINERO: Zona = {
  id: "chapinero",
  nombre: "Chapinero: Antiguo Country, La Cabrera y El Retiro",
  caja: [-74.06152, 4.66163, -74.04891, 4.67429],
  tipo: "detalle",
  localidad: "Chapinero",
  por_que:
    "Es la caja de unos 2 km² de Chapinero con más actividad junta: 222 equipamientos de salud, educación, cultura y seguridad (el 4,18 % de la ciudad), 3.670 construcciones de comercio u oficinas según Catastro (3,39 %) y 50 paraderos y estaciones (0,64 %), 3 de ellas de TransMilenio.",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 222, comercio_y_oficinas: 3670, transporte: 50 }, puntaje: 0.08216, en_localidad: 0.9158 },
};

/** Palermo, Alfonso López y Galerías. */
export const TEUSAQUILLO: Zona = {
  id: "teusaquillo",
  nombre: "Teusaquillo: Palermo, Alfonso López y Galerías",
  caja: [-74.07864, 4.63269, -74.06603, 4.64535],
  tipo: "detalle",
  localidad: "Teusaquillo",
  por_que:
    "Es la caja de unos 2 km² de Teusaquillo con más actividad junta: 129 equipamientos de salud, educación, cultura y seguridad (el 2,43 % de la ciudad), 2.936 construcciones de comercio u oficinas según Catastro (2,71 %) y 61 paraderos y estaciones (0,79 %).",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 129, comercio_y_oficinas: 2936, transporte: 61 }, puntaje: 0.05929, en_localidad: 0.9477 },
};

/** Alcázares, Colombia y Siete de Agosto. */
export const BARRIOS_UNIDOS: Zona = {
  id: "barrios-unidos",
  nombre: "Barrios Unidos: Alcázares, Colombia y Siete de Agosto",
  caja: [-74.07594, 4.65439, -74.06332, 4.66705],
  tipo: "detalle",
  localidad: "Barrios Unidos",
  por_que:
    "Es la caja de unos 2 km² de Barrios Unidos con más actividad junta entre las que no se cruzan con otro sector (la 51.ª de 550): 49 equipamientos de salud, educación, cultura y seguridad (el 0,92 % de la ciudad), 3.468 construcciones de comercio u oficinas según Catastro (3,21 %) y 48 paraderos y estaciones (0,62 %), una de ellas de TransMilenio.",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 49, comercio_y_oficinas: 3468, transporte: 48 }, puntaje: 0.04747, en_localidad: 1 },
};

/** Santa Bárbara y el barrio Usaquén. */
export const USAQUEN: Zona = {
  id: "usaquen",
  nombre: "Usaquén: Santa Bárbara y el barrio Usaquén",
  caja: [-74.0408, 4.69147, -74.02819, 4.70413],
  tipo: "detalle",
  localidad: "Usaquén",
  por_que:
    "Es la caja de unos 2 km² de Usaquén con más actividad junta: 130 equipamientos de salud, educación, cultura y seguridad (el 2,45 % de la ciudad), 1.624 construcciones de comercio u oficinas según Catastro (1,5 %) y 57 paraderos y estaciones (0,73 %).",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 130, comercio_y_oficinas: 1624, transporte: 57 }, puntaje: 0.04683, en_localidad: 1 },
};

/** Restrepo y San Antonio. */
export const ANTONIO_NARINO: Zona = {
  id: "antonio-narino",
  nombre: "Antonio Nariño: Restrepo y San Antonio",
  caja: [-74.10747, 4.58114, -74.09485, 4.5938],
  tipo: "detalle",
  localidad: "Antonio Nariño",
  por_que:
    "Es la caja de unos 2 km² de Antonio Nariño con más actividad junta: 85 equipamientos de salud, educación, cultura y seguridad (el 1,6 % de la ciudad), 2.326 construcciones de comercio u oficinas según Catastro (2,15 %) y 51 paraderos y estaciones (0,66 %), 2 de ellas de TransMilenio.",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 85, comercio_y_oficinas: 2326, transporte: 51 }, puntaje: 0.04408, en_localidad: 0.9018 },
};

/** Boyacá, Bonanza y Santa María. */
export const ENGATIVA: Zona = {
  id: "engativa",
  nombre: "Engativá: Boyacá, Bonanza y Santa María",
  caja: [-74.10116, 4.67972, -74.08855, 4.69238],
  tipo: "detalle",
  localidad: "Engativá",
  por_que:
    "Es la caja de unos 2 km² de Engativá con más actividad junta: 47 equipamientos de salud, educación, cultura y seguridad (el 0,88 % de la ciudad), 1.577 construcciones de comercio u oficinas según Catastro (1,46 %) y 79 paraderos y estaciones (1,02 %).",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 47, comercio_y_oficinas: 1577, transporte: 79 }, puntaje: 0.03361, en_localidad: 1 },
};

/** Ricaurte y La Pepita. */
export const LOS_MARTIRES: Zona = {
  id: "los-martires",
  nombre: "Los Mártires: Ricaurte y La Pepita",
  caja: [-74.09666, 4.60013, -74.08404, 4.61279],
  tipo: "detalle",
  localidad: "Los Mártires",
  por_que:
    "Es la caja de unos 2 km² de Los Mártires con más actividad junta: 22 equipamientos de salud, educación, cultura y seguridad (el 0,41 % de la ciudad), 2.458 construcciones de comercio u oficinas según Catastro (2,27 %) y 37 paraderos y estaciones (0,48 %), 3 de ellas de TransMilenio.",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 22, comercio_y_oficinas: 2458, transporte: 37 }, puntaje: 0.03163, en_localidad: 0.9439 },
};

/** Inglés, Claret y Quiroga Sur. */
export const RAFAEL_URIBE_URIBE: Zona = {
  id: "rafael-uribe-uribe",
  nombre: "Rafael Uribe Uribe: Inglés, Claret y Quiroga Sur",
  caja: [-74.12999, 4.57571, -74.11737, 4.58837],
  tipo: "detalle",
  localidad: "Rafael Uribe Uribe",
  por_que:
    "Es la caja de unos 2 km² de Rafael Uribe Uribe con más actividad junta entre las que no se cruzan con otro sector (la 42.ª de 568): 40 equipamientos de salud, educación, cultura y seguridad (el 0,75 % de la ciudad), 471 construcciones de comercio u oficinas según Catastro (0,44 %) y 48 paraderos y estaciones (0,62 %), una de ellas de TransMilenio.",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 40, comercio_y_oficinas: 471, transporte: 48 }, puntaje: 0.01807, en_localidad: 0.9145 },
};

/** Centro Fontibón y Villemar. */
export const FONTIBON: Zona = {
  id: "fontibon",
  nombre: "Fontibón: Centro Fontibón y Villemar",
  caja: [-74.1498, 4.66886, -74.13719, 4.68152],
  tipo: "detalle",
  localidad: "Fontibón",
  por_que:
    "Es la caja de unos 2 km² de Fontibón con más actividad junta: 68 equipamientos de salud, educación, cultura y seguridad (el 1,28 % de la ciudad), 1.269 construcciones de comercio u oficinas según Catastro (1,17 %) y 45 paraderos y estaciones (0,58 %).",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 68, comercio_y_oficinas: 1269, transporte: 45 }, puntaje: 0.03033, en_localidad: 1 },
};

/** Salazar Gómez y La Pradera. */
export const PUENTE_ARANDA: Zona = {
  id: "puente-aranda",
  nombre: "Puente Aranda: Salazar Gómez y La Pradera",
  caja: [-74.12278, 4.62364, -74.11017, 4.63631],
  tipo: "detalle",
  localidad: "Puente Aranda",
  por_que:
    "Es la caja de unos 2 km² de Puente Aranda con más actividad junta: 64 equipamientos de salud, educación, cultura y seguridad (el 1,2 % de la ciudad), 1.111 construcciones de comercio u oficinas según Catastro (1,03 %) y 56 paraderos y estaciones (0,72 %), 2 de ellas de TransMilenio.",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 64, comercio_y_oficinas: 1111, transporte: 56 }, puntaje: 0.02954, en_localidad: 0.9145 },
};

/** los barrios Bosa, Gualoche y Jiménez de Quesada. */
export const BOSA: Zona = {
  id: "bosa",
  nombre: "Bosa: los barrios Bosa, Gualoche y Jiménez de Quesada",
  caja: [-74.19124, 4.59832, -74.17863, 4.61098],
  tipo: "detalle",
  localidad: "Bosa",
  por_que:
    "Es la caja de unos 2 km² de Bosa con más actividad junta: 52 equipamientos de salud, educación, cultura y seguridad (el 0,98 % de la ciudad), 986 construcciones de comercio u oficinas según Catastro (0,91 %) y 73 paraderos y estaciones (0,94 %).",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 52, comercio_y_oficinas: 986, transporte: 73 }, puntaje: 0.02831, en_localidad: 1 },
};

/** Venecia y Fátima. */
export const TUNJUELITO: Zona = {
  id: "tunjuelito",
  nombre: "Tunjuelito: Venecia y Fátima",
  caja: [-74.1462, 4.58295, -74.13359, 4.59561],
  tipo: "detalle",
  localidad: "Tunjuelito",
  por_que:
    "Es la caja de unos 2 km² de Tunjuelito con más actividad junta: 46 equipamientos de salud, educación, cultura y seguridad (el 0,87 % de la ciudad), 1.114 construcciones de comercio u oficinas según Catastro (1,03 %) y 56 paraderos y estaciones (0,72 %), 2 de ellas de TransMilenio.",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 46, comercio_y_oficinas: 1114, transporte: 56 }, puntaje: 0.02618, en_localidad: 0.9528 },
};

/** Veinte de Julio, Granada Sur y Sociego. */
export const SAN_CRISTOBAL: Zona = {
  id: "san-cristobal",
  nombre: "San Cristóbal: Veinte de Julio, Granada Sur y Sociego",
  caja: [-74.09756, 4.56577, -74.08494, 4.57843],
  tipo: "detalle",
  localidad: "San Cristóbal",
  por_que:
    "Es la caja de unos 2 km² de San Cristóbal con más actividad junta: 47 equipamientos de salud, educación, cultura y seguridad (el 0,88 % de la ciudad), 710 construcciones de comercio u oficinas según Catastro (0,66 %) y 64 paraderos y estaciones (0,83 %), una de ellas de TransMilenio.",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 47, comercio_y_oficinas: 710, transporte: 64 }, puntaje: 0.02366, en_localidad: 0.9031 },
};

/** La Andrea, Gran Yomasa y Chuniza. */
export const USME: Zona = {
  id: "usme",
  nombre: "Usme: La Andrea, Gran Yomasa y Chuniza",
  caja: [-74.11828, 4.50336, -74.10566, 4.51602],
  tipo: "detalle",
  localidad: "Usme",
  por_que:
    "Es la caja de unos 2 km² de Usme con más actividad junta: 38 equipamientos de salud, educación, cultura y seguridad (el 0,72 % de la ciudad), 640 construcciones de comercio u oficinas según Catastro (0,59 %) y 59 paraderos y estaciones (0,76 %).",
  limite: { manzanas_de_la_caja: true, texto: TEXTO_MANZANAS },
  sector: { cifras: { equipamientos: 38, comercio_y_oficinas: 640, transporte: 59 }, puntaje: 0.02068, en_localidad: 1 },
};

/** Los 14 sectores de muestra de la v0.4, en el orden del código de su localidad. */
export const SECTORES_DE_LOCALIDAD: readonly Zona[] = [
  USAQUEN,
  CHAPINERO,
  SAN_CRISTOBAL,
  USME,
  TUNJUELITO,
  BOSA,
  FONTIBON,
  ENGATIVA,
  BARRIOS_UNIDOS,
  TEUSAQUILLO,
  LOS_MARTIRES,
  ANTONIO_NARINO,
  PUENTE_ARANDA,
  RAFAEL_URIBE_URIBE,
];

export const ZONAS_DE_DETALLE: readonly Zona[] = [CANDELARIA_SANTA_FE, CENTRO, CIUDAD_BOLIVAR, KENNEDY, SUBA, ...SECTORES_DE_LOCALIDAD];

/** La zona con la que abren el conector y el visor cuando no se pide otra. */
export const ZONA_PRINCIPAL: Zona = CANDELARIA_SANTA_FE;

export function zonaPorId(id: string): Zona | undefined {
  return ZONAS_DE_DETALLE.find((z) => z.id === id);
}

/** Caja aproximada del Distrito Capital, con Sumapaz. Sirve para rechazar coordenadas que no son de Bogotá. */
export const DISTRITO: Caja = [-74.46, 3.72, -73.98, 4.85];

export function cajaValida(caja: readonly number[]): caja is Caja {
  if (caja.length !== 4 || !caja.every(Number.isFinite)) return false;
  const [oeste, sur, este, norte] = caja as Caja;
  return oeste < este && sur < norte && oeste >= -180 && este <= 180 && sur >= -90 && norte <= 90;
}

export function dentro(caja: Caja, lon: number, lat: number): boolean {
  const [oeste, sur, este, norte] = caja;
  return lon >= oeste && lon <= este && lat >= sur && lat <= norte;
}

export function seCruzan(a: Caja, b: Caja): boolean {
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

/** La caja que envuelve una lista de coordenadas, o null si no hay ninguna. */
export function envolver(puntos: Iterable<readonly [number, number]>): Caja | null {
  let oeste = Infinity;
  let sur = Infinity;
  let este = -Infinity;
  let norte = -Infinity;
  for (const [lon, lat] of puntos) {
    if (lon < oeste) oeste = lon;
    if (lon > este) este = lon;
    if (lat < sur) sur = lat;
    if (lat > norte) norte = lat;
  }
  return Number.isFinite(oeste) ? [oeste, sur, este, norte] : null;
}

/** «-74.08,4.596,-74.066,4.612»: como la piden los servicios ArcGIS REST. */
export function comoTexto(caja: Caja): string {
  return caja.join(",");
}
