import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { test } from "node:test";

import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader as Pbf } from "pbf";
import { PMTiles, zxyToTileId, type RangeResponse, type Source } from "pmtiles";

import {
  ARCHIVO_CAPAS,
  ARCHIVO_EQUIPAMIENTOS,
  ARCHIVO_VERDE,
  BIT_AMENAZA,
  BIT_CATEGORIA,
  CAPA_AGUA,
  CAPA_AMENAZA,
  CAPA_ARBOLES,
  CAPA_ESTRUCTURA,
  CAPA_METRO,
  CAPA_PARQUES,
  CARPETA_CIUDAD_LIVIANA,
  SUBTIPOS,
  TOPE_TESELAS_MB,
  type ArchivoEquipamientos,
  type IdCategoriaLiviana,
} from "../src/ciudad-liviana";
import { cargarCatalogo, RAIZ } from "../src/datos";
import { categoriaDeCapa, CATEGORIAS_EQUIPAMIENTO, describirEquipamiento } from "../src/edificios";
import { aMercator, areaConSigno, cortarLineas, cortarPoligonos, escribirCapas, escribirTesela, recortarAnillo, recortarLinea } from "../scripts/ciudad-liviana/mvt";
import { AMENAZAS, categoriaAmenaza, IndicePoligonos, puntoEnHuella } from "../scripts/ciudad-liviana/capas";
import { CAPAS_EQUIPAMIENTO } from "../scripts/ciudad-liviana/lugares";
import { aligerarPuntos, alturaDeArbol, propiedadesVerde, textoVerde } from "../scripts/ciudad-liviana/verde";
import { escribirPmtiles, numeroDeTesela } from "../scripts/ciudad-liviana/pmtiles";
import { direccionDePlaca, direccionesCasan, indexarPlacas, metrosCerca, normalizarDireccion, placaDelPredio, variantesDeDireccion } from "../scripts/ciudad-liviana/direcciones";
import { DIRECCION_POR_CAPA, SOLO_CATASTRO } from "../scripts/ciudad-liviana/direcciones-bajar";
import { TEXTO_REVISION } from "../src/lugares-ciudad";

/**
 * La ciudad liviana (`npm run ciudad-liviana`): el escritor propio de PMTiles v3 se comprueba leyendo de vuelta
 * con la librería `pmtiles` (la misma que usa el visor), y las teselas con `@mapbox/vector-tile`, la que usa MapLibre.
 * También la normalización de direcciones con que se revisan contra las placas de Catastro.
 */

/** Un archivo PMTiles en memoria, servido a la librería como si fuera un archivo remoto. */
class FuenteEnMemoria implements Source {
  constructor(private readonly bytes: Uint8Array) {}
  getKey(): string {
    return "memoria";
  }
  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    return { data: this.bytes.slice(offset, offset + length).buffer };
  }
}

test("los bits de categoría son los del contrato y cubren los bloques del repositorio", () => {
  assert.deepEqual(Object.keys(BIT_CATEGORIA).sort(), CATEGORIAS_EQUIPAMIENTO.map((c) => c.id).sort());
  const bits = Object.values(BIT_CATEGORIA);
  for (const b of bits) assert.equal(b & (b - 1), 0, `${b} es una potencia de 2`);
  assert.equal(new Set(bits).size, bits.length, "no se repiten");
  // Una sede con colegio y puesto de salud lleva 1 | 2 = 3, y se puede preguntar por cada una.
  const sede = BIT_CATEGORIA.salud | BIT_CATEGORIA.educacion;
  assert.equal(sede, 3);
  assert.ok(sede & BIT_CATEGORIA.salud && sede & BIT_CATEGORIA.educacion && !(sede & BIT_CATEGORIA.cultura));
});

test("el número de tesela es el de la librería pmtiles (curva de Hilbert)", () => {
  for (let z = 0; z <= 15; z++) {
    const n = 2 ** z;
    for (const [x, y] of [
      [0, 0],
      [n - 1, 0],
      [0, n - 1],
      [n - 1, n - 1],
      [Math.floor(n / 3), Math.floor((2 * n) / 3)],
      [Math.floor(n * 0.29), Math.floor(n * 0.49)],
    ] as const)
      assert.equal(numeroDeTesela(z, x, y), zxyToTileId(z, x, y), `${z}/${x}/${y}`);
  }
});

test("recortar un cuadrado contra la tesela deja la parte de adentro", () => {
  const anillo = [-10, -10, 10, -10, 10, 10, -10, 10];
  const r = recortarAnillo(anillo, 0, 100);
  assert.equal(Math.abs(areaConSigno(r)), 100);
});

test("una construcción diminuta que debe verse no se pierde al redondear", () => {
  const [x, y] = aMercator(-74.0728, 4.5982);
  const z = 11;
  const tx = Math.floor(x * 2 ** z);
  const ty = Math.floor(y * 2 ** z);
  const d = 1e-8; // menos de un metro
  const pol = [[x, y, x + d, y, x + d, y + d, x, y + d]];
  const opciones = { extension: 4096, margen: 64, tolerancia: 1 };
  assert.equal(cortarPoligonos([pol], z, tx, ty, { ...opciones, nuncaQuitar: false }).length, 0, "sin categoría se puede quitar");
  const quedo = cortarPoligonos([pol], z, tx, ty, { ...opciones, nuncaQuitar: true });
  assert.equal(quedo.length, 1, "con categoría queda como un cuadrito");
  assert.ok(areaConSigno(quedo[0]![0]!) > 0, "con el anillo de afuera en el sentido de la especificación");
});

