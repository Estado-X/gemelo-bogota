/**
 * El signo de cada tipo de lugar, como en la v0.1: un círculo del color de su bloque, con borde de tinta, y
 * adentro una marca distinta por tipo. El color nunca va solo: la marca dice el tipo aunque no se vea el color.
 *
 * Se dibuja en un lienzo, sin fuentes de letras ni íconos de afuera. El mismo dibujo va al mapa
 * (`addImage`) y al panel, así que el panel y la ciudad muestran el mismo signo.
 */
import type { Subtipo } from "../../src/ciudad-liviana";

export interface Colores {
  relleno: string;
  borde: string;
  marca: string;
}

/** El papel y la tinta de la identidad: la marca va en el que más contraste tenga con el relleno. */
const PAPEL = "#fdfcfc";
const TINTA = "#09090b";

function luminancia(color: string): number {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color) ?? /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(color);
  if (!m) return 0;
  const canal = (t: string) => {
    const v = (color.startsWith("#") ? parseInt(t, 16) : Number(t)) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(m[1]!) + 0.7152 * canal(m[2]!) + 0.0722 * canal(m[3]!);
}

/** La marca en papel o en tinta, la que más contraste tenga con el color del bloque. */
export function marcaPara(relleno: string): string {
  const l = luminancia(relleno);
  const contraPapel = (luminancia(PAPEL) + 0.05) / (l + 0.05);
  const contraTinta = (l + 0.05) / (luminancia(TINTA) + 0.05);
  return contraPapel >= contraTinta ? PAPEL : TINTA;
}

/** Dibuja la marca de un tipo dentro de un círculo de radio 1 centrado en 0 (el lienzo ya va escalado). */
function marca(ctx: CanvasRenderingContext2D, subtipo: Subtipo): void {
  ctx.beginPath();
  switch (subtipo) {
    case "ips": // una cruz
      ctx.rect(-0.15, -0.56, 0.3, 1.12);
      ctx.rect(-0.56, -0.15, 1.12, 0.3);
      ctx.fill();
      return;
    case "colegio": // un libro abierto
      ctx.moveTo(0, -0.28);
      ctx.lineTo(-0.58, -0.46);
      ctx.lineTo(-0.58, 0.36);
      ctx.lineTo(0, 0.54);
      ctx.lineTo(0.58, 0.36);
      ctx.lineTo(0.58, -0.46);
      ctx.closePath();
      ctx.fill();
      return;
    case "policia": // un escudo
      ctx.moveTo(-0.5, -0.52);
      ctx.lineTo(0.5, -0.52);
      ctx.lineTo(0.5, 0.02);
      ctx.quadraticCurveTo(0.48, 0.42, 0, 0.62);
      ctx.quadraticCurveTo(-0.48, 0.42, -0.5, 0.02);
      ctx.closePath();
      ctx.fill();
      return;
    case "cai": // una caseta: casa pequeña
      ctx.moveTo(0, -0.58);
      ctx.lineTo(0.56, -0.08);
      ctx.lineTo(0.4, -0.08);
      ctx.lineTo(0.4, 0.5);
      ctx.lineTo(-0.4, 0.5);
      ctx.lineTo(-0.4, -0.08);
      ctx.lineTo(-0.56, -0.08);
      ctx.closePath();
      ctx.fill();
      return;
    case "bomberos": // una llama
      ctx.moveTo(0, -0.66);
      ctx.bezierCurveTo(0.32, -0.3, 0.56, -0.02, 0.46, 0.28);
      ctx.quadraticCurveTo(0.34, 0.62, 0, 0.64);
      ctx.quadraticCurveTo(-0.34, 0.62, -0.46, 0.28);
      ctx.bezierCurveTo(-0.52, 0.06, -0.36, -0.08, -0.22, -0.2);
      ctx.quadraticCurveTo(-0.12, 0.02, -0.02, 0.06);
      ctx.quadraticCurveTo(0.06, -0.3, 0, -0.66);
      ctx.closePath();
      ctx.fill();
      return;
    case "cultural": // una estrella
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 0.64 : 0.27;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        if (i === 0) ctx.moveTo(r * Math.cos(a), r * Math.sin(a));
        else ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
      }
      ctx.closePath();
      ctx.fill();
      return;
    case "transmilenio": // un bus visto de lado: una barra redondeada
      ctx.roundRect(-0.62, -0.3, 1.24, 0.6, 0.14);
      ctx.fill();
      return;
    case "metro": // una M
      ctx.lineWidth = 0.22;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.moveTo(-0.46, 0.44);
      ctx.lineTo(-0.46, -0.42);
      ctx.lineTo(0, 0.14);
      ctx.lineTo(0.46, -0.42);
      ctx.lineTo(0.46, 0.44);
      ctx.stroke();
      return;
    case "urgencias": // un signo de admiración: lo urgente
      ctx.rect(-0.14, -0.6, 0.28, 0.78);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0.44, 0.15, 0, Math.PI * 2);
      ctx.fill();
      return;
    case "vacunacion": // una jeringa en diagonal
      ctx.save();
      ctx.rotate(-Math.PI / 4);
      ctx.rect(-0.2, -0.42, 0.4, 0.62);
      ctx.rect(-0.34, -0.56, 0.68, 0.12);
      ctx.rect(-0.05, 0.2, 0.1, 0.42);
      ctx.fill();
      ctx.restore();
      return;
    case "wifi": // tres arcos y un punto
      ctx.lineWidth = 0.14;
      ctx.lineCap = "round";
      for (const r of [0.28, 0.5, 0.72]) {
        ctx.beginPath();
        ctx.arc(0, 0.42, r, Math.PI * 1.25, Math.PI * 1.75);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0.42, 0.1, 0, Math.PI * 2);
      ctx.fill();
      return;
  }
}

