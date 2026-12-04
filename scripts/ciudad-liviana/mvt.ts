/**
 * Teselas vectoriales (Mapbox Vector Tile 2.1) para la ciudad liviana: cortar, simplificar y escribir.
 *
 * Es pequeño a propósito: polígonos, líneas y puntos, con propiedades enteras o de texto, que es todo lo que
 * llevan `bogota.pmtiles`, `verde.pmtiles` y `capas.pmtiles`.
 * Las coordenadas entran en Mercator del mundo, de 0 a 1 (x hacia el este, y hacia el sur), y salen en
 * unidades de la tesela (de 0 a `extension`), con un margen alrededor para que los bordes no se vean.
 * La especificación: https://github.com/mapbox/vector-tile-spec/tree/master/2.1
 */

/** Longitud y latitud a Mercator del mundo, de 0 a 1. */
export function aMercator(lon: number, lat: number): [number, number] {
  const r = (lat * Math.PI) / 180;
  return [(lon + 180) / 360, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2];
}

/** Un anillo como lista plana [x0, y0, x1, y1, …], sin repetir el primer punto al final. */
export type Anillo = number[];
/** Un polígono: el anillo de afuera y sus huecos. */
export type Poligono = Anillo[];

/** El área con signo (fórmula del topógrafo) en el sistema de la tesela, donde y crece hacia abajo. */
export function areaConSigno(a: Anillo): number {
  let s = 0;
  const n = a.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s += a[2 * i]! * a[2 * j + 1]! - a[2 * j]! * a[2 * i + 1]!;
  }
  return s / 2;
}

/** Recorta un anillo contra la caja [min, max] en los dos ejes (Sutherland-Hodgman). */
export function recortarAnillo(a: Anillo, min: number, max: number): Anillo {
  let actual = a;
  for (const [eje, limite, dentroSiMayor] of [
    [0, min, true],
    [0, max, false],
    [1, min, true],
    [1, max, false],
  ] as const) {
    const n = actual.length / 2;
    if (n === 0) return [];
    const salida: number[] = [];
    const dentro = (i: number) => (dentroSiMayor ? actual[2 * i + eje]! >= limite : actual[2 * i + eje]! <= limite);
    for (let i = 0; i < n; i++) {
      const j = (i + n - 1) % n;
      const di = dentro(i);
      const dj = dentro(j);
      if (di !== dj) {
        const xj = actual[2 * j]!;
        const yj = actual[2 * j + 1]!;
        const xi = actual[2 * i]!;
        const yi = actual[2 * i + 1]!;
        const t = ((eje === 0 ? limite - xj : limite - yj) / (eje === 0 ? xi - xj : yi - yj));
        salida.push(eje === 0 ? limite : xj + t * (xi - xj), eje === 1 ? limite : yj + t * (yi - yj));
      }
      if (di) salida.push(actual[2 * i]!, actual[2 * i + 1]!);
    }
    actual = salida;
  }
  return actual;
}

/** Douglas-Peucker sobre un anillo cerrado: quita los puntos que se desvían menos de `tolerancia` de la línea. */
export function simplificarAnillo(a: Anillo, tolerancia: number): Anillo {
  const n = a.length / 2;
  if (n <= 3 || tolerancia <= 0) return a;
  const guardar = new Uint8Array(n);
  // Se parte por el punto más lejano del primero, para que el anillo cerrado tenga dos tramos.
  let lejano = 0;
  let maxD = -1;
  for (let i = 1; i < n; i++) {
    const d = (a[2 * i]! - a[0]!) ** 2 + (a[2 * i + 1]! - a[1]!) ** 2;
    if (d > maxD) {
      maxD = d;
      lejano = i;
    }
  }
  guardar[0] = 1;
  guardar[lejano] = 1;
  const t2 = tolerancia * tolerancia;
  const pila: [number, number][] = [
    [0, lejano],
    [lejano, n],
  ];
  while (pila.length > 0) {
    const [i0, i1] = pila.pop()!;
    const x0 = a[2 * i0]!;
    const y0 = a[2 * i0 + 1]!;
    const x1 = a[2 * (i1 % n)]!;
    const y1 = a[2 * (i1 % n) + 1]!;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l2 = dx * dx + dy * dy;
    let mejor = -1;
    let dMax = t2;
    for (let i = i0 + 1; i < i1; i++) {
      const px = a[2 * i]! - x0;
      const py = a[2 * i + 1]! - y0;
      const t = l2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > dMax) {
        dMax = d;
        mejor = i;
      }
    }
    if (mejor >= 0) {
      guardar[mejor] = 1;
      pila.push([i0, mejor], [mejor, i1]);
    }
  }
  const salida: number[] = [];
  for (let i = 0; i < n; i++) if (guardar[i]) salida.push(a[2 * i]!, a[2 * i + 1]!);
  return salida;
}

