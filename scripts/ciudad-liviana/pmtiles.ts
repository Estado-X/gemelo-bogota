/**
 * Un escritor pequeño de archivos PMTiles v3, según la especificación:
 * https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md
 *
 * Arma todo el archivo en memoria (la ciudad liviana pesa menos de 95 MB): cabecera de 127 bytes,
 * directorio raíz, metadatos, directorios hoja (si el raíz no cabe en los primeros 16 KiB) y los datos de
 * las teselas, ordenados por su número de tesela (curva de Hilbert) y sin repetir contenidos iguales.
 * La prueba `pruebas/ciudad-liviana.test.ts` lo lee de vuelta con la librería `pmtiles`.
 */
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

/** El número de tesela de la especificación: las teselas de los niveles anteriores, más la posición en la curva de Hilbert. */
export function numeroDeTesela(z: number, x: number, y: number): number {
  if (z > 26) throw new Error("El nivel debe ser 26 o menos.");
  const n = 2 ** z;
  if (x < 0 || y < 0 || x >= n || y >= n) throw new Error(`La tesela ${z}/${x}/${y} no existe.`);
  const antes = (4 ** z - 1) / 3;
  let d = 0;
  let tx = x;
  let ty = y;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = (tx & s) > 0 ? 1 : 0;
    const ry = (ty & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        tx = s - 1 - tx;
        ty = s - 1 - ty;
      }
      [tx, ty] = [ty, tx];
    }
  }
  return antes + d;
}

export interface TeselaParaArchivo {
  z: number;
  x: number;
  y: number;
  /** El contenido ya comprimido como diga `compresionTeselas`. */
  datos: Uint8Array;
}

export interface OpcionesPmtiles {
  /** 1 = MVT (teselas vectoriales). */
  tipo: number;
  /** 1 = sin comprimir, 2 = gzip. Cómo vienen comprimidas las teselas. */
  compresionTeselas: number;
  /** [oeste, sur, este, norte] en grados. */
  caja: readonly [number, number, number, number];
  centro: readonly [number, number, number];
  metadatos: Record<string, unknown>;
}

interface Entrada {
  numero: number;
  desplazamiento: number;
  largo: number;
  repeticiones: number;
}

const TAM_CABECERA = 127;
const TOPE_INICIO = 16_384;

class Escritura {
  partes: number[] = [];
  varint(v: number): void {
    while (v >= 0x80) {
      this.partes.push((v % 0x80) | 0x80);
      v = Math.floor(v / 0x80);
    }
    this.partes.push(v);
  }
}

/** Un directorio, como lo pide la especificación (sin comprimir). */
export function serializarDirectorio(entradas: readonly Entrada[]): Uint8Array {
  const e = new Escritura();
  e.varint(entradas.length);
  let ultimo = 0;
  for (const x of entradas) {
    e.varint(x.numero - ultimo);
    ultimo = x.numero;
  }
  for (const x of entradas) e.varint(x.repeticiones);
  for (const x of entradas) e.varint(x.largo);
  entradas.forEach((x, i) => {
    const anterior = entradas[i - 1];
    if (i > 0 && anterior && x.desplazamiento === anterior.desplazamiento + anterior.largo) e.varint(0);
    else e.varint(x.desplazamiento + 1);
  });
  return Uint8Array.from(e.partes);
}

const gzip = (b: Uint8Array) => new Uint8Array(gzipSync(b, { level: 9 }));

/** El directorio raíz y, si hace falta, los directorios hoja. */
function armarDirectorios(entradas: readonly Entrada[]): { raiz: Uint8Array; hojas: Uint8Array } {
  const raiz = gzip(serializarDirectorio(entradas));
  if (raiz.length <= TOPE_INICIO - TAM_CABECERA) return { raiz, hojas: new Uint8Array(0) };
  for (let porHoja = 4096; ; porHoja *= 2) {
    const hojas: Uint8Array[] = [];
    const entradasRaiz: Entrada[] = [];
    let desplazamiento = 0;
    for (let i = 0; i < entradas.length; i += porHoja) {
      const trozo = entradas.slice(i, i + porHoja);
      const hoja = gzip(serializarDirectorio(trozo));
      entradasRaiz.push({ numero: trozo[0]!.numero, desplazamiento, largo: hoja.length, repeticiones: 0 });
      hojas.push(hoja);
      desplazamiento += hoja.length;
    }
    const r = gzip(serializarDirectorio(entradasRaiz));
    if (r.length <= TOPE_INICIO - TAM_CABECERA) return { raiz: r, hojas: Buffer.concat(hojas) };
  }
}