/** Dibuja el signo completo en un lienzo cuadrado de `lado` píxeles. */
export function dibujarSigno(ctx: CanvasRenderingContext2D, subtipo: Subtipo, lado: number, colores: Colores): void {
  ctx.clearRect(0, 0, lado, lado);
  ctx.save();
  ctx.translate(lado / 2, lado / 2);
  const r = lado / 2;
  const borde = Math.max(1, r * 0.14);
  ctx.scale(r - borde / 2, r - borde / 2);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fillStyle = colores.relleno;
  ctx.fill();
  ctx.lineWidth = borde / (r - borde / 2);
  ctx.strokeStyle = colores.borde;
  ctx.stroke();
  ctx.fillStyle = colores.marca;
  ctx.strokeStyle = colores.marca;
  marca(ctx, subtipo);
  ctx.restore();
}

/** El signo como imagen para `addImage` de MapLibre, a `lado` píxeles de pantalla (con la densidad del equipo). */
export function imagenDelSigno(subtipo: Subtipo, lado: number, densidad: number, colores: Colores): ImageData {
  const px = Math.round(lado * densidad);
  const lienzo = document.createElement("canvas");
  lienzo.width = px;
  lienzo.height = px;
  const ctx = lienzo.getContext("2d")!;
  dibujarSigno(ctx, subtipo, px, colores);
  return ctx.getImageData(0, 0, px, px);
}

/** El signo como lienzo pequeño para el panel o la ficha. */
export function lienzoDelSigno(subtipo: Subtipo, lado: number, colores: Colores): HTMLCanvasElement {
  const densidad = Math.max(1, Math.ceil(globalThis.devicePixelRatio ?? 1));
  const lienzo = document.createElement("canvas");
  lienzo.width = lado * densidad;
  lienzo.height = lado * densidad;
  lienzo.style.width = `${lado}px`;
  lienzo.style.height = `${lado}px`;
  lienzo.className = "signo";
  lienzo.setAttribute("aria-hidden", "true");
  lienzo.dataset["tipo"] = subtipo;
  dibujarSigno(lienzo.getContext("2d")!, subtipo, lienzo.width, colores);
  return lienzo;
}
