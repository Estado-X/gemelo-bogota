/**
 * ¿La copia nueva trae algo distinto de la anterior? Se comparan los datos sin la hora de la copia
 * (`origen.copiada`). Si solo cambió la hora, el archivo anterior se queda como estaba y el flujo diario no
 * guarda nada: hasta el 11 de diciembre de 2026 guardaba un cambio cada día aunque la agenda fuera la misma.
 */
export function soloCambiaLaHora(anterior: unknown, nuevo: unknown): boolean {
  if (anterior === null || anterior === undefined) return false;
  return JSON.stringify(sinHora(anterior)) === JSON.stringify(sinHora(nuevo));
}

function sinHora(datos: unknown): unknown {
  if (datos === null || typeof datos !== "object" || Array.isArray(datos)) return datos;
  const { origen, ...resto } = datos as { origen?: unknown };
  if (origen === null || typeof origen !== "object" || Array.isArray(origen)) return datos;
  const { copiada: _hora, ...origenSinHora } = origen as Record<string, unknown>;
  return { ...resto, origen: origenSinHora };
}
