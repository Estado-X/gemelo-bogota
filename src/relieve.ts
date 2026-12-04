/**
 * Piezas puras para las teselas de relieve (`scripts/relieve.ts`): codificar una altura en un color
 * «terrain-RGB», suavizar el borde del recorte y escribir un PNG sin librerías.
 */

/** Altura en metros → [R, G, B] con la codificación de Mapbox que lee MapLibre: h = −10000 + (R·65536 + G·256 + B) · 0,1. */
export function codificarAltura(h: number): [number, number, number] {
  const v = Math.max(0, Math.min(16_777_215, Math.round((h + 10_000) * 10)));
  return [Math.floor(v / 65_536), Math.floor(v / 256) % 256, v % 256];
}

/** La altura que se lee de vuelta de un color terrain-RGB. */
export function decodificarAltura(r: number, g: number, b: number): number {
  return -10_000 + (r * 65_536 + g * 256 + b) * 0.1;
}

/**
 * Baja la altura hasta 0 cerca del borde del recorte, para que no quede un muro donde termina. `u` y `v` van
 * de 0 a 1 a lo ancho y a lo alto del recorte; `margen` es la parte de cada lado donde se suaviza (0,12 = 12 %).
 */
export function suavizarBorde(h: number, u: number, v: number, margen: number): number {
  const d = Math.min(u, v, 1 - u, 1 - v);
  if (d >= margen) return h;
  if (d <= 0) return 0;
  const t = d / margen;
  return h * (t * t * (3 - 2 * t));
}

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(datos: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of datos) c = TABLA_CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Un PNG RGB de 8 bits, sin filtro por fila; `comprimir` es `zlib.deflateSync` (se pasa para que esto siga puro). */
export function pngRgb(rgb: Uint8Array, ancho: number, alto: number, comprimir: (b: Uint8Array) => Uint8Array): Buffer {
  const filas = Buffer.alloc((ancho * 3 + 1) * alto);
  for (let y = 0; y < alto; y++) {
    filas[y * (ancho * 3 + 1)] = 0;
    filas.set(rgb.subarray(y * ancho * 3, (y + 1) * ancho * 3), y * (ancho * 3 + 1) + 1);
  }
  const bloque = (tipo: string, datos: Uint8Array) => {
    const cabeza = Buffer.alloc(8);
    cabeza.writeUInt32BE(datos.length, 0);
    cabeza.write(tipo, 4, "ascii");
    const cola = Buffer.alloc(4);
    cola.writeUInt32BE(crc32(Buffer.concat([cabeza.subarray(4), datos])), 0);
    return Buffer.concat([cabeza, datos, cola]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ancho, 0);
  ihdr.writeUInt32BE(alto, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 2; // RGB
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloque("IHDR", ihdr), bloque("IDAT", comprimir(filas)), bloque("IEND", new Uint8Array(0))]);
}

/**
 * Rellena los píxeles sin altura (NaN) con el promedio de sus vecinos que sí la tienen, de afuera hacia adentro,
 * hasta que no quede ninguno. Sirve para que el relieve no se corte en un barranco donde el modelo deja de traer
 * datos (fuera del límite de Bogotá): ahí no hay medición, solo la continuación de la ladera vecina. Devuelve
 * cuántos píxeles rellenó; cambia la grilla en su lugar.
 */
export function rellenarHuecos(alturas: Float32Array, ancho: number, alto: number): number {
  let rellenos = 0;
  let pendientes: number[] = [];
  for (let i = 0; i < alturas.length; i++) if (Number.isNaN(alturas[i]!)) pendientes.push(i);
  while (pendientes.length > 0) {
    const listos: [number, number][] = [];
    const siguen: number[] = [];
    for (const i of pendientes) {
      const x = i % ancho;
      const y = (i - x) / ancho;
      let suma = 0;
      let cuantos = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx === 0 && dy === 0) || x + dx < 0 || y + dy < 0 || x + dx >= ancho || y + dy >= alto) continue;
          const h = alturas[(y + dy) * ancho + x + dx]!;
          if (!Number.isNaN(h)) {
            suma += h;
            cuantos += 1;
          }
        }
      if (cuantos > 0) listos.push([i, suma / cuantos]);
      else siguen.push(i);
    }
    if (listos.length === 0) break; // una grilla sin ningún dato: no hay de dónde rellenar
    for (const [i, h] of listos) alturas[i] = h;
    rellenos += listos.length;
    pendientes = siguen;
  }
  return rellenos;
}
