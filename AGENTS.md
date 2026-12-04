# Para agentes de IA que trabajan en este repositorio

Este repositorio es el Gemelo de Bogotá, versión 1.1: toda la ciudad en 3D dentro del repositorio, en cuatro archivos, un visor de una pantalla y «Pregúntale a Bogotá», un conector para asistentes de IA. Si eres un agente de IA (Claude, Codex, Gemini, Cursor, Copilot u otro), sigue estas reglas además de las instrucciones de la persona que te pidió el trabajo. Valen igual para todos los asistentes: ninguno tiene reglas aparte.

Es una **propuesta de Estado X para Croma, no un producto de Croma.** No escribas como si Croma lo hubiera hecho, aprobado o publicado.

## Para empezar

```bash
npm install
npm run check      # tipos, catálogo y pruebas: tiene que pasar antes y después de tu cambio
npm run visor      # el visor: toda Bogotá en una pantalla
npm run pregunta   # «Pregúntale a Bogotá» por la entrada estándar (MCP)
```

Necesita Node.js 22 o más nuevo. El mapa del repositorio, en pocas líneas, está en [`llms.txt`](llms.txt).

## Reglas

1. **No inventes datos.** Ninguna cifra, fecha, licencia o URL entra al catálogo, al código o a un documento sin verificarla en la fuente oficial o en los archivos del repositorio. Lo que no se pudo confirmar va en `limites`, y la licencia sin confirmar lleva `verificada: false`. En un documento, una cifra que todavía no existe va como `[N]`. Lo que depende de Croma se dice en una frase («Lo decide Croma»), sin adivinar la respuesta.
2. **Cada dato con procedencia.** Toda respuesta del conector trae su frase de procedencia: repítela. Los lugares, las construcciones y lo verde son una copia fechada; nunca la presentes como dato en vivo.
3. **Sin datos personales.** No agregues fuentes con datos de personas ni cruces que permitan identificarlas. De los lugares se guarda el nombre, el tipo y la dirección, nunca teléfonos ni correos.
4. **Cuida las fuentes.** No bajes la ciudad para probar. La copia completa de la ciudad (`npm run ciudad`) se baja una vez, con permiso de quien mantiene el repositorio, y prefiere el archivo completo que publique la entidad. Las direcciones y las placas se piden una sola vez (`npm run ciudad-liviana -- --bajar`); después, `npm run ciudad-liviana` rehace todo sin tráfico.
5. **Cada fuente, en su sistema.** Toda ficha declara su `sistema`, uno de los siete de `docs/MARCO.md`.
6. **El catálogo es dato.** Para agregar una fuente, crea `catalogo/fuentes/<id>.json` con el esquema de `src/catalogo/esquema.ts`. No cambies el esquema para que pase una ficha.
7. **Toda Bogotá tiene contrato.** Los archivos de `muestras/toda-bogota/` siguen `src/ciudad-liviana.ts`. Si cambias el contrato, cambia en los dos lados: `scripts/ciudad-liviana.ts`, que los escribe, y quienes los leen: `visor/` y `src/lugares-ciudad.ts` (el conector). Ningún archivo de teselas puede pasar de 95 MB.
8. **Español claro.** Textos de pantalla, mensajes y documentos en español, como hablaría un vecino, sin jerga. Los nombres del código también van en español.
9. **Antes de un cambio:** `npm run check` debe pasar (tipos, catálogo y pruebas).
10. **Nunca subas secretos.** Las llaves van en variables de entorno (`.env.example`), nunca en el código, en un `.md`, en un issue ni en un mensaje de commit.
11. **Nada sale sin la persona.** No hagas push, no abras ni cierres issues o pull requests, no crees etiquetas ni publiques nada en GitHub o en otro lugar sin que la persona que te pidió el trabajo lo diga. Los commits locales, en tu rama, sí.

## Dónde está cada cosa

- `visor/`: el visor de una pantalla (`npm run visor`; `npm run visor:construir` lo deja listo para un servidor de archivos, con sus datos al lado). En `visor/src/`: `principal.ts` (la pantalla), `logica.ts` (los filtros, el enlace `?ver=` y `?capas=`, la ficha y la lista), `mapa.ts` (el mapa 3D con MapLibre) y `signos.ts` (el signo de cada tipo de lugar).
- `muestras/toda-bogota/`: toda Bogotá liviana en cuatro archivos, `bogota.pmtiles`, `verde.pmtiles`, `capas.pmtiles` y `equipamientos.json` (`npm run ciudad-liviana`; con `-- --solo-capas`, solo `capas.pmtiles`), con su `LEEME.md` y su `resumen.json`. Su contrato: `src/ciudad-liviana.ts`.
- `muestras/relieve/`: el relieve de los cerros en teselas, con su índice (`npm run relieve`).
- `mcp/servidor.ts`: «Pregúntale a Bogotá», el conector MCP, con ocho herramientas de solo lectura. Cómo conectarlo desde cada asistente: `docs/OTRAS_IA.md`.
- `catalogo/fuentes/`: una ficha por fuente. `catalogo/ciudad.json`: las capas de la copia completa de la ciudad.
- `ciudad/` (no va al repositorio): la copia completa de la ciudad que baja `npm run ciudad`, o la carpeta que diga `GEMELO_CIUDAD`.
- `scripts/`: `bajar-ciudad.ts`, `ciudad-liviana.ts` (con sus piezas en `scripts/ciudad-liviana/`), `relieve.ts`, `revisar-catalogo.ts` y `vigilar-fuentes.ts`.
- `src/`: el contrato de la ciudad liviana (`ciudad-liviana.ts`), las preguntas sobre los lugares (`lugares-ciudad.ts`), qué tiene adentro cada construcción (`edificios.ts`), el esquema del catálogo (`catalogo/`), la lectura de la copia de la ciudad (`ciudad/`), lo en vivo (`en-vivo/`), la frescura, el relieve, la geometría, las zonas, los siete sistemas y la vigilancia de las fuentes.
- `pruebas/`: las pruebas que corre `npm run check`.
- `docs/`: visión, marco de los siete sistemas, arquitectura, catálogo, en vivo, vigilancia de las fuentes, estándar de bienes públicos digitales y hoja de ruta.
- `.github/`: las plantillas de issues y de pull requests, y los flujos de revisión. No toques `.github/workflows/` sin permiso.

## Si te conectas a la ciudad por el conector

«Pregúntale a Bogotá» trae sus propias instrucciones: repite la procedencia de cada respuesta, no presentes la copia fechada como dato actual, y si una pregunta no se puede responder con sus herramientas, dilo en vez de suponer. Los sensores del IDIGER tienen licencia no comercial: no los guardes.
