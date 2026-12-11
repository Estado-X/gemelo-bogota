import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import {
  armarCatalogoDcat,
  FORMATOS_UE,
  formatoDeAcceso,
  licenciaDeDerivado,
  licenciaUe,
  nombreDeEntidad,
  RUTA_DCAT,
  temasDe,
  TEMAS_UE,
  textoDelCatalogo,
  URL_DCAT,
} from "../src/catalogo/dcat";
import { diaEnBogota, leerArchivosDelGemelo } from "../src/catalogo/dcat-archivos";
import { cargarCatalogo, RAIZ } from "../src/datos";

type Nodo = Record<string, unknown>;

const { fuentes } = await cargarCatalogo();
const archivos = await leerArchivosDelGemelo();
const doc = armarCatalogoDcat(fuentes, archivos) as { "@graph": Nodo[] };
const catalogo = doc["@graph"][0] as Nodo;
const conjuntos = catalogo["dcat:dataset"] as Nodo[];
const distribucion = (c: Nodo) => (c["dcat:distribution"] as Nodo[])[0] as Nodo;
const id = (x: unknown) => (x as { "@id": string })["@id"];

test("el archivo guardado está al día con las fichas y los archivos del gemelo (si falla: npm run dcat)", async () => {
  const guardado = await readFile(join(RAIZ, RUTA_DCAT), "utf8");
  assert.equal(guardado.replace(/\r\n/g, "\n"), textoDelCatalogo(doc), `${RUTA_DCAT} quedó atrás: corre npm run dcat`);
});

test("cada ficha es un conjunto de datos con lo que DCAT-AP pide", () => {
  assert.equal(conjuntos.length, fuentes.length + archivos.length);
  for (const f of fuentes) {
    const c = conjuntos.find((x) => x["@id"] === `${URL_DCAT}#fuente-${f.id}`);
    assert.ok(c, `falta ${f.id}`);
    assert.equal(c["dct:title"], f.nombre);
    assert.ok(String(c["dct:description"]).startsWith(f.descripcion));
    assert.ok(id(c["dct:publisher"]).includes("#entidad-"));
    assert.equal(id(distribucion(c)["dcat:accessURL"]), f.acceso.url);
  }
  // Cada entidad que publica está en el grafo, con su nombre.
  const entidades = new Set(doc["@graph"].filter((n) => n["@type"] === "foaf:Agent").map((n) => n["@id"]));
  for (const c of conjuntos) assert.ok(entidades.has(id(c["dct:publisher"])), `${String(c["@id"])} cita a quien no está`);
});

test("una licencia sin confirmar no se presenta como licencia: va como aviso", () => {
  for (const f of fuentes) {
    const d = distribucion(conjuntos.find((x) => x["@id"] === `${URL_DCAT}#fuente-${f.id}`) as Nodo);
    if (f.licencia.verificada) {
      assert.ok(d["dct:license"], `${f.id} tiene licencia confirmada y no la dice`);
      assert.equal(d["dct:rights"], undefined);
    } else {
      assert.equal(d["dct:license"], undefined, `${f.id} no tiene la licencia confirmada`);
      assert.ok(d["dct:rights"], `${f.id} necesita su aviso`);
    }
  }
});

test("las licencias se leen por su dirección y, si no la hay, por su nombre", () => {
  assert.equal(licenciaUe({ nombre: "x", url: "https://creativecommons.org/licenses/by-sa/4.0/", verificada: true }), "CC_BYSA_4_0");
  assert.equal(licenciaUe({ nombre: "Creative Commons Atribución 4.0", url: null, verificada: true }), "CC_BY_4_0");
  assert.equal(licenciaUe({ nombre: "Creative Commons Atribución-NoComercial-SinDerivadas 4.0", url: null, verificada: true }), "CC_BYNCND_4_0");
  assert.equal(licenciaUe({ nombre: "Creative Commons Atribución 4.0", url: null, verificada: false }), null);
  assert.equal(licenciaUe({ nombre: "Licencia propia", url: null, verificada: true }), null);
});

test("lo derivado lleva Atribución o Atribución-CompartirIgual, y nada si una fuente no está confirmada", () => {
  assert.equal(licenciaDeDerivado(["CC_BY_4_0", "CC_BY_4_0"]), "CC_BY_4_0");
  assert.equal(licenciaDeDerivado(["CC_BY_4_0", "CC_BYSA_4_0"]), "CC_BYSA_4_0");
  assert.equal(licenciaDeDerivado(["CC_BY_4_0", null]), null);
  assert.equal(licenciaDeDerivado(["CC_BY_4_0", "CC_BYNC_4_0"]), null);
  assert.equal(licenciaDeDerivado([]), null);
});

