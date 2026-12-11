import { strict as assert } from "node:assert";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { RAIZ } from "../src/datos";

/** Arranca «Pregúntale a Bogotá» como lo haría un asistente de IA y le hace preguntas reales sobre la v1. */
const cliente = new Client({ name: "prueba-del-gemelo", version: "1.0.0" });

before(async () => {
  await cliente.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join(RAIZ, "node_modules", "tsx", "dist", "cli.mjs"), join(RAIZ, "mcp", "servidor.ts")],
      cwd: RAIZ,
    }),
  );
});

after(async () => {
  await cliente.close();
});

const leer = (r: Awaited<ReturnType<typeof cliente.callTool>>) => {
  const bloque = (r.content as { type: string; text?: string }[])[0];
  assert.equal(bloque?.type, "text");
  return JSON.parse(bloque?.text ?? "null") as Record<string, unknown>;
};

type Lugar = { nombre: string; bloque: string; tipo: string; manzana: string | null; revision_de_la_direccion: string; fuente: string; metros_en_linea_recta?: number };

test("expone sus ocho herramientas, todas de solo lectura", async () => {
  const { tools } = await cliente.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    "buscar_fuentes",
    "buscar_lugares",
    "buses_en_vivo",
    "describir_fuente",
    "lugares_cerca",
    "lugares_en_manzana",
    "que_hay",
    "sensores_en_vivo",
  ]);
  for (const t of tools) assert.equal(t.annotations?.readOnlyHint, true, `${t.name} debería ser de solo lectura`);
});

test("que_hay cuenta los lugares por bloque y por tipo, con sus fuentes", async () => {
  const r = leer(await cliente.callTool({ name: "que_hay", arguments: {} }));
  const bloques = r.bloques as { bloque: string; lugares: number; tipos: { tipo: string; lugares: number }[] }[];
  assert.deepEqual(bloques.map((b) => b.bloque).sort(), ["cultura", "educacion", "movilidad", "salud", "seguridad", "servicios"]);
  const suma = bloques.reduce((s, b) => s + b.lugares, 0);
  assert.equal(suma, r.lugares);
  for (const b of bloques) assert.equal(b.tipos.reduce((s, t) => s + t.lugares, 0), b.lugares, `${b.bloque}: los tipos suman el bloque`);
  assert.ok((r.fuentes as unknown[]).length >= 5);
  assert.match(r.procedencia as string, /No es un dato en vivo/);
});

test("busca colegios por nombre y dice cómo quedó su dirección", async () => {
  const r = leer(await cliente.callTool({ name: "buscar_lugares", arguments: { texto: "colegio", bloque: "educacion", limite: 5 } }));
  assert.ok((r.total as number) > 100);
  const lugares = r.lugares as Lugar[];
  assert.equal(lugares.length, 5);
  for (const l of lugares) {
    assert.equal(l.bloque, "Educación");
    assert.ok(l.revision_de_la_direccion.length > 10);
    assert.ok(l.fuente.length > 5);
  }
});

test("un tipo que no es del bloque se dice, no se inventa", async () => {
  const r = leer(await cliente.callTool({ name: "buscar_lugares", arguments: { bloque: "salud", tipo: "cai" } }));
  assert.equal(r.encontrada, false);
});

test("lugares cerca de la Plaza de Bolívar, del más cercano al más lejano", async () => {
  const r = leer(await cliente.callTool({ name: "lugares_cerca", arguments: { lon: -74.0759, lat: 4.5981, radio: 800 } }));
  const lugares = r.lugares as Lugar[];
  assert.ok(lugares.length > 0);
  for (let i = 1; i < lugares.length; i++) assert.ok(lugares[i - 1]!.metros_en_linea_recta! <= lugares[i]!.metros_en_linea_recta!);
  const fuera = leer(await cliente.callTool({ name: "lugares_cerca", arguments: { lon: -75, lat: 10 } }));
  assert.equal(fuera.encontrada, false, "un punto fuera de Bogotá se rechaza");
});

test("lo que hay en la manzana de un lugar incluye a ese lugar", async () => {
  const r = leer(await cliente.callTool({ name: "buscar_lugares", arguments: { bloque: "educacion", limite: 50 } }));
  const conManzana = (r.lugares as Lugar[]).find((l) => l.manzana);
  assert.ok(conManzana, "algún colegio tiene manzana");
  const m = leer(await cliente.callTool({ name: "lugares_en_manzana", arguments: { manzana: conManzana.manzana! } }));
  assert.ok((m.lugares as Lugar[]).some((l) => l.nombre === conManzana.nombre));
  const nada = leer(await cliente.callTool({ name: "lugares_en_manzana", arguments: { manzana: "no-existe" } }));
  assert.equal(nada.encontrada, false);
});

test("busca en el catálogo y dice qué tan fresca está cada fuente", async () => {
  const r = leer(await cliente.callTool({ name: "buscar_fuentes", arguments: {} }));
  assert.equal(typeof r.total, "number");
  for (const f of r.fuentes as { frescura: string }[]) assert.ok(f.frescura.length > 0);
});

test("una fuente que no existe se dice, no se inventa", async () => {
  const r = leer(await cliente.callTool({ name: "describir_fuente", arguments: { id: "no-existe" } }));
  assert.equal(r.encontrada, false);
});

test("una zona fuera de Bogotá se rechaza en lo que es en vivo", async () => {
  const r = await cliente.callTool({ name: "buses_en_vivo", arguments: { caja: [-75, 10, -74.9, 10.1] } });
  const texto = JSON.stringify(r);
  assert.ok(r.isError === true || /no queda en Bogot/.test(texto), texto);
});