test("el escritor de PMTiles v3 se lee de vuelta con la librería pmtiles, con sus construcciones", async () => {
  // Un edificio inventado a propósito, en el Centro de Bogotá: 4 pisos (12 m), salud y educación, uso 5.
  const [x0, y0] = aMercator(-74.073, 4.598);
  const [x1, y1] = aMercator(-74.0726, 4.5984);
  const pol = [[x0, y0, x1, y0, x1, y1, x0, y1]];
  const z = 15;
  const tx = Math.floor(((x0 + x1) / 2) * 2 ** z);
  const ty = Math.floor(((y0 + y1) / 2) * 2 ** z);
  const poligonos = cortarPoligonos([pol], z, tx, ty, { extension: 4096, margen: 64, tolerancia: 0, nuncaQuitar: true });
  const tesela = escribirTesela("construcciones", [{ poligonos, propiedades: { a: 12, c: BIT_CATEGORIA.salud | BIT_CATEGORIA.educacion, u: 5, e: 42 } }]);
  const otra = escribirTesela("construcciones", [{ poligonos, propiedades: { a: 3 } }]);
  const archivo = escribirPmtiles(
    [
      { z, x: tx, y: ty, datos: gzipSync(tesela) },
      { z: 14, x: tx >> 1, y: ty >> 1, datos: gzipSync(otra) },
      { z: 14, x: (tx >> 1) + 1, y: ty >> 1, datos: gzipSync(otra) },
    ],
    { tipo: 1, compresionTeselas: 2, caja: [-74.1, 4.5, -74.0, 4.7], centro: [-74.073, 4.598, 14], metadatos: { vector_layers: [{ id: "construcciones" }] } },
  );
  const p = new PMTiles(new FuenteEnMemoria(archivo));
  const h = await p.getHeader();
  assert.equal(h.specVersion, 3);
  assert.equal(h.minZoom, 14);
  assert.equal(h.maxZoom, 15);
  assert.equal(h.numAddressedTiles, 3);
  assert.equal(h.numTileContents, 2, "el contenido repetido se guarda una vez");
  assert.equal(h.tileType, 1);
  assert.equal(h.clustered, true);
  assert.deepEqual(await p.getMetadata(), { vector_layers: [{ id: "construcciones" }] });

  const r = await p.getZxy(z, tx, ty);
  assert.ok(r, "la tesela está");
  const vt = new VectorTile(new Pbf(new Uint8Array(r.data)));
  const capa = vt.layers.construcciones;
  assert.ok(capa, "con la capa «construcciones»");
  assert.equal(capa.length, 1);
  const f = capa.feature(0);
  assert.deepEqual({ ...f.properties }, { a: 12, c: 3, u: 5, e: 42 });
  assert.equal(f.type, 3, "es un polígono");
  const anillos = f.loadGeometry();
  assert.equal(anillos.length, 1);
  assert.equal(anillos[0]!.length, 5, "cuatro esquinas y el cierre");
  assert.ok(await p.getZxy(14, (tx >> 1) + 1, ty >> 1), "la tesela repetida también se encuentra");
  assert.equal(await p.getZxy(z, tx + 5, ty), undefined, "donde no hay tesela no hay nada");
});