/** Redondea a enteros y quita los puntos repetidos seguidos (y el último si es igual al primero). */
export function redondearAnillo(a: Anillo): Anillo {
  const salida: number[] = [];
  for (let i = 0; i < a.length; i += 2) {
    const x = Math.round(a[i]!);
    const y = Math.round(a[i + 1]!);
    const k = salida.length;
    if (k >= 2 && salida[k - 2] === x && salida[k - 1] === y) continue;
    salida.push(x, y);
  }
  while (salida.length >= 4 && salida[0] === salida[salida.length - 2] && salida[1] === salida[salida.length - 1]) salida.length -= 2;
  return salida;
}

export interface OpcionesDeCorte {
  /** Unidades de la tesela (4096 es lo usual). */
  extension: number;
  /** Margen alrededor de la tesela, en unidades. */
  margen: number;
  /** Tolerancia de simplificación, en unidades; 0 no simplifica. */
  tolerancia: number;
  /**
   * Si el polígono de afuera se deshace al redondear (una construcción más pequeña que una unidad), se
   * dibuja como un cuadrito de una unidad en su sitio, en vez de quitarlo. Para las que deben verse siempre.
   */
  nuncaQuitar: boolean;
}

/**
 * Lleva los polígonos de una construcción (en Mercator del mundo) a una tesela: transforma, recorta,
 * simplifica, redondea y orienta los anillos (afuera con área positiva, huecos con área negativa).
 * Devuelve los polígonos que quedan, o una lista vacía si la construcción no cae en la tesela.
 */
export function cortarPoligonos(poligonos: readonly Poligono[], z: number, tx: number, ty: number, o: OpcionesDeCorte): Poligono[] {
  const escala = 2 ** z * o.extension;
  const min = -o.margen;
  const max = o.extension + o.margen;
  const salida: Poligono[] = [];
  for (const pol of poligonos) {
    const nuevo: Poligono = [];
    for (let r = 0; r < pol.length; r++) {
      const mundo = pol[r]!;
      const local: number[] = new Array(mundo.length);
      let fuera = false;
      for (let i = 0; i < mundo.length; i += 2) {
        const x = mundo[i]! * escala - tx * o.extension;
        const y = mundo[i + 1]! * escala - ty * o.extension;
        local[i] = x;
        local[i + 1] = y;
        if (x < min || x > max || y < min || y > max) fuera = true;
      }
      let anillo = fuera ? recortarAnillo(local, min, max) : local;
      if (anillo.length < 6) {
        if (r === 0) break;
        continue;
      }
      // Lo diminuto se guarda antes de simplificar: el centro de la caja, por si el anillo se deshace.
      let cx = 0;
      let cy = 0;
      if (r === 0 && o.nuncaQuitar) {
        let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < anillo.length; i += 2) {
          x0 = Math.min(x0, anillo[i]!);
          x1 = Math.max(x1, anillo[i]!);
          y0 = Math.min(y0, anillo[i + 1]!);
          y1 = Math.max(y1, anillo[i + 1]!);
        }
        cx = Math.floor((x0 + x1) / 2);
        cy = Math.floor((y0 + y1) / 2);
      }
      anillo = redondearAnillo(simplificarAnillo(anillo, o.tolerancia));
      if (anillo.length < 6 || areaConSigno(anillo) === 0) {
        if (r !== 0) continue;
        if (!o.nuncaQuitar) break;
        anillo = [cx, cy, cx + 1, cy, cx + 1, cy + 1, cx, cy + 1];
      }
      const area = areaConSigno(anillo);
      if ((r === 0 && area < 0) || (r > 0 && area > 0)) anillo = invertirAnillo(anillo);
      nuevo.push(anillo);
    }
    if (nuevo.length > 0) salida.push(nuevo);
  }
  return salida;
}

