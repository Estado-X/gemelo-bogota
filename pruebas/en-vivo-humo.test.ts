import { strict as assert } from "node:assert";
import { join } from "node:path";
import { test } from "node:test";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { RAIZ } from "../src/datos";
import { CENTRO, dentro } from "../src/zona";

/*
 * Prueba de humo contra el feed real de TransMilenio: le pregunta a «Pregúntale a Bogotá» por los buses
 * del Centro, como lo haría un asistente de IA. Hace una sola consulta a la fuente y no guarda nada.
 *
 * Se salta por defecto, para no pedirle el feed a TransMilenio en cada revisión ni fallar sin internet.
 * Para correrla:  GEMELO_HUMO=1 node node_modules/tsx/dist/cli.mjs --test pruebas/en-vivo-humo.test.ts
 * En PowerShell:  $env:GEMELO_HUMO=1; node node_modules/tsx/dist/cli.mjs --test pruebas/en-vivo-humo.test.ts
 */
const activa = process.env.GEMELO_HUMO === "1";

test(
  "buses_en_vivo responde con el feed real del Centro",
  { skip: activa ? false : "prueba de humo contra el feed real: córrela con GEMELO_HUMO=1", timeout: 30_000 },
  async (t) => {
    const cliente = new Client({ name: "humo-del-gemelo", version: "0.0.1" });
    await cliente.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [join(RAIZ, "node_modules", "tsx", "dist", "cli.mjs"), join(RAIZ, "mcp", "servidor.ts")],
        cwd: RAIZ,
      }),
    );
    try {
      const r = await cliente.callTool({ name: "buses_en_vivo", arguments: {} });
      const bloque = (r.content as { type: string; text?: string }[])[0];
      const cuerpo = JSON.parse(bloque?.text ?? "null") as {
        en_vivo: number;
        con_reporte_viejo: number;
        hora_del_feed: string | null;
        frescura: { estado: string; texto: string };
        buses: { lat: number; lon: number; reporte: string }[];
        procedencia: string;
      };
      assert.notEqual(r.isError, true, JSON.stringify(cuerpo));
      t.diagnostic(`Centro: ${cuerpo.en_vivo} buses en vivo y ${cuerpo.con_reporte_viejo} con reporte viejo`);
      t.diagnostic(`Hora del feed: ${cuerpo.hora_del_feed} · ${cuerpo.frescura.texto}`);
      t.diagnostic(`Procedencia: ${cuerpo.procedencia}`);

      assert.ok(["en-vivo", "atrasado"].includes(cuerpo.frescura.estado));
      assert.match(cuerpo.hora_del_feed ?? "", /-05:00$/);
      assert.match(cuerpo.procedencia, /TRANSMILENIO/);
      for (const bus of cuerpo.buses) {
        assert.ok(dentro(CENTRO.caja, bus.lon, bus.lat), "cada bus devuelto está dentro del Centro");
        assert.match(bus.reporte, /-05:00$/);
      }
    } finally {
      await cliente.close();
    }
  },
);