test("cada archivo del gemelo cita fuentes que están en el catálogo, y su licencia sale de ellas", () => {
  const porId = new Map(fuentes.map((f) => [f.id, f]));
  for (const a of archivos) {
    const c = conjuntos.find((x) => x["@id"] === `${URL_DCAT}#archivo-${a.id}`) as Nodo;
    assert.ok(c, `falta ${a.id}`);
    const citadas = (c["dct:source"] as unknown[]).map(id);
    assert.deepEqual(citadas, a.fuentes.map((f) => `${URL_DCAT}#fuente-${f}`));
    for (const f of a.fuentes) assert.ok(porId.has(f), `${a.ruta} sale de ${f}, que no tiene ficha`);
    const esperada = licenciaDeDerivado(a.fuentes.map((f) => licenciaUe(porId.get(f)!.licencia)));
    const d = distribucion(c);
    if (esperada) assert.ok(id(d["dct:license"]).endsWith(`/licence/${esperada}`));
    else assert.ok(d["dct:rights"], `${a.id} necesita su aviso de licencia`);
  }
  // Los que traen sedes de Educación, Seguridad o TransMilenio se comparten igual, como dice muestras/toda-bogota/LEEME.md.
  const licenciaDe = (archivo: string) => id(distribucion(conjuntos.find((x) => x["@id"] === `${URL_DCAT}#archivo-${archivo}`) as Nodo)["dct:license"]);
  assert.ok(licenciaDe("construcciones").endsWith("CC_BYSA_4_0"));
  assert.ok(licenciaDe("lugares").endsWith("CC_BYSA_4_0"));
  assert.ok(licenciaDe("verde").endsWith("CC_BY_4_0"));
});

test("la copia diaria de la agenda no fija fecha, tamaño ni huella (cambiaría cada día)", () => {
  const agenda = archivos.find((a) => a.id === "agenda-cultural");
  assert.ok(agenda);
  assert.equal(agenda.generado, null);
  assert.equal(agenda.bytes, null);
  assert.equal(agenda.sha256, null);
  assert.equal(agenda.frecuencia, "diaria");
});

test("los códigos salen de los vocabularios de la Unión Europea que reconoce el catálogo", () => {
  for (const f of fuentes) {
    assert.ok((FORMATOS_UE as readonly string[]).includes(formatoDeAcceso(f)));
    for (const t of temasDe(f)) assert.ok((TEMAS_UE as readonly string[]).includes(t));
    assert.equal(temasDe(f)[0], "REGI", "todo es de una ciudad");
  }
  assert.equal(formatoDeAcceso({ acceso: { tipo: "servicio-mapa", url: "https://x/arcgis/rest/services/a/MapServer/0", formatos: ["json"] } }), "MAP_SRVC");
  assert.equal(formatoDeAcceso({ acceso: { tipo: "tiempo-real", url: "https://x/arcgis/rest/services/a/FeatureServer/0", formatos: ["json"] } }), "REST");
  assert.equal(formatoDeAcceso({ acceso: { tipo: "api", url: "http://x/geoserver/ows?service=wfs&request=GetCapabilities", formatos: ["wfs"] } }), "WFS_SRVC");
  assert.equal(formatoDeAcceso({ acceso: { tipo: "descarga", url: "https://x/GTFS.zip", formatos: ["gtfs", "zip"] } }), "GTFS");
  assert.equal(formatoDeAcceso({ acceso: { tipo: "tiempo-real", url: "https://x/positions.pb", formatos: ["gtfs-realtime"] } }), "OCTET");
  assert.deepEqual(temasDe({ id: "sds-ips-salud", dominio: "servicios" }), ["REGI", "HEAL"]);
  assert.deepEqual(temasDe({ id: "catastro-lote", dominio: "territorio" }), ["REGI"]);
});

test("quien publica va con su nombre hasta la sigla; el nombre oficial con comas se respeta", () => {
  assert.equal(nombreDeEntidad("Secretaría Distrital de Salud (SDS), en el servidor de IDECA"), "Secretaría Distrital de Salud (SDS)");
  assert.equal(nombreDeEntidad("Secretaría Distrital de Movilidad (SDM), SIMUR"), "Secretaría Distrital de Movilidad (SDM)");
  assert.equal(nombreDeEntidad("Secretaría Distrital de Seguridad, Convivencia y Justicia (SCJ)"), "Secretaría Distrital de Seguridad, Convivencia y Justicia (SCJ)");
  assert.equal(nombreDeEntidad("Empresa Metro de Bogotá S.A."), "Empresa Metro de Bogotá S.A.");
});

test("la fecha de un archivo es la de Bogotá, no la de UTC", () => {
  assert.equal(diaEnBogota("2026-12-11T02:30:38.228Z"), "2026-12-10");
  assert.equal(diaEnBogota("2026-12-04T04:50:50.261Z"), "2026-12-03");
});