/** Una línea como lista plana [x0, y0, x1, y1, …], abierta. */
export type Linea = number[];

/** Douglas-Peucker sobre una línea abierta: guarda los extremos y quita los puntos que se desvían menos de `tolerancia`. */
export function simplificarLinea(a: Linea, tolerancia: number): Linea {
  const n = a.length / 2;
  if (n <= 2 || tolerancia <= 0) return a;
  const guardar = new Uint8Array(n);
  guardar[0] = 1;
  guardar[n - 1] = 1;
  const t2 = tolerancia * tolerancia;
  const pila: [number, number][] = [[0, n - 1]];
  while (pila.length > 0) {
    const [i0, i1] = pila.pop()!;
    const x0 = a[2 * i0]!;
    const y0 = a[2 * i0 + 1]!;
    const dx = a[2 * i1]! - x0;
    const dy = a[2 * i1 + 1]! - y0;
    const l2 = dx * dx + dy * dy;
    let mejor = -1;
    let dMax = t2;
    for (let i = i0 + 1; i < i1; i++) {
      const px = a[2 * i]! - x0;
      const py = a[2 * i + 1]! - y0;
      const t = l2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > dMax) {
        dMax = d;
        mejor = i;
      }
    }
    if (mejor >= 0) {
      guardar[mejor] = 1;
      pila.push([i0, mejor], [mejor, i1]);
    }
  }
  const salida: number[] = [];
  for (let i = 0; i < n; i++) if (guardar[i]) salida.push(a[2 * i]!, a[2 * i + 1]!);
  return salida;
}

/**
 * Recorta una línea contra el cuadrado [min, max] (Liang-Barsky, tramo por tramo). Una línea que sale y vuelve a
 * entrar queda en varios pedazos.
 */
export function recortarLinea(a: Linea, min: number, max: number): Linea[] {
  const pedazos: Linea[] = [];
  let actual: number[] | null = null;
  for (let i = 0; i + 3 < a.length; i += 2) {
    const x0 = a[i]!;
    const y0 = a[i + 1]!;
    const dx = a[i + 2]! - x0;
    const dy = a[i + 3]! - y0;
    let t0 = 0;
    let t1 = 1;
    let visible = true;
    for (const [p, q] of [
      [-dx, x0 - min],
      [dx, max - x0],
      [-dy, y0 - min],
      [dy, max - y0],
    ] as const) {
      if (p === 0) {
        if (q < 0) visible = false;
        continue;
      }
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
    }
    if (!visible || t0 > t1) {
      if (actual) pedazos.push(actual);
      actual = null;
      continue;
    }
    if (!actual || t0 > 0) {
      if (actual) pedazos.push(actual);
      actual = [x0 + t0 * dx, y0 + t0 * dy];
    }
    actual.push(x0 + t1 * dx, y0 + t1 * dy);
    if (t1 < 1) {
      pedazos.push(actual);
      actual = null;
    }
  }
  if (actual) pedazos.push(actual);
  return pedazos;
}

/** Como `cortarPoligonos`, para líneas: transforma, recorta, simplifica y redondea. Quedan los pedazos de dos puntos o más. */
export function cortarLineas(lineas: readonly Linea[], z: number, tx: number, ty: number, o: Omit<OpcionesDeCorte, "nuncaQuitar">): Linea[] {
  const escala = 2 ** z * o.extension;
  const salida: Linea[] = [];
  for (const mundo of lineas) {
    const local: number[] = new Array(mundo.length);
    for (let i = 0; i < mundo.length; i += 2) {
      local[i] = mundo[i]! * escala - tx * o.extension;
      local[i + 1] = mundo[i + 1]! * escala - ty * o.extension;
    }
    for (const pedazo of recortarLinea(local, -o.margen, o.extension + o.margen)) {
      const r: number[] = [];
      const s = simplificarLinea(pedazo, o.tolerancia);
      for (let i = 0; i < s.length; i += 2) {
        const x = Math.round(s[i]!);
        const y = Math.round(s[i + 1]!);
        if (r.length >= 2 && r[r.length - 2] === x && r[r.length - 1] === y) continue;
        r.push(x, y);
      }
      if (r.length >= 4) salida.push(r);
    }
  }
  return salida;
}

