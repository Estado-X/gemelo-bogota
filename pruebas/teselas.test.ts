import { strict as assert } from "node:assert";
import { test } from "node:test";

import { GeoJSONVT } from "@maplibre/geojson-vt";
import { fromGeojsonVt } from "@maplibre/vt-pbf";

/**
 * Las teselas de toda la ciudad (`npm run teselas`) se cortan con @maplibre/geojson-vt y se escriben con
 * @maplibre/vt-pbf. Esta prueba comprueba el contrato con el visor: una construcción entra a la tesela con
 * sus pisos, su categoría y su uso, y se lee de vuelta igual.
 */
test("una construcción entra a la tesela con sus pisos, su categoría y su uso", () => {
  // Un edificio inventado a propósito, en el Centro de Bogotá.
  const edificio = {
    type: "Feature" as const,
    properties: { CONNPISOS: 4, categoria: "salud", uso: "salud" },
    geometry: { type: "Polygon" as const, coordinates: [[[-74.0730, 4.5980], [-74.0726, 4.5980], [-74.0726, 4.5984], [-74.0730, 4.5984], [-74.0730, 4.5980]]] },
  };
  const z = 15;
  const x = Math.floor(((-74.0728 + 180) / 360) * 2 ** z);
  const r = (4.5982 * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
  const vt = new GeoJSONVT({ type: "FeatureCollection", features: [edificio] } as never, { maxZoom: 15, indexMaxZoom: 0, indexMaxPoints: 0, tolerance: 1, extent: 4096, buffer: 16 });
  const tesela = vt.getTile(z, x, y);
  assert.ok(tesela && tesela.features.length === 1, "la tesela que contiene el edificio lo trae");
  assert.deepEqual(tesela.features[0]?.tags, { CONNPISOS: 4, categoria: "salud", uso: "salud" }, "con sus pisos, su categoría y su uso");
  const bytes = Buffer.from(fromGeojsonVt({ construcciones: tesela } as never, { version: 2, extent: 4096 }));
  assert.ok(bytes.length > 20);
  // En el formato de teselas, el nombre de la capa y las claves y valores de texto van escritos tal cual.
  for (const texto of ["construcciones", "CONNPISOS", "categoria", "uso", "salud"]) assert.ok(bytes.includes(texto), `la tesela trae «${texto}»`);
  assert.equal(vt.getTile(z, x + 3, y), null, "lejos del edificio no hay tesela");
});