/** Arma el archivo PMTiles v3 completo. */
export function escribirPmtiles(teselas: readonly TeselaParaArchivo[], o: OpcionesPmtiles): Uint8Array {
  const ordenadas = teselas.map((t) => ({ ...t, numero: numeroDeTesela(t.z, t.x, t.y) })).sort((a, b) => a.numero - b.numero);
  for (let i = 1; i < ordenadas.length; i++) if (ordenadas[i]!.numero === ordenadas[i - 1]!.numero) throw new Error("Hay una tesela repetida.");
  // Los datos, en el orden de las teselas; un contenido igual a uno anterior apunta al mismo sitio.
  const porHuella = new Map<string, { desplazamiento: number; largo: number }>();
  const datos: Uint8Array[] = [];
  let largoDatos = 0;
  const entradas: Entrada[] = [];
  for (const t of ordenadas) {
    const huella = createHash("sha256").update(t.datos).digest("hex");
    let sitio = porHuella.get(huella);
    if (!sitio) {
      sitio = { desplazamiento: largoDatos, largo: t.datos.length };
      porHuella.set(huella, sitio);
      datos.push(t.datos);
      largoDatos += t.datos.length;
    }
    const anterior = entradas[entradas.length - 1];
    if (anterior && anterior.numero + anterior.repeticiones === t.numero && anterior.desplazamiento === sitio.desplazamiento) anterior.repeticiones += 1;
    else entradas.push({ numero: t.numero, desplazamiento: sitio.desplazamiento, largo: sitio.largo, repeticiones: 1 });
  }
  const { raiz, hojas } = armarDirectorios(entradas);
  const metadatos = gzip(new TextEncoder().encode(JSON.stringify(o.metadatos)));

  const inicioRaiz = TAM_CABECERA;
  const inicioMeta = inicioRaiz + raiz.length;
  const inicioHojas = inicioMeta + metadatos.length;
  const inicioDatos = inicioHojas + hojas.length;
  const total = inicioDatos + largoDatos;

  const salida = new Uint8Array(total);
  const v = new DataView(salida.buffer);
  salida.set(new TextEncoder().encode("PMTiles"), 0);
  v.setUint8(7, 3);
  const u64 = (pos: number, n: number) => v.setBigUint64(pos, BigInt(n), true);
  u64(8, inicioRaiz);
  u64(16, raiz.length);
  u64(24, inicioMeta);
  u64(32, metadatos.length);
  u64(40, inicioHojas);
  u64(48, hojas.length);
  u64(56, inicioDatos);
  u64(64, largoDatos);
  u64(72, entradas.reduce((s, e) => s + e.repeticiones, 0));
  u64(80, entradas.length);
  u64(88, datos.length);
  v.setUint8(96, 1); // agrupado: los datos van en el orden de las teselas
  v.setUint8(97, 2); // directorios y metadatos en gzip
  v.setUint8(98, o.compresionTeselas);
  v.setUint8(99, o.tipo);
  v.setUint8(100, Math.min(...ordenadas.map((t) => t.z)));
  v.setUint8(101, Math.max(...ordenadas.map((t) => t.z)));
  const e7 = (g: number) => Math.round(g * 1e7);
  v.setInt32(102, e7(o.caja[0]), true);
  v.setInt32(106, e7(o.caja[1]), true);
  v.setInt32(110, e7(o.caja[2]), true);
  v.setInt32(114, e7(o.caja[3]), true);
  v.setUint8(118, o.centro[2]);
  v.setInt32(119, e7(o.centro[0]), true);
  v.setInt32(123, e7(o.centro[1]), true);

  salida.set(raiz, inicioRaiz);
  salida.set(metadatos, inicioMeta);
  salida.set(hojas, inicioHojas);
  let p = inicioDatos;
  for (const d of datos) {
    salida.set(d, p);
    p += d.length;
  }
  return salida;
}