function invertirAnillo(a: Anillo): Anillo {
  const salida: number[] = new Array(a.length);
  const n = a.length / 2;
  for (let i = 0; i < n; i++) {
    salida[2 * i] = a[2 * (n - 1 - i)]!;
    salida[2 * i + 1] = a[2 * (n - 1 - i) + 1]!;
  }
  return salida;
}

// ───────────────────────────── Escritura en protobuf ─────────────────────────────

class Bytes {
  datos = new Uint8Array(1024);
  largo = 0;
  private espacio(n: number): void {
    if (this.largo + n <= this.datos.length) return;
    let tam = this.datos.length * 2;
    while (tam < this.largo + n) tam *= 2;
    const nuevo = new Uint8Array(tam);
    nuevo.set(this.datos.subarray(0, this.largo));
    this.datos = nuevo;
  }
  varint(v: number): void {
    this.espacio(10);
    while (v >= 0x80) {
      this.datos[this.largo++] = (v % 0x80) | 0x80;
      v = Math.floor(v / 0x80);
    }
    this.datos[this.largo++] = v;
  }
  campo(numero: number, tipo: number): void {
    this.varint(numero * 8 + tipo);
  }
  bytes(b: Uint8Array): void {
    this.varint(b.length);
    this.espacio(b.length);
    this.datos.set(b, this.largo);
    this.largo += b.length;
  }
  vista(): Uint8Array {
    return this.datos.subarray(0, this.largo);
  }
}

const zigzag = (n: number) => (n << 1) ^ (n >> 31);
const comando = (id: number, cuenta: number) => (id & 0x7) | (cuenta << 3);

/** Un valor de una propiedad: un entero no negativo o un texto. */
export type ValorDeTesela = number | string;

/**
 * Un elemento listo para la tesela, en unidades de la tesela, con sus propiedades (las que valen `undefined`
 * no se escriben). Lleva polígonos (una construcción, un parque), líneas (el metro) o puntos (un árbol): uno de los tres.
 */
export type ElementoDeTesela =
  | { poligonos: Poligono[]; puntos?: undefined; lineas?: undefined; propiedades: Readonly<Record<string, ValorDeTesela | undefined>> }
  /** Los puntos como lista plana [x0, y0, x1, y1, …] de enteros; más de uno es un multipunto. */
  | { puntos: number[]; poligonos?: undefined; lineas?: undefined; propiedades: Readonly<Record<string, ValorDeTesela | undefined>> }
  /** Las líneas en unidades enteras de la tesela; más de una es una multilínea. */
  | { lineas: Linea[]; poligonos?: undefined; puntos?: undefined; propiedades: Readonly<Record<string, ValorDeTesela | undefined>> };

/** Una capa de la tesela: su nombre (`source-layer` en MapLibre) y sus elementos. */
export interface CapaDeTesela {
  nombre: string;
  elementos: readonly ElementoDeTesela[];
}

/** La geometría de un elemento como comandos de la especificación (sin codificar aún en varint). */
function geometria(el: ElementoDeTesela): number[] {
  const geo: number[] = [];
  let cx = 0;
  let cy = 0;
  if (el.puntos) {
    const n = el.puntos.length / 2;
    if (n === 0) return geo;
    geo.push(comando(1, n));
    for (let i = 0; i < n; i++) {
      const x = el.puntos[2 * i]!;
      const y = el.puntos[2 * i + 1]!;
      if (!Number.isInteger(x) || !Number.isInteger(y)) throw new Error("Los puntos van en unidades enteras de la tesela.");
      geo.push(zigzag(x - cx), zigzag(y - cy));
      cx = x;
      cy = y;
    }
    return geo;
  }
  if (el.lineas) {
    for (const linea of el.lineas) {
      const n = linea.length / 2;
      if (n < 2) continue;
      if (!linea.every(Number.isInteger)) throw new Error("Las líneas van en unidades enteras de la tesela.");
      geo.push(comando(1, 1), zigzag(linea[0]! - cx), zigzag(linea[1]! - cy));
      cx = linea[0]!;
      cy = linea[1]!;
      geo.push(comando(2, n - 1));
      for (let i = 1; i < n; i++) {
        geo.push(zigzag(linea[2 * i]! - cx), zigzag(linea[2 * i + 1]! - cy));
        cx = linea[2 * i]!;
        cy = linea[2 * i + 1]!;
      }
    }
    return geo;
  }
  for (const pol of el.poligonos)
    for (const anillo of pol) {
      const n = anillo.length / 2;
      geo.push(comando(1, 1), zigzag(anillo[0]! - cx), zigzag(anillo[1]! - cy));
      cx = anillo[0]!;
      cy = anillo[1]!;
      geo.push(comando(2, n - 1));
      for (let i = 1; i < n; i++) {
        geo.push(zigzag(anillo[2 * i]! - cx), zigzag(anillo[2 * i + 1]! - cy));
        cx = anillo[2 * i]!;
        cy = anillo[2 * i + 1]!;
      }
      geo.push(comando(7, 1));
    }
  return geo;
}

