# Cómo contribuir al Gemelo de Bogotá

Gracias por querer ayudar. El gemelo es una propuesta de bien público digital: lo mejoran quienes viven la ciudad, quienes publican sus datos y quienes saben hacer herramientas. No hace falta programar para contribuir.

## Sin programar

Abre un [issue](https://github.com/Estado-X/gemelo-bogota/issues/new/choose) y escoge el formulario que te sirva:

| Formulario | Para qué | Etiqueta |
| --- | --- | --- |
| Un dato equivocado o viejo | Algo en el mapa, en el conector o en los documentos no es como la ciudad es hoy | `dato` |
| Una idea | Algo que el gemelo podría mostrar o responder | `idea` |
| Un problema de accesibilidad | Algo que no se puede usar con lector de pantalla, teclado, zoom o poco contraste | `accesibilidad` |
| Un error del visor | El mapa no abre, se congela o hace algo que no debería | `error` |

Un fallo de seguridad **no** va en un issue: sigue [`SECURITY.md`](SECURITY.md).

## Con código

1. Necesitas [Node.js](https://nodejs.org) 22 o más nuevo y git.
2. Clona el repositorio, crea una rama para tu cambio e instala:

   ```bash
   git clone https://github.com/Estado-X/gemelo-bogota
   cd gemelo-bogota
   git switch -c mi-cambio
   npm install
   ```

3. Haz el cambio y comprueba que todo pasa:

   ```bash
   npm run check      # tipos, catálogo y pruebas
   ```

4. Abre un pull request. La plantilla te pregunta qué cambia, por qué y cómo lo probaste.

Un cambio pequeño y claro se revisa más rápido que uno grande. Si vas a hacer algo grande, abre primero un issue para hablarlo.

## Las reglas de la casa

Son las de Paradero, llevadas a toda la ciudad:

- **Español claro,** como hablaría un vecino. Los textos de pantalla, los mensajes, los documentos y también los nombres en el código.
- **No se inventan datos.** Ninguna cifra, fecha, licencia o URL entra sin verificarla en la fuente oficial. Lo que no se pudo confirmar se dice: en la ficha va en `limites`, y una licencia sin confirmar lleva `verificada: false`.
- **Cada dato con su procedencia.** De dónde viene, bajo qué licencia y de qué fecha es. Una muestra nunca se presenta como dato en vivo.
- **Nada de datos personales,** ni cruces que permitan identificar a alguien. Lo social va agregado por manzana, UPL o localidad.
- **Cuida la fuente.** No bajes la ciudad para probar: toda Bogotá ya viene en `muestras/toda-bogota/`. La copia completa (`npm run ciudad`) se baja una vez y con permiso de quien mantiene el repositorio; si hace falta pedirle algo a un servicio, por páginas y con pausas.
- **Cada fuente, en su sistema.** Toda ficha declara uno de los siete sistemas de [`docs/MARCO.md`](docs/MARCO.md).
- **Accesibilidad como diseño.** Cada botón tiene nombre para lectores de pantalla, todo se puede usar con teclado y el color nunca es la única forma de decir algo.
- **Ningún secreto** en el código, en un `.md`, en un issue ni en un mensaje de commit. Las llaves van en variables de entorno (mira `.env.example`).

## Agregar una fuente de datos

El catálogo es dato, no código. Para agregar una fuente:

1. Crea `catalogo/fuentes/<id>.json` con el esquema de `src/catalogo/esquema.ts`. Mira una ficha que ya exista como ejemplo.
2. No cambies el esquema para que pase tu ficha.
3. Corre `npm run catalogo` para revisarla y reescribir [`docs/CATALOGO.md`](docs/CATALOGO.md), `npm run dcat` para ponerla en el catálogo europeo ([`catalogo/dcat-ap.jsonld`](catalogo/dcat-ap.jsonld)), y luego `npm run check`.

## Agregar una pregunta al conector

Una pregunta nueva entra con su función pura (como las de `src/lugares-ciudad.ts`), su prueba en `pruebas/` y su herramienta en `mcp/servidor.ts`: de solo lectura, con la procedencia de cada dato y diciendo que la copia es fechada. Si la pregunta cruza dos sistemas, cuéntalo en [`docs/MARCO.md`](docs/MARCO.md).

## Cambiar lo que se ve de toda Bogotá

Los archivos de `muestras/toda-bogota/` siguen el contrato de `src/ciudad-liviana.ts`. Si lo cambias, cambia también `scripts/ciudad-liviana.ts`, que los escribe, y quienes los leen: `visor/` y `src/lugares-ciudad.ts`. Rehacer los archivos necesita la copia completa de la ciudad: si no la tienes, abre primero un issue y lo hacemos juntos.

## Si trabajas con un asistente de IA

Está bien, y el repositorio está hecho para eso. Tu asistente debe leer [`AGENTS.md`](AGENTS.md) antes de tocar nada; [`llms.txt`](llms.txt) le da el mapa del repositorio. Tú revisas lo que hizo antes de proponerlo: el cambio es tuyo.

## Cómo nos tratamos

Este proyecto sigue un [código de conducta](CODE_OF_CONDUCT.md). Al participar, aceptas cumplirlo.

## Licencia de lo que aportas

Lo que aportes queda con la licencia [MIT](LICENSE) del repositorio.
