/**
 * El relieve de todos los cerros que se ven desde la ciudad: los orientales de punta a punta (de Usme a Torca, con
 * su otra ladera: el Verjón y la vía a La Calera) y los del sur y el suroccidente (Usme y Ciudad Bolívar). Así la
 * vista inicial muestra Monserrate con su forma real y, al recorrer la ciudad, los cerros se leen como volumen.
 *
 *   npm run relieve      pide UN recorte al servicio oficial de terreno de IDECA (unos 2,4 MB) y arma las teselas
 *
 * Sale del modelo digital de terreno 2025 de IDECA (CC BY 4.0, ficha `ideca-modelo-digital-terreno-2025`): una
 * sola consulta `exportImage` en formato crudo (BSQ, 32 bits) de la caja de los cerros con su otra ladera, a unos 50 m
 * por píxel. Con esa grilla se arman teselas de relieve (PNG con la altura codificada en el color, el formato
 * «terrain-RGB» que lee MapLibre) en `muestras/relieve/`, con su índice y la huella de cada tesela. Pesan poco y
 * van al repositorio: el relieve se ve en cualquier computador.
 *
 * Dos decisiones, escritas también en el índice:
 *  - La altura va relativa a la sabana (2.550 m): fuera del recorte el mapa queda en 0, y así la ciudad que no
 *    tiene relieve no queda debajo de un muro de 2.550 m.
 *  - En el borde del recorte (el último 12 % de cada lado) el relieve baja suave hasta la sabana.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

import { CARPETA_CIUDAD } from "../src/ciudad/lectura";
import { cargarCatalogo, CARPETA_MUESTRAS } from "../src/datos";
import { codificarAltura, pngRgb, rellenarHuecos, suavizarBorde } from "../src/relieve";

// v0.4: de Usme a Torca y de Ciudad Bolívar a la otra ladera de los cerros orientales, con margen: así ninguna
// construcción queda flotando a la altura de la sabana detrás de una cresta, y el borde suavizado (el último 12 %)
// cae donde ya no hay ciudad que mirar. Unos 50 m por píxel, como antes (la v0.3 cubría -74.11, 4.54, -73.97, 4.72).
const CAJA = [-74.2, 4.4, -73.95, 4.88] as const;
const ANCHO = 556;
const ALTO = 1064;
const SABANA_M = 2550;
const NIVELES = [10, 11, 12, 13] as const;
const LADO = 256;

const { fuentes } = await cargarCatalogo();
const ficha = fuentes.find((f) => f.id === "ideca-modelo-digital-terreno-2025");
if (!ficha) throw new Error("Falta la ficha ideca-modelo-digital-terreno-2025 en el catálogo.");
const parametros = new URLSearchParams({
  bbox: CAJA.join(","),
  bboxSR: "4326",
  imageSR: "4326",
  size: `${ANCHO},${ALTO}`,
  format: "bsq",
  pixelType: "F32",
  interpolation: "RSP_BilinearInterpolation",
  f: "image",
});
const consulta = `${ficha.acceso.url.replace(/\/+$/, "")}/exportImage?${parametros.toString()}`;

// El recorte crudo se guarda en la copia de la ciudad: si ya está, no se vuelve a pedir.
const crudo = join(CARPETA_CIUDAD, "crudos", `relieve-${CAJA.join("_")}-${ANCHO}x${ALTO}.bsq`);
let bytes = await readFile(crudo).catch(() => null);
if (!bytes) {
  console.log("pidiendo el recorte al servicio de terreno de IDECA (una consulta)");
  const res = await fetch(consulta, { headers: { "User-Agent": "gemelo-bogota/0.0.1 (repositorio abierto de datos de Bogota)" }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`El servicio respondió ${res.status}.`);
  bytes = Buffer.from(await res.arrayBuffer());
  await mkdir(join(CARPETA_CIUDAD, "crudos"), { recursive: true });
  await writeFile(crudo, bytes);
}
// El BSQ trae las alturas (32 bits por píxel) y, al final, una máscara de un bit por píxel con los válidos.
const conMascara = ANCHO * ALTO * 4 + Math.ceil((ANCHO * ALTO) / 8);
if (bytes.length !== conMascara) throw new Error(`Llegaron ${bytes.length} bytes y se esperaban ${conMascara}: el formato no es el esperado.`);
const valido = (i: number) => ((bytes[ANCHO * ALTO * 4 + (i >> 3)]! >> (7 - (i & 7))) & 1) === 1;
const alturas = new Float32Array(ANCHO * ALTO);
for (let i = 0; i < alturas.length; i++) alturas[i] = valido(i) ? bytes.readFloatLE(i * 4) : Number.NaN;
// El modelo solo cubre Bogotá: lo que la caja toma de los municipios vecinos llega marcado como no válido.
const conDato = [...alturas].filter((h) => !Number.isNaN(h));
const validas = conDato.filter((h) => h > 1000 && h < 5000);
// La caja pasa a propósito el límite de Bogotá (para que el borde suavizado caiga fuera de la ciudad), así que buena
// parte llega sin dato: con la caja de la v0.4, el 48 %. Por debajo del 40 % la respuesta no es creíble.
if (conDato.length < alturas.length * 0.4) throw new Error("Menos del 40 % de la grilla trae altura: no se arma el relieve.");
if (validas.length < conDato.length * 0.99) throw new Error("Hay alturas que no son creíbles (fuera de 1.000 a 5.000 m): no se arma el relieve.");
const sinDato = alturas.length - conDato.length;
const rellenos = rellenarHuecos(alturas, ANCHO, ALTO);
console.log(`fuera de Bogotá, sin dato: ${sinDato} píxeles (${((100 * sinDato) / alturas.length).toFixed(1)} %), rellenados con la ladera vecina: ${rellenos}`);
const minima = validas.reduce((a, b) => Math.min(a, b), Infinity);
const maxima = validas.reduce((a, b) => Math.max(a, b), -Infinity);
console.log(`recorte: ${ANCHO} × ${ALTO} píxeles, alturas de ${minima.toFixed(0)} a ${maxima.toFixed(0)} m`);

// La altura en un punto, relativa a la sabana y con el borde suavizado; 0 fuera del recorte.
const [o, s, e, n] = CAJA;
const enPunto = (lon: number, lat: number): number => {
  const fx = ((lon - o) / (e - o)) * ANCHO - 0.5;
  const fy = ((n - lat) / (n - s)) * ALTO - 0.5;
  if (fx < 0 || fy < 0 || fx > ANCHO - 1 || fy > ALTO - 1) return 0;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(ANCHO - 1, x0 + 1);
  const y1 = Math.min(ALTO - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const v = (x: number, y: number) => {
    const h = alturas[y * ANCHO + x]!;
    return h > 1000 && h < 5000 ? h : SABANA_M;
  };
  const h = (v(x0, y0) * (1 - tx) + v(x1, y0) * tx) * (1 - ty) + (v(x0, y1) * (1 - tx) + v(x1, y1) * tx) * ty;
  return suavizarBorde(h - SABANA_M, fx / (ANCHO - 1), fy / (ALTO - 1), 0.12);
};

const columna = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const fila = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};
const lonDe = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const latDe = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

const carpeta = join(CARPETA_MUESTRAS, "relieve");
await rm(carpeta, { recursive: true, force: true });
const teselas: { z: number; x: number; y: number; bytes: number; sha256: string }[] = [];
for (const z of NIVELES)
  for (let x = columna(o, z); x <= columna(e, z); x++)
    for (let y = fila(n, z); y <= fila(s, z); y++) {
      const rgb = new Uint8Array(LADO * LADO * 3);
      for (let py = 0; py < LADO; py++)
        for (let px = 0; px < LADO; px++) {
          const lon = lonDe(x + (px + 0.5) / LADO, z);
          const lat = latDe(y + (py + 0.5) / LADO, z);
          rgb.set(codificarAltura(enPunto(lon, lat)), (py * LADO + px) * 3);
        }
      const png = pngRgb(rgb, LADO, LADO, deflateSync);
      await mkdir(join(carpeta, String(z), String(x)), { recursive: true });
      await writeFile(join(carpeta, String(z), String(x), `${y}.png`), png);
      teselas.push({ z, x, y, bytes: png.length, sha256: createHash("sha256").update(png).digest("hex") });
    }

await writeFile(
  join(carpeta, "indice.json"),
  `${JSON.stringify(
    {
      version: 1,
      generado: new Date().toISOString(),
      fuente: ficha.id,
      licencia: ficha.licencia.nombre,
      consulta,
      caja: CAJA,
      pixeles: [ANCHO, ALTO],
      codificacion: "mapbox",
      ruta: "{z}/{x}/{y}.png",
      minzoom: NIVELES[0],
      maxzoom: NIVELES.at(-1),
      altura_de_referencia_m: SABANA_M,
      alturas_m: [Math.round(minima), Math.round(maxima)],
      pixeles_sin_dato: sinDato,
      como: `Un recorte del modelo digital de terreno 2025 de IDECA (exportImage, BSQ de 32 bits, ${ANCHO} × ${ALTO} píxeles, unos 50 m por píxel) de la caja de los cerros orientales de Usme a Torca con su otra ladera (el Verjón y la vía a La Calera) y los cerros del sur y el suroccidente (Usme y Ciudad Bolívar), convertido en teselas terrain-RGB de los niveles ${NIVELES.join(", ")}. La altura va relativa a la sabana (${SABANA_M} m) y baja suave hasta 0 en el último 12 % de cada borde.`,
      limites: [
        `El relieve cubre la caja de los cerros orientales, del sur y del suroccidente (${CAJA.join(", ")}); fuera de ella todo queda plano, a la altura de la sabana.`,
        `El modelo solo cubre Bogotá: el ${((100 * sinDato) / alturas.length).toFixed(1)} % de la caja cae en los municipios vecinos y llega sin altura. Ahí se repite la de la ladera más cercana (el promedio de los vecinos, de afuera hacia adentro), solo para que el relieve no se corte en un barranco; no es una medición y en esa parte no hay construcciones de la ciudad.`,
        "El servicio guarda la altura como entero: va redondeada al metro. A unos 50 m por píxel, el relieve muestra la forma de los cerros, no los detalles de una cuadra.",
        "Las construcciones se paran sobre el relieve; en la ladera, la altura de cada una sigue siendo sus pisos × 3 m desde el suelo.",
      ],
      teselas,
    },
    null,
    1,
  )}\n`,
  "utf8",
);
console.log(`relieve: ${teselas.length} teselas, ${(teselas.reduce((a, t) => a + t.bytes, 0) / 1e6).toFixed(2)} MB en muestras/relieve/`);
