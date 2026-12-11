import { createReadStream, realpathSync } from "node:fs";
import { cp, mkdir, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig, type Plugin } from "vite";

import { RUTA_DCAT } from "../src/catalogo/dcat";
import { ARCHIVO_AGENDA, ARCHIVO_CAPAS, ARCHIVO_EQUIPAMIENTOS, ARCHIVO_SERVICIOS, ARCHIVO_TESELAS, ARCHIVO_VERDE, CARPETA_CIUDAD_LIVIANA, CARPETA_COPIAS } from "../src/ciudad-liviana";

/**
 * El visor liviano: una sola pantalla con toda Bogotá en 3D, en gris, leída de cuatro archivos.
 *
 * Los datos vienen de una carpeta con `bogota.pmtiles`, `verde.pmtiles`, `capas.pmtiles` (v1.1) y `equipamientos.json` (el contrato de
 * `src/ciudad-liviana.ts`). Por defecto es `muestras/toda-bogota/` del repositorio; otra carpeta se
 * elige con la variable de entorno `GEMELO_LIVIANO_DATOS` (una ruta absoluta o relativa a la raíz):
 *
 *   GEMELO_LIVIANO_DATOS=C:/otra/carpeta npm run visor
 *
 * El relieve de los cerros sale de `muestras/relieve/`.
 *
 * El servidor de Vite sirve esos archivos en `/datos/` y `/relieve/`, y responde a pedidos por rangos
 * (`Range: bytes=…`), que es como se lee un PMTiles: solo los pedazos que hacen falta, nunca el archivo
 * entero. Al construir (`npm run visor:construir`) los copia a `visor/dist/`, que queda listo
 * para cualquier servidor estático que acepte rangos. Solo se leen; nunca se escriben.
 */
const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const DATOS = resolve(RAIZ, process.env["GEMELO_LIVIANO_DATOS"]?.trim() || CARPETA_CIUDAD_LIVIANA);
const RELIEVE = join(RAIZ, "muestras", "relieve");

const PERMITIDO_DATOS = new Set([`/${ARCHIVO_TESELAS}`, `/${ARCHIVO_VERDE}`, `/${ARCHIVO_CAPAS}`, `/${ARCHIVO_EQUIPAMIENTOS}`, `/${ARCHIVO_SERVICIOS}`]);
/** v1.3: la copia diaria de la agenda, servida en `/copias/` (los cortes de agua están en pausa). */
const COPIAS = join(RAIZ, CARPETA_COPIAS);
const PERMITIDO_COPIAS = new Set([`/${ARCHIVO_AGENDA}`]);
const PERMITIDO_RELIEVE = /^\/(indice\.json|\d{1,2}\/\d{1,7}\/\d{1,7}\.png)$/;

const TIPOS: Record<string, string> = {
  ".pmtiles": "application/vnd.pmtiles",
  ".json": "application/json; charset=utf-8",
  ".jsonld": "application/ld+json; charset=utf-8",
  ".png": "image/png",
};

/** Sirve un archivo con soporte de rangos: 200 entero, 206 con el pedazo pedido o 416 si el rango no cabe. */
function servirArchivo(archivo: string, req: IncomingMessage, res: ServerResponse): void {
  stat(archivo).then(
    (s) => {
      const tipo = TIPOS[archivo.slice(archivo.lastIndexOf("."))] ?? "application/octet-stream";
      res.setHeader("Content-Type", tipo);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Last-Modified", s.mtime.toUTCString());
      const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
      let inicio = 0;
      let fin = s.size - 1;
      if (rango && (rango[1] || rango[2])) {
        if (rango[1]) {
          inicio = Number(rango[1]);
          if (rango[2]) fin = Math.min(Number(rango[2]), s.size - 1);
        } else {
          inicio = Math.max(0, s.size - Number(rango[2]));
        }
        if (inicio > fin || inicio >= s.size) {
          res.statusCode = 416;
          res.setHeader("Content-Range", `bytes */${s.size}`);
          res.end();
          return;
        }
        res.statusCode = 206;
        res.setHeader("Content-Range", `bytes ${inicio}-${fin}/${s.size}`);
      }
      res.setHeader("Content-Length", String(fin - inicio + 1));
      if (req.method === "HEAD") return void res.end();
      createReadStream(archivo, { start: inicio, end: fin }).pipe(res);
    },
    () => {
      res.statusCode = 404;
      res.end();
    },
  );
}

