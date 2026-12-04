# Visión: un gemelo digital de Bogotá, abierto y honesto

## Qué es un gemelo digital de ciudad

Es una copia de la ciudad hecha de datos: sus manzanas, sus construcciones, sus vías, su transporte, su aire, su agua y sus riesgos, en un mismo lugar y con un mismo idioma. Sirve para preguntarle a la ciudad «qué hay aquí» y «cómo está esto hoy». Con el tiempo, también para preguntarle «qué pasaría si».

Bogotá tiene con qué hacerlo. El Distrito, Catastro, TransMilenio, el IDIGER, la Secretaría de Ambiente y el DANE publican datos abiertos sobre casi cada pedazo de la ciudad.

## El problema

Los datos existen, pero están dispersos:

- **Cada entidad publica a su manera.** Un portal de datos abiertos, varios servicios de mapas, archivos de descarga, sensores con su propia página. Quien quiere cruzarlos empieza de cero cada vez.
- **No siempre se sabe qué tan fresco es un dato.** Hay fichas que no dicen su licencia, cada cuánto se renuevan o cuándo cambiaron por última vez. Un dato viejo puede pasar por actual sin que nadie lo note.
- **Para usarlos hay que ser experto.** Coordenadas, formatos y servicios de mapas dejan por fuera a la mayoría de las personas y de las entidades pequeñas.
- **Los asistentes de IA no los pueden consultar con rigor.** Sin un catálogo con procedencia, un asistente adivina en vez de citar.

## Para quién

| Quién | Qué necesita | Qué le da el gemelo |
| --- | --- | --- |
| Entidades del Distrito (planeación, movilidad, riesgo, ambiente) | Ver sus datos junto a los de otras entidades, sin un proyecto de integración cada vez | Un catálogo común y toda la ciudad en un mismo mapa, con cada lugar pegado a su construcción y a su manzana |
| Academia, periodismo de datos y veeduría | Saber de dónde sale cada cifra y qué tan reciente es | Procedencia, licencia y frescura en cada respuesta |
| Emprendimientos cívicos (como Paradero) | Una base abierta sobre la cual construir | Código MIT, esquemas y consultas listas |
| Ciudadanía | Entender su barrio sin ser experta en mapas | Un visor en español claro: tocas un edificio y sabes qué es, qué funciona ahí y qué hay en su manzana |
| Asistentes de IA | Datos citables, no suposiciones | «Pregúntale a Bogotá», un conector con respuestas fechadas |

## Principios

Los mismos de Paradero, llevados a toda la ciudad:

1. **Honestidad con el dato.** Cada dato dice de dónde viene, bajo qué licencia y qué tan fresco está. Nada viejo se presenta como actual (`src/frescura.ts`).
2. **Abierto de punta a punta.** Licencia MIT, estándares abiertos (PMTiles, GTFS, Model Context Protocol) y ninguna dependencia de una plataforma cerrada.
3. **Cuida la fuente.** Si la entidad publica el archivo completo, se pide una vez; si no, por páginas y con pausas. Lo en vivo comparte cada respuesta entre todas las personas que preguntan al mismo tiempo, como hace Paradero.
4. **Sin datos personales.** El gemelo es de la ciudad, no de la gente: no recolecta ni cruza datos de personas.
5. **Para todas las personas.** Español claro, accesibilidad como diseño y no como modo aparte, con la meta de WCAG 2.2 AA.
6. **No inventar.** Lo que no se pudo verificar queda dicho en «Límites».

## Qué no es (todavía)

- **Casi nada es en vivo.** La versión 1.0 trae toda Bogotá como una copia fechada: las construcciones, lo verde y los lugares, con la fecha de cada fuente. Solo el conector lee en vivo, y solo los buses de TransMilenio y los sensores de lluvia y de nivel del IDIGER. Lo en vivo en el visor y la API de Croma para el transporte vienen después ([`HOJA_DE_RUTA.md`](HOJA_DE_RUTA.md)).
- **No es una simulación.** Muestra la ciudad como la publican sus fuentes; los escenarios de «qué pasaría si» vienen después.
- **No reemplaza los sistemas oficiales.** Los consulta y los cita.
