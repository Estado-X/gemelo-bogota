import type { Punto } from "./logica";

/**
 * Dónde estás, con el permiso del navegador (v1.2). La posición solo vive en la memoria de esta página mientras
 * está abierta: no se guarda (ni en localStorage ni en cookies), no va en el enlace y no se manda a ningún lado.
 * El visor no pide nada afuera (ver la política de contenido de index.html): el navegador la calcula y aquí se
 * usa para mover el mapa y medir distancias.
 */

export type ResultadoDeUbicacion = { punto: Punto } | { problema: "negada" | "sin-senal" | "no-se-puede" };

const OPCIONES: PositionOptions = { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 };

function problemaDe(error: GeolocationPositionError): "negada" | "sin-senal" {
  return error.code === error.PERMISSION_DENIED ? "negada" : "sin-senal";
}

function hayUbicacion(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator && navigator.geolocation !== undefined && globalThis.isSecureContext !== false;
}

/** Pide la ubicación una vez. El navegador pregunta a la persona si todavía no ha dicho que sí o que no. */
export function pedirUbicacion(): Promise<ResultadoDeUbicacion> {
  if (!hayUbicacion()) return Promise.resolve({ problema: "no-se-puede" });
  return new Promise((listo) => {
    navigator.geolocation.getCurrentPosition(
      (p) => listo({ punto: { lon: p.coords.longitude, lat: p.coords.latitude } }),
      (e) => listo({ problema: problemaDe(e) }),
      OPCIONES,
    );
  });
}

/**
 * Sigue la ubicación mientras la persona se mueve (solo si ya dio permiso). Devuelve la función para dejar de
 * seguirla. Los errores pasajeros (sin señal un momento) no se cuentan: se sigue con la última posición.
 */
export function seguirUbicacion(alMoverse: (p: Punto) => void, alNegar: () => void): () => void {
  if (!hayUbicacion()) return () => {};
  const id = navigator.geolocation.watchPosition(
    (p) => alMoverse({ lon: p.coords.longitude, lat: p.coords.latitude }),
    (e) => {
      if (e.code === e.PERMISSION_DENIED) alNegar();
    },
    OPCIONES,
  );
  return () => navigator.geolocation.clearWatch(id);
}