function servirDesde(carpeta: string, permitido: (ruta: string) => boolean) {
  return (req: IncomingMessage, res: ServerResponse, siguiente: () => void): void => {
    if (req.method !== "GET" && req.method !== "HEAD") return siguiente();
    const ruta = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
    if (!permitido(ruta)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    servirArchivo(join(carpeta, ...ruta.slice(1).split("/")), req, res);
  };
}

const datosDeLaCiudad: Plugin = {
  name: "gemelo-ciudad-liviana",
  configureServer(servidor) {
    servidor.middlewares.use("/datos", servirDesde(DATOS, (r) => PERMITIDO_DATOS.has(r)));
    servidor.middlewares.use("/relieve", servirDesde(RELIEVE, (r) => PERMITIDO_RELIEVE.test(r)));
    servidor.middlewares.use("/copias", servirDesde(COPIAS, (r) => PERMITIDO_COPIAS.has(r)));
    servidor.middlewares.use(`/${dirname(RUTA_DCAT)}`, servirDesde(join(RAIZ, dirname(RUTA_DCAT)), (r) => r === `/${basename(RUTA_DCAT)}`));
    servidor.config.logger.info(`  Datos de la ciudad liviana: ${DATOS}`);
  },
  // Al construir, los datos y el relieve van al lado del visor, para servirse juntos.
  async writeBundle(opciones) {
    const salida = opciones.dir ?? join(RAIZ, "visor", "dist");
    await mkdir(join(salida, "datos"), { recursive: true });
    for (const archivo of [ARCHIVO_TESELAS, ARCHIVO_VERDE, ARCHIVO_CAPAS, ARCHIVO_EQUIPAMIENTOS, ARCHIVO_SERVICIOS]) {
      try {
        await cp(join(DATOS, archivo), join(salida, "datos", archivo));
      } catch {
        this.warn(`No está ${join(DATOS, archivo)}: el visor construido abrirá sin ese archivo y lo dirá en pantalla.`);
      }
    }
    await cp(RELIEVE, join(salida, "relieve"), { recursive: true });
    await mkdir(join(salida, "copias"), { recursive: true });
    for (const archivo of PERMITIDO_COPIAS) {
      try {
        await cp(join(COPIAS, archivo), join(salida, "copias", archivo));
      } catch {
        this.warn(`No está ${join(COPIAS, archivo)}: el visor construido abrirá sin esa copia.`);
      }
    }
    // El catálogo en DCAT-AP (npm run dcat) se publica en la misma ruta que tiene en el repositorio.
    await mkdir(join(salida, dirname(RUTA_DCAT)), { recursive: true });
    await cp(join(RAIZ, RUTA_DCAT), join(salida, RUTA_DCAT));
  },
};

export default defineConfig({
  // Rutas relativas: el visor construido funciona en cualquier carpeta de cualquier servidor.
  base: "./",
  appType: "mpa",
  publicDir: false,
  plugins: [datosDeLaCiudad],
  // node_modules puede ser un enlace a otra carpeta (en los worktrees lo es): también se deja leer.
  server: { host: "127.0.0.1", fs: { allow: [RAIZ, realpathSync(join(RAIZ, "node_modules"))] } },
  preview: { host: "127.0.0.1" },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2023",
    // MapLibre llega aparte con import() y pesa algo más de 1 MB por sí solo.
    chunkSizeWarningLimit: 1200,
  },
});
