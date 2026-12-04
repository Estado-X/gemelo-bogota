/**
 * Caché compartida: una sola respuesta por clave durante `vigenciaMs`, para todas las personas que
 * pregunten en ese momento, y quien llega mientras una consulta va en camino se une a ella.
 * Así la fuente recibe la misma cantidad de consultas con una persona que con cien mil.
 *
 * Si la fuente falla, la última respuesta buena sigue sirviendo durante `graciaMs`. No engaña a nadie:
 * cada respuesta en vivo lleva su propia hora, y quien la muestra dice qué tan vieja es.
 *
 * Es la función `cached` de Paradero (src/server/croma.ts, licencia MIT, de Croma), en español
 * y con el reloj inyectable para poder probarla sin esperar.
 */
export type Reloj = () => number;

interface Entrada<T> {
  desde: number;
  valor: Promise<T>;
  ultima?: { desde: number; valor: T };
}

export function compartida<T>(vigenciaMs: number, graciaMs = 0, reloj: Reloj = Date.now) {
  const entradas = new Map<string, Entrada<T>>();

  return (clave: string, cargar: () => Promise<T>): Promise<T> => {
    const vista = entradas.get(clave);
    if (vista && reloj() - vista.desde < vigenciaMs) return vista.valor;

    const ultima = vista?.ultima;
    const entrada: Entrada<T> = { desde: reloj(), valor: Promise.resolve(undefined as T), ultima };
    entrada.valor = cargar().then(
      (valor) => {
        entrada.ultima = { desde: reloj(), valor };
        return valor;
      },
      (error: unknown) => {
        // La fuente tropieza de vez en cuando. Una respuesta reciente, que dice su hora, sirve más que un error.
        if (ultima && reloj() - ultima.desde < graciaMs) return ultima.valor;
        entradas.delete(clave);
        throw error;
      },
    );
    entradas.set(clave, entrada);
    if (entradas.size > 2_000) entradas.delete(entradas.keys().next().value as string);
    return entrada.valor;
  };
}
