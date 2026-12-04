import { strict as assert } from "node:assert";
import { test } from "node:test";

import type { Fuente } from "../src/catalogo/esquema";
import { horaDeBogota, informe, leerInformeAnterior, medir, sondaDe, veredicto, type Medicion } from "../src/vigilancia";

function ficha(id: string, url: string, estado: Fuente["verificacion"]["estado"] = "responde", tipo: Fuente["acceso"]["tipo"] = "servicio-mapa"): Fuente {
  return {
    id,
    nombre: `Fuente ${id}`,
    entidad: "Entidad de prueba",
    dominio: "movilidad",
    sistema: "movilidad",
    descripcion: "Una fuente para probar la vigilancia.",
    url_ficha: "https://ejemplo.gov.co/ficha",
    acceso: { tipo, url, formatos: ["json"] },
    licencia: { nombre: "Creative Commons Atribución 4.0", url: null, verificada: true },
    actualizacion: { frecuencia: "irregular", ultima: null, nota: "" },
    geometria: "punto",
    muestra_centro: null,
    verificacion: { fecha: "2026-11-22", estado, como: "Prueba." },
    limites: [],
  };
}

const sinEspera = async () => undefined;

/** Un fetch de mentira que responde lo que se le diga, en orden. */
function falso(respuestas: Array<Response | Error>): { fetchFn: typeof fetch; llamadas: Array<{ url: string; metodo: string }> } {
  const llamadas: Array<{ url: string; metodo: string }> = [];
  let i = 0;
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    llamadas.push({ url: String(url), metodo: init?.method ?? "GET" });
    const siguiente = respuestas[Math.min(i++, respuestas.length - 1)];
    if (siguiente instanceof Error) throw siguiente;
    return siguiente as Response;
  }) as typeof fetch;
  return { fetchFn, llamadas };
}

test("un servicio de mapas se vigila con su ficha JSON y una descarga, con sus encabezados", () => {
  const mapa = sondaDe(ficha("a", "https://servidor.gov.co/arcgis/rest/services/Cosa/MapServer/18"));
  assert.deepEqual(mapa, { tipo: "arcgis", url: "https://servidor.gov.co/arcgis/rest/services/Cosa/MapServer/18?f=json" });
  const raster = sondaDe(ficha("b", "https://servidor.gov.co/image/rest/services/Imagenes/mdt/ImageServer"));
  assert.equal(raster.tipo, "arcgis");
  const descarga = sondaDe(ficha("c", "https://gtfs.ejemplo.gov.co/GTFS.zip", "responde", "descarga"));
  assert.deepEqual(descarga, { tipo: "http", url: "https://gtfs.ejemplo.gov.co/GTFS.zip" });
});

test("a una API de datos.gov.co se le pide una sola fila, no mil", () => {
  const sonda = sondaDe(ficha("d", "https://www.datos.gov.co/resource/g4t8-zkc3.json", "responde", "api"));
  assert.equal(sonda.url, "https://www.datos.gov.co/resource/g4t8-zkc3.json?$limit=1");
});

test("una ficha JSON de ArcGIS sin error cuenta como que responde", async () => {
  const { fetchFn, llamadas } = falso([new Response(JSON.stringify({ name: "Cicloruta", type: "Feature Layer" }), { status: 200 })]);
  const m = await medir(ficha("a", "https://s.gov.co/arcgis/rest/services/X/MapServer/1"), { fetchFn, dormir: sinEspera });
  assert.equal(m.responde, true);
  assert.equal(m.http, 200);
  assert.equal(llamadas.length, 1);
  assert.match(llamadas[0]?.url ?? "", /\?f=json$/);
});

test("ArcGIS contesta 200 con un error dentro: eso no es responder", async () => {
  const cuerpo = JSON.stringify({ error: { code: 500, message: "Service POT555/AMENAZAS_Y_RIESGOS/MapServer not started" } });
  const { fetchFn } = falso([new Response(cuerpo, { status: 200 })]);
  const m = await medir(ficha("a", "https://s.gov.co/arcgis/rest/services/X/MapServer/1"), { fetchFn, dormir: sinEspera, reintentos: 0 });
  assert.equal(m.responde, false);
  assert.match(m.nota, /error 500/);
});

