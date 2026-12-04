import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { inflateSync, deflateSync } from "node:zlib";

import { RAIZ } from "../src/datos";
import { equipamientoPropio, esCentroComercial, tipoDeIpsPorNombre } from "../src/edificios";
import { codificarAltura, decodificarAltura, pngRgb, rellenarHuecos, suavizarBorde } from "../src/relieve";

test("la altura se codifica en el color y se lee de vuelta, al decímetro", () => {
  for (const h of [0, 606.9, -7, 1116]) {
    const [r, g, b] = codificarAltura(h);
    assert.ok(Math.abs(decodificarAltura(r, g, b) - h) < 0.051, `${h}`);
  }
  assert.equal(suavizarBorde(600, 0.5, 0.5, 0.12), 600, "en el centro del recorte, la altura entera");
  assert.equal(suavizarBorde(600, 0, 0.5, 0.12), 0, "en el borde, la sabana");
  assert.ok(suavizarBorde(600, 0.06, 0.5, 0.12) > 0 && suavizarBorde(600, 0.06, 0.5, 0.12) < 600, "en el margen, a medio camino");
});

test("donde el modelo no trae altura, se continúa la ladera vecina sin dejar huecos", () => {
  const g = new Float32Array([3000, 3100, Number.NaN, 3000, Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN]);
  assert.equal(rellenarHuecos(g, 3, 3), 6, "seis huecos rellenados");
  assert.ok([...g].every((h) => !Number.isNaN(h)), "ninguno queda sin altura");
  assert.equal(g[2], 3100, "el hueco junto a 3.100 toma ese valor");
  assert.ok([...g].every((h) => h >= 3000 && h <= 3100), "nada sale del rango de sus vecinos");
  assert.equal(rellenarHuecos(new Float32Array([Number.NaN, Number.NaN]), 2, 1), 0, "sin ningún dato, no se inventa nada");
});

test("un PNG del relieve se puede leer: firma, tamaño y píxeles", () => {
  const rgb = new Uint8Array(2 * 2 * 3).fill(7);
  const png = pngRgb(rgb, 2, 2, deflateSync);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png.readUInt32BE(16), 2, "ancho");
  assert.equal(png.readUInt32BE(20), 2, "alto");
  const idat = png.indexOf("IDAT");
  const largo = png.readUInt32BE(idat - 4);
  const filas = inflateSync(png.subarray(idat + 4, idat + 4 + largo));
  assert.equal(filas.length, (2 * 3 + 1) * 2);
  assert.equal(filas[1], 7);
});

test("el relieve del repositorio pone a Monserrate a su altura", async () => {
  const indice = JSON.parse(await readFile(join(RAIZ, "muestras", "relieve", "indice.json"), "utf8")) as { altura_de_referencia_m: number; teselas: { z: number; x: number; y: number }[] };
  // El Santuario de Monserrate, según «Nombre geográfico» de IDECA: unos 3.152 m sobre el mar.
  const [lon, lat, z] = [-74.05508, 4.60624, 13];
  const X = ((lon + 180) / 360) * 2 ** z;
  const r = (lat * Math.PI) / 180;
  const Y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
  const [x, y] = [Math.floor(X), Math.floor(Y)];
  assert.ok(indice.teselas.some((t) => t.z === z && t.x === x && t.y === y), "la tesela de Monserrate está en el índice");
  const png = await readFile(join(RAIZ, "muestras", "relieve", String(z), String(x), `${y}.png`));
  const idat = png.indexOf("IDAT");
  const filas = inflateSync(png.subarray(idat + 4, idat + 4 + png.readUInt32BE(idat - 4)));
  const [px, py] = [Math.floor((X - x) * 256), Math.floor((Y - y) * 256)];
  const i = py * (256 * 3 + 1) + 1 + px * 3;
  const sobreElMar = decodificarAltura(filas[i]!, filas[i + 1]!, filas[i + 2]!) + indice.altura_de_referencia_m;
  assert.ok(Math.abs(sobreElMar - 3152) < 40, `Monserrate a ${sobreElMar.toFixed(0)} m`);
});

test("un edificio toma el color de su equipamiento solo si su uso coincide; las IPS se leen por su nombre", () => {
  assert.equal(equipamientoPropio("educacion", "educacion"), true, "un colegio en un lote de educación");
  assert.equal(equipamientoPropio("salud", "comercio"), false, "unas ópticas en un centro comercial");
  assert.equal(equipamientoPropio("seguridad", "institucional"), true);
  assert.equal(equipamientoPropio("cultura", "culto"), true);
  assert.equal(equipamientoPropio(null, "salud"), false);
  assert.equal(tipoDeIpsPorNombre("OPTICA COLOMBIANA S.A.S"), "óptica");
  assert.equal(tipoDeIpsPorNombre("Clínica Dental del Norte"), "clínica", "el orden manda: clínica antes que odontología");
  assert.equal(tipoDeIpsPorNombre("Laboratorio Clínico Y"), "laboratorio clínico", "«clínico» no es «clínica»");
  assert.equal(tipoDeIpsPorNombre("Cooperativa para la salud oral"), "odontología");
  assert.equal(tipoDeIpsPorNombre("Floral Coral SAS"), null, "«oral» suelto no es odontología");
  assert.equal(tipoDeIpsPorNombre("INVERSIONES DAMA SALUD SAS"), null, "sin palabra clave, sin tipo");
  assert.equal(esCentroComercial("Centro Comercial Colina Campestre"), true);
  assert.equal(esCentroComercial("C.C. Unicentro"), true);
  assert.equal(esCentroComercial("Comercializadora del centro"), false);
});
