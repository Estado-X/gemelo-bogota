import { strict as assert } from "node:assert";
import { test } from "node:test";

import type { Fuente } from "../src/catalogo/esquema";
import { buscarFuentes, elementosEnZona, resumirCapa } from "../src/consultas";
import type { FeatureCollection } from "../src/geometria";
import type { CapaMuestra } from "../src/muestras/esquema";
import { cajaValida, CENTRO, dentro, seCruzan } from "../src/zona";

/** Una fuente de prueba: los datos son inventados a propósito y solo viven en esta prueba. */
const base: Fuente = {
  id: "prueba-construcciones",
  nombre: "Construcciones de prueba",
  entidad: "Entidad de prueba",
  dominio: "territorio",
  sistema: "suelo",
  descripcion: "Polígonos de construcciones con su número de pisos.",
  url_ficha: "https://ejemplo.test/ficha",
  acceso: { tipo: "servicio-mapa", url: "https://ejemplo.test/MapServer/0", formatos: ["geojson"] },
  licencia: { nombre: "Creative Commons Atribución 4.0", url: null, verificada: true },
  actualizacion: { frecuencia: "anual", ultima: "2026-06-01", nota: "" },
  geometria: "poligono",
  muestra_centro: null,
  verificacion: { fecha: "2026-11-22", estado: "responde", como: "Prueba" },
  limites: [],
};

test("la búsqueda no distingue tildes ni mayúsculas, y filtra por dominio", () => {
  const otra: Fuente = { ...base, id: "prueba-aire", nombre: "Calidad del aire", dominio: "ambiente", descripcion: "Estaciones de medición del aire." };
  assert.equal(buscarFuentes([base, otra], { texto: "CONSTRUCCIÓN" }).length, 1);
  assert.equal(buscarFuentes([base, otra], { texto: "construcciones pisos" }).length, 1);
  assert.equal(buscarFuentes([base, otra], { texto: "construcciones aire" }).length, 0);
  assert.equal(buscarFuentes([base, otra], { texto: "medicion" }).length, 1);
  assert.equal(buscarFuentes([base, otra], { dominio: "ambiente" })[0]?.id, "prueba-aire");
  assert.equal(buscarFuentes([base, otra], {}).length, 2);
});

const cuadrado = (lon: number, lat: number, pisos: unknown) => ({
  type: "Feature" as const,
  properties: { pisos },
  geometry: {
    type: "Polygon" as const,
    coordinates: [[[lon, lat], [lon + 0.0002, lat], [lon + 0.0002, lat + 0.0002], [lon, lat + 0.0002], [lon, lat]] as [number, number][]],
  },
});

const datos: FeatureCollection = {
  type: "FeatureCollection",
  features: [cuadrado(-74.075, 4.6, 4), cuadrado(-74.07, 4.605, "12"), cuadrado(-74.07, 4.605, null), cuadrado(-74.2, 4.7, 30)],
};

const capa: CapaMuestra = {
  id: "construcciones",
  zona: "centro",
  fuente: "prueba-construcciones",
  nombre: "Construcciones",
  archivo: "construcciones.geojson",
  geometria: "poligono",
  elementos: 4,
  bytes: 100,
  sha256: "0".repeat(64),
  consulta: "https://ejemplo.test/MapServer/0/query",
  metodo: "consulta-por-zona",
  publicado: null,
  bajada: "2026-11-22T20:00:00Z",
  licencia: "Creative Commons Atribución 4.0",
  campos: ["pisos"],
  campo_altura: "pisos",
  unidad_altura: "pisos",
  recortada: false,
};

test("solo cuenta lo que cae en la zona", () => {
  const { total, elementos } = elementosEnZona(datos, CENTRO.caja, 2);
  assert.equal(total, 3);
  assert.equal(elementos.length, 2);
});

test("el resumen de altura ignora los vacíos y lee números escritos como texto", () => {
  const r = resumirCapa(capa, datos, CENTRO.caja);
  assert.equal(r.elementos, 3);
  assert.deepEqual(r.altura, { campo: "pisos", unidad: "pisos", promedio: 8, maximo: 12, conDato: 2 });
  assert.match(r.procedencia, /No es un dato en vivo/);
});

test("un polígono grande que atraviesa la zona cuenta, aunque su centro quede afuera", () => {
  const grande: FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [[[-74.3, 4.5], [-74.07, 4.5], [-74.07, 4.6], [-74.3, 4.6], [-74.3, 4.5]]] },
      },
    ],
  };
  assert.equal(elementosEnZona(grande, CENTRO.caja, 10).total, 1);
});

test("las zonas se validan antes de usarse", () => {
  assert.equal(cajaValida([-74.08, 4.596, -74.066, 4.612]), true);
  assert.equal(cajaValida([-74.066, 4.596, -74.08, 4.612]), false);
  assert.equal(cajaValida([1, 2, 3]), false);
  assert.equal(dentro(CENTRO.caja, -74.072, 4.6), true);
  assert.equal(seCruzan(CENTRO.caja, [-75, 10, -74.9, 10.1]), false);
});