function escribirCapa(capa: CapaDeTesela, extension: number): Uint8Array {
  const claves: string[] = [];
  const indiceClave = new Map<string, number>();
  const valores: ValorDeTesela[] = [];
  const indiceNumero = new Map<number, number>();
  const indiceTexto = new Map<string, number>();
  const capaB = new Bytes();
  capaB.campo(15, 0);
  capaB.varint(2);
  capaB.campo(1, 2);
  capaB.bytes(new TextEncoder().encode(capa.nombre));
  for (const el of capa.elementos) {
    const etiquetas: number[] = [];
    for (const [k, v] of Object.entries(el.propiedades)) {
      if (v === undefined) continue;
      if (typeof v === "number" && (!Number.isInteger(v) || v < 0)) throw new Error(`La propiedad «${k}» debe ser un entero no negativo o un texto (vino ${v}).`);
      let ik = indiceClave.get(k);
      if (ik === undefined) {
        ik = claves.length;
        claves.push(k);
        indiceClave.set(k, ik);
      }
      const indice = typeof v === "number" ? indiceNumero : indiceTexto;
      let iv = (indice as Map<ValorDeTesela, number>).get(v);
      if (iv === undefined) {
        iv = valores.length;
        valores.push(v);
        (indice as Map<ValorDeTesela, number>).set(v, iv);
      }
      etiquetas.push(ik, iv);
    }
    const geo = geometria(el);
    if (geo.length === 0) continue;
    const f = new Bytes();
    if (etiquetas.length > 0) {
      const t = new Bytes();
      for (const e of etiquetas) t.varint(e);
      f.campo(2, 2);
      f.bytes(t.vista());
    }
    f.campo(3, 0);
    f.varint(el.puntos ? 1 : el.lineas ? 2 : 3); // POINT, LINESTRING o POLYGON
    const g = new Bytes();
    for (const c of geo) g.varint(c);
    f.campo(4, 2);
    f.bytes(g.vista());
    capaB.campo(2, 2);
    capaB.bytes(f.vista());
  }
  for (const k of claves) {
    capaB.campo(3, 2);
    capaB.bytes(new TextEncoder().encode(k));
  }
  for (const v of valores) {
    const vb = new Bytes();
    if (typeof v === "number") {
      vb.campo(5, 0); // uint_value
      vb.varint(v);
    } else {
      vb.campo(1, 2); // string_value
      vb.bytes(new TextEncoder().encode(v));
    }
    capaB.campo(4, 2);
    capaB.bytes(vb.vista());
  }
  capaB.campo(5, 0);
  capaB.varint(extension);
  return capaB.vista().slice();
}

/** Escribe una tesela con varias capas. Las capas sin ningún elemento no se escriben. */
export function escribirCapas(capas: readonly CapaDeTesela[], extension = 4096): Uint8Array {
  const tesela = new Bytes();
  for (const capa of capas) {
    if (capa.elementos.length === 0) continue;
    tesela.campo(3, 2);
    tesela.bytes(escribirCapa(capa, extension));
  }
  return tesela.vista().slice();
}

/** Escribe una tesela con una sola capa. Las propiedades son enteros no negativos o textos; las que faltan no se escriben. */
export function escribirTesela(capa: string, elementos: readonly ElementoDeTesela[], extension = 4096): Uint8Array {
  return escribirCapas([{ nombre: capa, elementos }], extension);
}