test("con muchas teselas el escritor arma directorios hoja y todas se encuentran", async () => {
  const teselas: { z: number; x: number; y: number; datos: Uint8Array }[] = [];
  let semilla = 7;
  const azar = () => (semilla = (semilla * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31;
  const z = 12;
  for (let x = 0; x < 4096 && teselas.length < 40_000; x += 1 + Math.floor(azar() * 3))
    for (let y = 0; y < 4096 && teselas.length < 40_000; y += 1 + Math.floor(azar() * 400)) {
      const datos = new Uint8Array(1 + Math.floor(azar() * 300));
      datos[0] = teselas.length % 256;
      datos[datos.length - 1] = Math.floor(teselas.length / 256) % 256;
      teselas.push({ z, x, y, datos: new Uint8Array(datos) });
    }
  const archivo = escribirPmtiles(teselas, { tipo: 1, compresionTeselas: 1, caja: [-180, -85, 180, 85], centro: [0, 0, 0], metadatos: {} });
  const p = new PMTiles(new FuenteEnMemoria(archivo));
  const h = await p.getHeader();
  assert.ok((h.leafDirectoryLength ?? 0) > 0, "hay directorios hoja");
  for (const t of [teselas[0]!, teselas[12_345]!, teselas[teselas.length - 1]!]) {
    const r = await p.getZxy(t.z, t.x, t.y);
    assert.ok(r, `${t.z}/${t.x}/${t.y}`);
    assert.deepEqual(new Uint8Array(r.data), t.datos);
  }
});

test("las direcciones se normalizan a una sola forma, escriba como escriba cada fuente", () => {
  const casos: [string, string[]][] = [
    ["Calle 45 A Sur # 52 A - 51", ["CL 45A # 52A - 51 SUR"]],
    ["CL 45A SUR 52A 51", ["CL 45A # 52A - 51 SUR"]],
    ["Cll 45 a sur No. 52a-51", ["CL 45A # 52A - 51 SUR"]],
    ["Carrera 7 No. 22 - 79", ["KR 7 # 22 - 79"]],
    ["Cra 7 # 22-79", ["KR 7 # 22 - 79"]],
    ["KR 7 22 79", ["KR 7 # 22 - 79"]],
    ["AV. CARRERA 27 # 19A-20 SUR", ["KR 27 # 19A - 20 SUR"]],
    ["Avenida Calle 26 # 68 - 10", ["CL 26 # 68 - 10"]],
    ["AK 30 # 45 - 03", ["KR 30 # 45 - 3"]],
    ["Diagonal 22 A # 68 D - 90 Módulo 5 Local 101", ["DG 22A # 68D - 90"]],
    ["Transversal 19 B Bis # 63 - 22 Sur", ["TV 19BBIS # 63 - 22 SUR"]],
    ["KR 68 D BIS # 38 C - 49 SUR", ["KR 68DBIS # 38C - 49 SUR"]],
    ["CARRERA 15 ESTE # 41 B  SUR -08", ["KR 15 # 41B - 8 SUR ESTE"]],
    ["KR 18 A # 187 - 67/65", ["KR 18A # 187 - 67", "KR 18A # 187 - 65"]],
    ["KR 1 A ESTE # 161 - 24  --  KR 1 A # 161 - 24", ["KR 1A # 161 - 24 ESTE", "KR 1A # 161 - 24"]],
    // Una «E» suelta en la vía puede ser la letra o Este: se prueban las dos.
    ["KR 15 E # 41B - 08 S", ["KR 15E # 41B - 8 SUR", "KR 15 # 41B - 8 SUR ESTE"]],
  ];
  for (const [texto, esperado] of casos) assert.deepEqual(variantesDeDireccion(texto), esperado, texto);
  assert.equal(normalizarDireccion("Calle 11 No. 20A - 10"), "CL 11 # 20A - 10");
  // Lo que no es una dirección de la malla no se inventa.
  for (const texto of ["AVENIDA CHILE 62 81", "AV EL DORADO 103 09", "KM 12 VIA NAZARETH CENTRO POBLADO", "KR 7 CL 224 COSTADO SUR ORIENTAL", "", "   "]) assert.deepEqual(variantesDeDireccion(texto), [], texto);
});

test("una dirección casa con la placa de Catastro aunque se escriban distinto", () => {
  assert.equal(direccionDePlaca("CL 43B S", "1C 23 E"), "CL 43B S # 1C - 23 E");
  assert.equal(direccionDePlaca("KR 7", ""), "");
  assert.ok(direccionesCasan("CARRERA 15 ESTE # 41 B  SUR -08", direccionDePlaca("KR 15 E", "41B 08 S")));
  assert.ok(direccionesCasan("Calle 43 B Sur # 1 C - 23 Este", direccionDePlaca("CL 43B S", "1C 23 E")));
  assert.ok(direccionesCasan("KR 89 BIS A # 63 - 32 SUR", direccionDePlaca("KR 89BISA", "63 32 S")));
  assert.ok(direccionesCasan("KR 18 A # 187 - 67/65", direccionDePlaca("KR 18A", "187 65")), "cualquiera de las placas");
  assert.ok(!direccionesCasan("KR 78 K # 50 - 41 SUR", direccionDePlaca("KR 78K", "50 43 S")), "otra placa no casa");
  assert.ok(!direccionesCasan("CL 23 C SUR # 63 B - 04", direccionDePlaca("KR 23C", "63B 04 S")), "calle no es carrera");
  assert.ok(!direccionesCasan("KR 24 # 18 - 90", direccionDePlaca("KR 24", "18 90 S")), "sin Sur no es la misma");
  assert.ok(!direccionesCasan("AVENIDA CHILE 62 81", direccionDePlaca("CL 72", "62 81")), "una avenida con nombre no se traduce");
  assert.ok(!direccionesCasan(null, direccionDePlaca("CL 72", "62 81")));
});

// ───────────────────────────── v1: subtipos, movilidad y CAI ─────────────────────────────

test("cada bloque tiene sus subtipos, sin repetirse, y cada capa de lugares cae en uno de su bloque", () => {
  assert.deepEqual(Object.keys(SUBTIPOS).sort(), Object.keys(BIT_CATEGORIA).sort(), "un grupo de subtipos por bloque");
  const todos = Object.values(SUBTIPOS).flat();
  assert.equal(new Set(todos).size, todos.length, "un subtipo no está en dos bloques");
  for (const { capa, subtipo } of CAPAS_EQUIPAMIENTO) {
    const bloque = categoriaDeCapa(capa) as IdCategoriaLiviana | null;
    assert.ok(bloque, `${capa} tiene bloque`);
    assert.ok((SUBTIPOS[bloque] as readonly string[]).includes(subtipo), `${capa}: «${subtipo}» es de ${bloque}`);
  }
  // Cada subtipo del contrato sale de alguna capa de la copia o, desde la v1.3, de `servicios.json`; y cada capa
  // de los bloques está en la lista.
  const deServicios = ["urgencias", "vacunacion", "wifi"];
  assert.deepEqual([...new Set([...CAPAS_EQUIPAMIENTO.map((c) => c.subtipo), ...deServicios])].sort(), [...todos].sort());
  assert.deepEqual(CAPAS_EQUIPAMIENTO.map((c) => c.capa).sort(), CATEGORIAS_EQUIPAMIENTO.flatMap((c) => c.capas).sort());
});

test("movilidad: TransMilenio y el metro se pegan solo si caen adentro, y los paraderos del SITP no entran", () => {
  const movilidad = CAPAS_EQUIPAMIENTO.filter((c) => categoriaDeCapa(c.capa) === "movilidad");
  assert.deepEqual(movilidad.map((c) => c.subtipo).sort(), ["metro", "transmilenio"]);
  for (const c of CAPAS_EQUIPAMIENTO) assert.equal(c.soloAdentro, categoriaDeCapa(c.capa) === "movilidad", c.capa);
  assert.ok(!CAPAS_EQUIPAMIENTO.some((c) => (c.capa as string) === "paraderos-sitp"), "los paraderos quedan para después");
  assert.equal(BIT_CATEGORIA.movilidad, 16);
});

test("los CAI van en seguridad con su ficha del catálogo, y cada lugar se describe con su fuente", async () => {
  const cai = CAPAS_EQUIPAMIENTO.find((c) => c.capa === "cai");
  assert.ok(cai && cai.subtipo === "cai" && categoriaDeCapa("cai") === "seguridad");
  const { fuentes: catalogo, errores } = await cargarCatalogo();
  assert.deepEqual(errores, []);
  for (const { fuente } of CAPAS_EQUIPAMIENTO) assert.ok(catalogo.some((f) => f.id === fuente), `la ficha ${fuente} está en el catálogo`);
  const ficha = catalogo.find((f) => f.id === "scj-cai")!;
  assert.equal(ficha.sistema, "equipamientos");
  assert.equal(ficha.licencia.verificada, true);
  assert.deepEqual(describirEquipamiento("cai", { CAINOMBRE: "CAI Codito" }), { nombre: "CAI Codito", tipo: "Comando de Atención Inmediata (CAI)" });
  assert.deepEqual(describirEquipamiento("estaciones-transmilenio", { nombre_estacion: "Portal 20 de Julio", troncal_estacion: "Cr 7-10" }), {
    nombre: "Portal 20 de Julio",
    tipo: "Estación troncal de TransMilenio · troncal Cr 7-10",
  });
  assert.deepEqual(describirEquipamiento("metro-estaciones", { NOMBRE: "Estación 13- Central", ESTADO: "Construcción" }), {
    nombre: "Estación 13- Central",
    tipo: "Estación de la Línea 1 del Metro · en construcción",
  });
});

// ───────────────────────────── v1: lo verde ─────────────────────────────

test("la altura de un árbol va en metros enteros, y sin dato no se inventa", () => {
  assert.equal(alturaDeArbol(12.81841904), 13);
  assert.equal(alturaDeArbol(0.3), 1, "un arbolito de 30 cm queda de 1 m, no de 0");
  assert.equal(alturaDeArbol(0), undefined);
  assert.equal(alturaDeArbol(null), undefined);
  assert.equal(alturaDeArbol(-2), undefined);
});

test("los tipos en mayúsculas van como frase; los nombres, tal como los publica la fuente", () => {
  assert.equal(textoVerde("PARQUE VECINAL", true), "Parque vecinal");
  assert.equal(textoVerde("  Reservas Distritales  de Humedal ", true), "Reservas Distritales de Humedal");
  assert.equal(textoVerde("Null", true), undefined);
  assert.deepEqual(propiedadesVerde("parques", { NOMBRE_PARQ: "TERCER MILENIO", TIPOPARQUE: "PARQUE METROPOLITANO", TIPOLOGIA: "2" }), { n: "TERCER MILENIO", t: "Parque metropolitano" });
  assert.deepEqual(propiedadesVerde("parques", { NOMBRE_PARQ: "Urbanización Quirigua", TIPOPARQUE: null }), { n: "Urbanización Quirigua" }, "sin tipo no lleva t");
  assert.deepEqual(propiedadesVerde("estructura-ecologica", { NOMBRE_TOTAL: "Humedal Juan Amarillo", ELEMENTO: "Reservas Distritales de Humedal", CATEGORIA: "x" }), {
    n: "Humedal Juan Amarillo",
    t: "Reservas Distritales de Humedal",
  });
});

test("al aligerar los árboles queda el más alto de cada cuadrito", () => {
  const xs = [1, 2, 3, 20, 21, 40];
  const ys = [1, 2, 3, 1, 1, 40];
  const alturas = [5, 9, 9, 0, 3, 7];
  assert.deepEqual(aligerarPuntos(xs, ys, alturas, 0), [0, 1, 2, 3, 4, 5], "con celda 0 quedan todos");
  assert.deepEqual(aligerarPuntos(xs, ys, alturas, 16), [1, 4, 5], "si empatan, el primero; sin altura cuenta como 0");
});

test("una tesela de lo verde lleva sus tres capas: árboles como puntos y parques con texto", async () => {
  const z = 15;
  const [x, y] = aMercator(-74.0762, 4.5975);
  const tx = Math.floor(x * 2 ** z);
  const ty = Math.floor(y * 2 ** z);
  const [x0, y0] = aMercator(-74.0766, 4.5978);
  const [x1, y1] = aMercator(-74.0758, 4.5972);
  const parque = cortarPoligonos([[[x0, y0, x1, y0, x1, y1, x0, y1]]], z, tx, ty, { extension: 4096, margen: 64, tolerancia: 0.5, nuncaQuitar: false });
  const tesela = escribirCapas([
    { nombre: CAPA_ESTRUCTURA, elementos: [] },
    { nombre: CAPA_PARQUES, elementos: [{ poligonos: parque, propiedades: { n: "Parque inventado para la prueba", t: "Parque de bolsillo" } }] },
    {
      nombre: CAPA_ARBOLES,
      elementos: [
        { puntos: [100, 200], propiedades: { a: 13 } },
        { puntos: [101, 205], propiedades: { a: undefined } },
      ],
    },
  ]);
  const archivo = escribirPmtiles([{ z, x: tx, y: ty, datos: gzipSync(tesela) }], {
    tipo: 1,
    compresionTeselas: 2,
    caja: [-74.08, 4.59, -74.07, 4.6],
    centro: [-74.0762, 4.5975, 15],
    metadatos: { vector_layers: [{ id: CAPA_ARBOLES }, { id: CAPA_PARQUES }, { id: CAPA_ESTRUCTURA }] },
  });
  const p = new PMTiles(new FuenteEnMemoria(archivo));
  const r = await p.getZxy(z, tx, ty);
  assert.ok(r);
  const vt = new VectorTile(new Pbf(new Uint8Array(r.data)));
  assert.deepEqual(Object.keys(vt.layers).sort(), [CAPA_ARBOLES, CAPA_PARQUES].sort(), "una capa vacía no se escribe");
  const arboles = vt.layers[CAPA_ARBOLES]!;
  assert.equal(arboles.length, 2);
  assert.equal(arboles.feature(0).type, 1, "un árbol es un punto");
  assert.deepEqual({ ...arboles.feature(0).properties }, { a: 13 });
  assert.deepEqual({ ...arboles.feature(1).properties }, {}, "sin altura no lleva a");
  const g = arboles.feature(1).loadGeometry();
  assert.equal(g[0]![0]!.x, 101);
  assert.equal(g[0]![0]!.y, 205);
  const parques = vt.layers[CAPA_PARQUES]!;
  assert.equal(parques.feature(0).type, 3);
  assert.deepEqual({ ...parques.feature(0).properties }, { n: "Parque inventado para la prueba", t: "Parque de bolsillo" });
  assert.throws(() => escribirCapas([{ nombre: CAPA_ARBOLES, elementos: [{ puntos: [1.5, 2], propiedades: {} }] }]), /enteras/);
});

test("el agua lleva su nombre, y sin la tabla de sus códigos no lleva tipo", () => {
  assert.deepEqual(propiedadesVerde("cuerpos-de-agua", { NOMBRE: " Humedal  de prueba ", TIPO: 603 }), { n: "Humedal de prueba" });
  assert.deepEqual(propiedadesVerde("cuerpos-de-agua", { NOMBRE: null, TIPO: 602 }), {});
});

test("una línea se recorta contra la tesela en pedazos, y se escribe como línea", async () => {
  // Entra, sale y vuelve a entrar: dos pedazos.
  const pedazos = recortarLinea([-10, 50, 50, 50, 50, 150, 50, 50, 150, 50], 0, 100);
  assert.equal(pedazos.length, 2);
  assert.deepEqual(pedazos[0], [0, 50, 50, 50, 50, 100]);
  assert.deepEqual(pedazos[1], [50, 100, 50, 50, 100, 50]);
  assert.deepEqual(recortarLinea([200, 200, 300, 300], 0, 100), [], "afuera no queda nada");
  // En Mercator del mundo, de lado a lado de una tesela del nivel 15.
  const z = 15;
  const [x, y] = aMercator(-74.0762, 4.5975);
  const tx = Math.floor(x * 2 ** z);
  const ty = Math.floor(y * 2 ** z);
  const lado = 1 / 2 ** z;
  const linea = [(tx - 1) * lado, (ty + 0.5) * lado, (tx + 0.5) * lado, (ty + 0.5) * lado + 1e-12, (tx + 2) * lado, (ty + 0.5) * lado];
  const lineas = cortarLineas([linea], z, tx, ty, { extension: 4096, margen: 64, tolerancia: 1 });
  assert.equal(lineas.length, 1);
  assert.deepEqual(lineas[0], [-64, 2048, 4160, 2048], "el punto del medio, alineado, se simplifica");
  const tesela = escribirTesela(CAPA_METRO, [{ lineas, propiedades: { n: "Línea de prueba" } }]);
  const capa = new VectorTile(new Pbf(tesela)).layers[CAPA_METRO]!;
  assert.equal(capa.feature(0).type, 2, "LINESTRING");
  assert.deepEqual({ ...capa.feature(0).properties }, { n: "Línea de prueba" });
  assert.equal(capa.feature(0).loadGeometry()[0]!.length, 2);
});

test("la categoría de amenaza es 1, 2 o 3; lo demás (13, «Área no zonificable») queda fuera", () => {
  assert.equal(categoriaAmenaza(1), 1);
  assert.equal(categoriaAmenaza(3), 3);
  assert.equal(categoriaAmenaza("2"), 2);
  assert.equal(categoriaAmenaza(13), null);
  assert.equal(categoriaAmenaza(null), null);
  assert.equal(categoriaAmenaza(0), null);
  assert.deepEqual(AMENAZAS.map((a) => a.id).sort(), Object.keys(BIT_AMENAZA).sort(), "una capa por cada bit del contrato");
});

test("un punto cae en la amenaza si está adentro, no en sus huecos, aunque haya dos polígonos pegados", () => {
  const cuadro = (x0: number, y0: number, x1: number, y1: number) => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [x0, y0],
  ];
  // Un cuadro de 1 × 1 grado con un hueco en el centro, y otro pegado a su derecha.
  const indice = new IndicePoligonos([[cuadro(0, 0, 1, 1), cuadro(0.4, 0.4, 0.6, 0.6)], [cuadro(1, 0, 2, 1)]], 0.05);
  assert.equal(indice.contiene(0.2, 0.2), true);
  assert.equal(indice.contiene(0.5, 0.5), false, "en el hueco");
  assert.equal(indice.contiene(1.5, 0.5), true, "en el polígono de al lado");
  assert.equal(indice.contiene(2.5, 0.5), false);
  assert.equal(indice.contiene(0.5, 1.5), false);
  assert.equal(new IndicePoligonos([]).contiene(0, 0), false);
});

test("el punto de una huella cae adentro aunque el centro de su caja quede afuera", () => {
  // Una L: el centro de su caja (5, 5) está afuera.
  const ele = [0, 0, 10, 0, 10, 2, 2, 2, 2, 10, 0, 10];
  const [x, y] = puntoEnHuella([ele]);
  assert.equal(y, 5);
  assert.ok(x > 0 && x < 2, `x = ${x}`);
  // Con un hueco en el medio de la línea, gana el tramo más ancho.
  const [hx] = puntoEnHuella([
    [0, 0, 10, 0, 10, 10, 0, 10],
    [2, 4, 8, 4, 8, 6, 2, 6],
  ]);
  assert.ok(hx < 2 || hx > 8, `x = ${hx}, no en el hueco`);
});

test("v1.4: la placa del predio de un lugar sin dirección en su fuente", () => {
  // Un punto en Bogotá y placas a unos metros: 0,00001° de latitud son unos 1,1 m.
  const [lon, lat] = [-74.06, 4.65];
  const placa = (dLat: number, texto: string, lote: string | null) => ({ lon, lat: lat + dLat, texto, lote });
  const indice = indexarPlacas([
    placa(0.0002, "CL 1 # 2 - 30", "A"), // 22 m, del lote A
    placa(0.0001, "CL 1 # 2 - 20", "A"), // 11 m, del lote A: la más cercana del lote
    placa(0.00002, "CL 1 # 2 - 10", "B"), // 2 m, de otro lote
    placa(0.0004, "CL 1 # 2 - 50", null), // 44 m, sin lote
  ]);
  // Si el lote tiene placas, gana la más cercana del lote, aunque haya una de otro lote más cerca.
  assert.deepEqual(
    { ...placaDelPredio(indice, lon, lat, "A", 30)!, distancia_m: Math.round(placaDelPredio(indice, lon, lat, "A", 30)!.distancia_m) },
    { texto: "CL 1 # 2 - 20", como: "mismo-lote", distancia_m: 11 },
  );
  // Si el lote no tiene placas (o no se sabe), la más cercana a 30 m o menos.
  assert.equal(placaDelPredio(indice, lon, lat, "Z", 30)!.texto, "CL 1 # 2 - 10");
  assert.equal(placaDelPredio(indice, lon, lat, null, 30)!.como, "a-30-m");
  // Más allá de 30 m no hay placa: queda sin dato.
  assert.equal(placaDelPredio(indexarPlacas([placa(0.0004, "CL 1 # 2 - 50", null)]), lon, lat, null, 30), null);
  // Una placa que no es una dirección de la malla («MJ») no cuenta: se busca otra del lote o cerca.
  const conMejora = indexarPlacas([placa(0.00001, direccionDePlaca("CL 127A", "MJ 1"), "C"), placa(0.0001, "CL 127A # 7 - 10", null)]);
  assert.deepEqual({ ...placaDelPredio(conMejora, lon, lat, "C", 30)!, distancia_m: 0 }, { texto: "CL 127A # 7 - 10", como: "a-30-m", distancia_m: 0 });
  assert.ok(Math.abs(metrosCerca(lon, lat, lon, lat + 0.0004) - 44.2) < 0.1);
  // Las IPS ya no piden dirección a su servicio (la capa no responde): van con la placa de Catastro.
  assert.ok(SOLO_CATASTRO.includes("salud"));
  assert.ok(!DIRECCION_POR_CAPA.some((c) => (c.capa as string) === "salud"));
  assert.ok(TEXTO_REVISION["solo-catastro"].includes("Catastro"));
});

// ───────────────────────────── v1: los archivos de muestras/toda-bogota ─────────────────────────────

const CARPETA = join(RAIZ, CARPETA_CIUDAD_LIVIANA);

test("equipamientos.json es la versión 2: cada lugar con su subtipo, sin teléfonos ni correos", { skip: !existsSync(join(CARPETA, ARCHIVO_EQUIPAMIENTOS)) }, () => {
  const a = JSON.parse(readFileSync(join(CARPETA, ARCHIVO_EQUIPAMIENTOS), "utf8")) as ArchivoEquipamientos;
  assert.equal(a.version, 2);
  const campos = ["id", "categoria", "subtipo", "nombre", "tipo", "fuente", "lon", "lat", "edificio", "como", "manzana", "direccion_fuente", "direccion_catastro", "revision"].sort();
  const ids = new Set<number>();
  for (const e of a.equipamientos) {
    assert.deepEqual(Object.keys(e).sort(), campos, `el lugar ${e.id} trae solo los campos del contrato`);
    assert.ok((SUBTIPOS[e.categoria] as readonly string[]).includes(e.subtipo), `${e.id}: ${e.subtipo} es de ${e.categoria}`);
    if (e.categoria === "movilidad") assert.notEqual(e.como, "a-30-m", `la estación ${e.nombre} solo se pega si cae adentro`);
    assert.equal(e.como === "suelto", e.edificio === null);
    assert.ok(!ids.has(e.id));
    ids.add(e.id);
  }
  const texto = readFileSync(join(CARPETA, ARCHIVO_EQUIPAMIENTOS), "utf8");
  assert.ok(!/@[a-z0-9-]+\.[a-z]/i.test(texto), "ningún correo");
  assert.ok(!/(tel[eé]fono|celular|CAITELEFON|CAICELECTR|CAICONTACT)/i.test(texto), "ningún teléfono");
  // Los de `servicios.json` (v1.3) no salen de la copia de la ciudad: se prueban en en-vivo-visor.test.ts.
  for (const s of Object.values(SUBTIPOS).flat().filter((s) => !["urgencias", "vacunacion", "wifi"].includes(s))) assert.ok(a.equipamientos.some((e) => e.subtipo === s), `hay al menos un lugar «${s}»`);
  for (const f of a.fuentes) assert.ok(f.licencia.length > 0 && f.bajada.length === 10, f.id);
});

test("v1.4: las IPS llevan la dirección de la placa de Catastro de su predio", { skip: !existsSync(join(CARPETA, ARCHIVO_EQUIPAMIENTOS)) }, () => {
  const a = JSON.parse(readFileSync(join(CARPETA, ARCHIVO_EQUIPAMIENTOS), "utf8")) as ArchivoEquipamientos;
  const ips = a.equipamientos.filter((e) => e.fuente === "sds-ips-salud");
  assert.equal(ips.length, 3059, "las 3.059 IPS de la copia del 23 de noviembre de 2026");
  for (const e of ips) {
    assert.equal(e.subtipo, "ips");
    assert.equal(e.direccion_fuente, null, `${e.id}: la fuente no publica dirección`);
    assert.ok(e.revision === "solo-catastro" || e.revision === "sin-dato", `${e.id}: ${e.revision}`);
    assert.equal(e.revision === "solo-catastro", typeof e.direccion_catastro === "string" && e.direccion_catastro.trim() !== "", `${e.id}: con dirección si y solo si es solo-catastro`);
    if (e.direccion_catastro) assert.ok(variantesDeDireccion(e.direccion_catastro).length > 0, `${e.id}: ${e.direccion_catastro} se lee como una dirección de la malla`);
  }
  const conDireccion = ips.filter((e) => e.revision === "solo-catastro").length;
  assert.ok(conDireccion >= 2900, `${conDireccion} IPS con dirección de Catastro`);
  // Solo las capas sin dirección en su fuente llevan «solo-catastro».
  for (const e of a.equipamientos) if (e.fuente !== "sds-ips-salud") assert.notEqual(e.revision, "solo-catastro", `${e.id} (${e.fuente})`);
  assert.ok(a.fuentes.some((f) => f.id === "catastro-placa-domiciliaria"), "las placas están entre las fuentes del archivo");
});

test("los tres PMTiles son los que describe resumen.json (rehacer las direcciones no los toca)", { skip: !existsSync(join(CARPETA, "resumen.json")) }, () => {
  const resumen = JSON.parse(readFileSync(join(CARPETA, "resumen.json"), "utf8")) as Record<"teselas" | "verde" | "capas", { archivo?: string; sha256: string }>;
  for (const [parte, archivo] of [["teselas", "bogota.pmtiles"], ["verde", ARCHIVO_VERDE], ["capas", ARCHIVO_CAPAS]] as const) {
    if (!existsSync(join(CARPETA, archivo))) continue;
    const huella = createHash("sha256").update(readFileSync(join(CARPETA, archivo))).digest("hex");
    assert.equal(huella, resumen[parte].sha256, `${archivo} tiene la huella que dice resumen.json`);
  }
});

/** Las ids de `fuentes` en los metadatos de un PMTiles, comprobando su forma (la de `ArchivoEquipamientos.fuentes`) y que cada una tenga ficha. */
async function idsDeFuentes(md: { fuentes?: unknown }): Promise<string[]> {
  assert.ok(Array.isArray(md.fuentes) && md.fuentes.length > 0, "los metadatos traen fuentes");
  const catalogo = new Set((await cargarCatalogo()).fuentes.map((f) => f.id));
  return (md.fuentes as ArchivoEquipamientos["fuentes"]).map((f) => {
    assert.deepEqual(Object.keys(f).sort(), ["bajada", "id", "licencia", "nombre", "url"]);
    assert.match(f.bajada, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(f.licencia.length > 0 && f.nombre.length > 0 && /^https:\/\//.test(f.url), f.id);
    assert.ok(catalogo.has(f.id), `${f.id} tiene ficha en el catálogo`);
    return f.id;
  });
}

test("verde.pmtiles está bajo el tope y se lee con la librería pmtiles, con sus cuatro capas", { skip: !existsSync(join(CARPETA, ARCHIVO_VERDE)) }, async () => {
  const bytes = new Uint8Array(readFileSync(join(CARPETA, ARCHIVO_VERDE)));
  assert.ok(bytes.length / 1024 / 1024 <= TOPE_TESELAS_MB, `pesa ${(bytes.length / 1024 / 1024).toFixed(1)} MiB`);
  const p = new PMTiles(new FuenteEnMemoria(bytes));
  const h = await p.getHeader();
  assert.equal(h.specVersion, 3);
  assert.equal(h.minZoom, 11, "los parques y la estructura ecológica, desde el 11");
  assert.equal(h.maxZoom, 15);
  const md = (await p.getMetadata()) as { vector_layers: { id: string; minzoom: number; maxzoom: number }[]; fuentes?: unknown };
  const capas = Object.fromEntries(md.vector_layers.map((l) => [l.id, l]));
  assert.deepEqual(Object.keys(capas).sort(), [CAPA_AGUA, CAPA_ARBOLES, CAPA_ESTRUCTURA, CAPA_PARQUES].sort());
  assert.deepEqual((await idsDeFuentes(md)).sort(), ["eaab-cuerpos-de-agua", "idrd-parques", "jbb-arbolado-urbano", "sdp-estructura-ecologica-principal"]);
  assert.ok(capas[CAPA_ARBOLES]!.minzoom <= 15, "los árboles están desde el nivel con que abre el visor");
  // En el Centro, donde abre el visor (nivel 15), hay árboles con altura y parques.
  const z = 15;
  const [x, y] = aMercator(-74.0762, 4.5975);
  const r = await p.getZxy(z, Math.floor(x * 2 ** z), Math.floor(y * 2 ** z));
  assert.ok(r, "hay tesela en el Centro");
  const vt = new VectorTile(new Pbf(new Uint8Array(r.data)));
  const arboles = vt.layers[CAPA_ARBOLES];
  assert.ok(arboles && arboles.length > 100, "con árboles");
  assert.equal(arboles.feature(0).type, 1);
  assert.ok(vt.layers[CAPA_PARQUES] && vt.layers[CAPA_PARQUES].length > 0, "con parques");
  const resumen = JSON.parse(readFileSync(join(CARPETA, "resumen.json"), "utf8")) as { verde: { bytes: number; arboles: { total: number }; agua: { total: number; con_tipo: number }; niveles: { z: number; arboles: number }[] } };
  assert.equal(resumen.verde.bytes, bytes.length, "el resumen habla de este archivo");
  assert.equal(resumen.verde.niveles.find((n) => n.z === 15)!.arboles, resumen.verde.arboles.total, "en el 15 están todos los árboles");
  assert.ok(resumen.verde.agua.total > 600, "los cuerpos de agua del Acueducto");
  assert.equal(resumen.verde.agua.con_tipo, 0, "sin la tabla de códigos, el agua no lleva tipo");
  // El humedal Juan Amarillo (Tibabuya), en el nivel 14: el agua está con su nombre.
  const [ax, ay] = aMercator(-74.0955, 4.7285);
  const ra = await p.getZxy(14, Math.floor(ax * 2 ** 14), Math.floor(ay * 2 ** 14));
  assert.ok(ra, "hay tesela en el humedal");
  const agua = new VectorTile(new Pbf(new Uint8Array(ra.data))).layers[CAPA_AGUA];
  assert.ok(agua && agua.length > 0, "con agua");
  assert.equal(agua.feature(0).type, 3);
  assert.ok(typeof agua.feature(0).properties.n === "string" && !("t" in agua.feature(0).properties));
});

test("capas.pmtiles: las cuatro amenazas con su categoría y el metro como línea, bajo el tope", { skip: !existsSync(join(CARPETA, ARCHIVO_CAPAS)) }, async () => {
  const bytes = new Uint8Array(readFileSync(join(CARPETA, ARCHIVO_CAPAS)));
  assert.ok(bytes.length / 1024 / 1024 <= TOPE_TESELAS_MB, `pesa ${(bytes.length / 1024 / 1024).toFixed(1)} MiB`);
  const p = new PMTiles(new FuenteEnMemoria(bytes));
  const h = await p.getHeader();
  assert.equal(h.specVersion, 3);
  assert.equal(h.minZoom, 11);
  assert.equal(h.maxZoom, 15);
  const md = (await p.getMetadata()) as { vector_layers: { id: string; fields: Record<string, string> }[]; fuentes?: unknown };
  const nombres = [...Object.values(CAPA_AMENAZA), CAPA_METRO].sort();
  assert.deepEqual(md.vector_layers.map((l) => l.id).sort(), nombres);
  assert.deepEqual((await idsDeFuentes(md)).sort(), [
    "metro-linea1-trazado",
    "pot-amenaza-incendio-forestal-urbano",
    "pot-amenaza-inundacion-desbordamiento",
    "pot-amenaza-inundacion-rompimiento-jarillon",
    "pot-amenaza-movimiento-masa-urbano",
  ]);
  // Todas las teselas del nivel 11: cada capa aparece, cada zona trae g de 1 a 3 y el metro es una línea con nombre.
  const vistas = new Set<string>();
  const categorias = new Set<number>();
  const [x0, y1] = aMercator(h.minLon, h.minLat);
  const [x1, y0] = aMercator(h.maxLon, h.maxLat);
  for (let tx = Math.floor(x0 * 2 ** 11); tx <= Math.floor(x1 * 2 ** 11); tx++)
    for (let ty = Math.floor(y0 * 2 ** 11); ty <= Math.floor(y1 * 2 ** 11); ty++) {
      const r = await p.getZxy(11, tx, ty);
      if (!r) continue;
      const vt = new VectorTile(new Pbf(new Uint8Array(r.data)));
      for (const [nombre, capa] of Object.entries(vt.layers)) {
        assert.ok(nombres.includes(nombre), nombre);
        vistas.add(nombre);
        for (let i = 0; i < capa.length; i++) {
          const f = capa.feature(i);
          if (nombre === CAPA_METRO) {
            assert.equal(f.type, 2, "el metro es una línea");
            assert.equal(typeof f.properties.n, "string");
          } else {
            assert.equal(f.type, 3);
            assert.deepEqual(Object.keys(f.properties), ["g"]);
            assert.ok([1, 2, 3].includes(f.properties.g as number), `${nombre}: g = ${f.properties.g}`);
            categorias.add(f.properties.g as number);
          }
        }
      }
    }
  assert.deepEqual([...vistas].sort(), nombres, "todas las capas tienen algo");
  assert.deepEqual([...categorias].sort(), [1, 2, 3]);
  const resumen = JSON.parse(readFileSync(join(CARPETA, "resumen.json"), "utf8")) as { capas: { bytes: number; amenazas: Record<string, { fuera: number; valores_fuera: Record<string, number> }> } };
  assert.equal(resumen.capas.bytes, bytes.length, "el resumen habla de este archivo");
  for (const [id, a] of Object.entries(resumen.capas.amenazas)) for (const v of Object.keys(a.valores_fuera)) assert.equal(categoriaAmenaza(v), null, `${id}: ${v} quedó fuera por no ser 1, 2 o 3`);
});

test("bogota.pmtiles: toda construcción en una manzana lleva su código, el mismo de sus lugares", { skip: !existsSync(join(CARPETA, "bogota.pmtiles")) || !existsSync(join(CARPETA, ARCHIVO_EQUIPAMIENTOS)) }, async () => {
  const bytes = new Uint8Array(readFileSync(join(CARPETA, "bogota.pmtiles")));
  assert.ok(bytes.length / 1024 / 1024 <= TOPE_TESELAS_MB, `pesa ${(bytes.length / 1024 / 1024).toFixed(1)} MiB`);
  const p = new PMTiles(new FuenteEnMemoria(bytes));
  const md = (await p.getMetadata()) as { vector_layers: { id: string; fields: Record<string, string> }[] };
  assert.equal(md.vector_layers[0]!.fields.m, "String");
  // Una tesela del Centro en el nivel 15: casi todas con manzana, y la de cada construcción con lugares es la de esos lugares.
  const z = 15;
  const [x, y] = aMercator(-74.0762, 4.5975);
  const r = await p.getZxy(z, Math.floor(x * 2 ** z), Math.floor(y * 2 ** z));
  assert.ok(r);
  const capa = new VectorTile(new Pbf(new Uint8Array(r.data))).layers.construcciones!;
  const porEdificio = new Map<number, unknown>();
  let conManzana = 0;
  for (let i = 0; i < capa.length; i++) {
    const f = capa.feature(i).properties;
    if (f.m !== undefined) {
      assert.match(String(f.m), /^\d{9}$/, "el código de la manzana: sector y manzana, 9 dígitos");
      conManzana += 1;
    }
    if (typeof f.e === "number") porEdificio.set(f.e, f.m);
  }
  assert.ok(conManzana / capa.length > 0.95, `${conManzana} de ${capa.length} con manzana`);
  const a = JSON.parse(readFileSync(join(CARPETA, ARCHIVO_EQUIPAMIENTOS), "utf8")) as ArchivoEquipamientos;
  let revisados = 0;
  for (const e of a.equipamientos)
    if (e.edificio !== null && porEdificio.has(e.edificio)) {
      assert.equal(porEdificio.get(e.edificio), e.manzana ?? undefined, `${e.nombre}: la manzana del lugar es la de su construcción`);
      revisados += 1;
    }
  assert.ok(revisados > 0, "hay lugares en la tesela del Centro");
});

test("bogota.pmtiles (v1.1): el estrato de 0 a 6 y las amenazas altas en bits, con sus fuentes", { skip: !existsSync(join(CARPETA, "bogota.pmtiles")) }, async () => {
  const bytes = new Uint8Array(readFileSync(join(CARPETA, "bogota.pmtiles")));
  const p = new PMTiles(new FuenteEnMemoria(bytes));
  const md = (await p.getMetadata()) as { vector_layers: { id: string; fields: Record<string, string> }[]; fuentes?: unknown };
  assert.equal(md.vector_layers[0]!.fields.s, "Number");
  assert.equal(md.vector_layers[0]!.fields.x, "Number");
  const ids = await idsDeFuentes(md);
  for (const id of [
    "catastro-construccion",
    "catastro-predios",
    "catastro-manzana",
    "sdp-estratificacion-manzana",
    "pot-amenaza-inundacion-desbordamiento",
    "pot-amenaza-inundacion-rompimiento-jarillon",
    "pot-amenaza-movimiento-masa-urbano",
    "pot-amenaza-incendio-forestal-urbano",
    ...CAPAS_EQUIPAMIENTO.map((c) => c.fuente),
  ])
    assert.ok(ids.includes(id), `las fuentes traen ${id}`);
  const todosLosBits = Object.values(BIT_AMENAZA).reduce((a, b) => a | b, 0);
  const revisar = (f: Record<string, unknown>) => {
    if (f.s !== undefined) assert.ok(Number.isInteger(f.s) && (f.s as number) >= 0 && (f.s as number) <= 6, `s = ${f.s}`);
    if (f.x !== undefined) assert.ok(Number.isInteger(f.x) && (f.x as number) > 0 && ((f.x as number) & ~todosLosBits) === 0, `x = ${f.x}`);
    if (f.s !== undefined) assert.notEqual(f.m, undefined, "sin manzana no hay estrato");
  };
  // En el Centro (nivel 15): casi todas con estrato.
  const z = 15;
  const [x, y] = aMercator(-74.0762, 4.5975);
  const r = await p.getZxy(z, Math.floor(x * 2 ** z), Math.floor(y * 2 ** z));
  assert.ok(r);
  const capa = new VectorTile(new Pbf(new Uint8Array(r.data))).layers.construcciones!;
  let conEstrato = 0;
  for (let i = 0; i < capa.length; i++) {
    const f = capa.feature(i).properties;
    revisar(f);
    if (f.s !== undefined) conEstrato += 1;
  }
  assert.ok(conEstrato / capa.length > 0.8, `${conEstrato} de ${capa.length} con estrato`);
  // En el nivel 11 (las construcciones grandes de toda la ciudad) aparecen todos los estratos y todas las amenazas altas.
  const h = await p.getHeader();
  const estratos = new Set<number>();
  let bits = 0;
  const [x0, y1] = aMercator(h.minLon, h.minLat);
  const [x1, y0] = aMercator(h.maxLon, h.maxLat);
  for (let tx = Math.floor(x0 * 2 ** 11); tx <= Math.floor(x1 * 2 ** 11); tx++)
    for (let ty = Math.floor(y0 * 2 ** 11); ty <= Math.floor(y1 * 2 ** 11); ty++) {
      const t = await p.getZxy(11, tx, ty);
      if (!t) continue;
      const c = new VectorTile(new Pbf(new Uint8Array(t.data))).layers.construcciones!;
      for (let i = 0; i < c.length; i++) {
        const f = c.feature(i).properties;
        revisar(f);
        if (typeof f.s === "number") estratos.add(f.s);
        if (typeof f.x === "number") bits |= f.x;
      }
    }
  assert.deepEqual([...estratos].sort(), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(bits, todosLosBits, "cada amenaza alta tiene construcciones");
  // El resumen cuadra: cada construcción casó con un estrato o se dice por qué no.
  const resumen = JSON.parse(readFileSync(join(CARPETA, "resumen.json"), "utf8")) as {
    teselas: { bytes: number; construcciones: number; estrato: { casaron: number; no_casaron: number; codigo_raro: number; sin_manzana: number; por_estrato: Record<string, number> } };
  };
  const e = resumen.teselas.estrato;
  assert.equal(resumen.teselas.bytes, bytes.length, "el resumen habla de este archivo");
  assert.equal(e.casaron + e.no_casaron + e.codigo_raro + e.sin_manzana, resumen.teselas.construcciones);
  assert.equal(Object.values(e.por_estrato).reduce((a, b) => a + b, 0), e.casaron);
});