test("si falla, se reintenta una vez antes de darla por caída", async () => {
  const { fetchFn, llamadas } = falso([new Error("se cayó"), new Response(JSON.stringify({ name: "x" }), { status: 200 })]);
  const m = await medir(ficha("a", "https://s.gov.co/arcgis/rest/services/X/MapServer/1"), { fetchFn, dormir: sinEspera });
  assert.equal(m.responde, true);
  assert.equal(llamadas.length, 2);
});

test("una conexión fallida se dice sin inventar un código HTTP", async () => {
  const { fetchFn } = falso([new TypeError("fetch failed")]);
  const m = await medir(ficha("a", "http://iboca.ejemplo.gov.co:8080/geoserver/ows", "responde", "api"), { fetchFn, dormir: sinEspera, reintentos: 0 });
  assert.equal(m.responde, false);
  assert.equal(m.http, null);
  assert.equal(m.ms, null);
  assert.match(m.nota, /No se pudo conectar/);
});

test("una descarga que no acepta HEAD se prueba con un solo byte", async () => {
  const { fetchFn, llamadas } = falso([new Response(null, { status: 405 }), new Response("x", { status: 206 })]);
  const m = await medir(ficha("a", "https://s.gov.co/archivo.zip", "responde", "descarga"), { fetchFn, dormir: sinEspera, reintentos: 0 });
  assert.equal(m.responde, true);
  assert.deepEqual(
    llamadas.map((l) => l.metodo),
    ["HEAD", "GET"],
  );
});

function medicion(id: string, responde: boolean): Medicion {
  return { id, nombre: `Fuente ${id}`, url: "https://s.gov.co", tipo: "http", responde, http: responde ? 200 : null, ms: responde ? 120 : null, nota: responde ? "ok" : "No se pudo conectar con el servidor." };
}

test("falla la vigilancia si una fuente que respondía dejó de hacerlo", () => {
  const fuentes = [ficha("a", "https://s/a"), ficha("b", "https://s/b", "no-responde"), ficha("c", "https://s/c")];
  const v = veredicto([medicion("a", false), medicion("b", true), medicion("c", true)], fuentes, new Map());
  assert.deepEqual(v.cayeron.map((m) => m.id), ["a"]);
  assert.deepEqual(v.volvieron.map((m) => m.id), ["b"]);
  assert.equal(v.siguenCaidas.length, 0);
});

test("una fuente que ya estaba caída en su ficha no hace fallar la vigilancia", () => {
  const fuentes = [ficha("b", "https://s/b", "no-responde")];
  const v = veredicto([medicion("b", false)], fuentes, new Map());
  assert.equal(v.cayeron.length, 0);
  assert.deepEqual(v.siguenCaidas.map((m) => m.id), ["b"]);
});

test("el informe anterior pesa más que la ficha: lo que respondía la semana pasada y hoy no, cae", () => {
  const fuentes = [ficha("a", "https://s/a", "sin-verificar")];
  const v = veredicto([medicion("a", false)], fuentes, new Map([["a", true]]));
  assert.deepEqual(v.cayeron.map((m) => m.id), ["a"]);
});

test("el informe se puede leer de nuevo para la vigilancia de la semana siguiente", () => {
  const fuentes = [ficha("a", "https://s/a"), ficha("b", "https://s/b")];
  const ahora = new Date("2026-11-23T14:00:00Z");
  const texto = informe({ ahora, mediciones: [medicion("a", true), medicion("b", false)], fuentes, anterior: new Map(), limiteMs: 20_000, pausaMs: 1_000 });
  assert.match(texto, /^# Vigilancia de las fuentes/);
  assert.match(texto, /\*\*2 fuentes\*\* · 1 responden · 1 no responden · 1 dejaron de responder/);
  assert.match(texto, /2026-11-23 09:00/);
  const leido = leerInformeAnterior(texto);
  assert.equal(leido.get("a"), true);
  assert.equal(leido.get("b"), false);
});

test("la hora se dice en Bogotá, cinco horas antes que UTC", () => {
  assert.equal(horaDeBogota(new Date("2026-11-22T23:15:00Z")), "2026-11-22 18:15");
});
