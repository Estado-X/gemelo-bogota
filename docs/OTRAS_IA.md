# Pregúntale a Bogotá desde cualquier asistente de IA

«Pregúntale a Bogotá» es un conector [MCP](https://modelcontextprotocol.io) (Model Context Protocol): un programa pequeño que corre en tu computador y le deja a un asistente de IA consultar el gemelo con ocho herramientas de solo lectura, cada respuesta con su procedencia. No es solo para Claude: cualquier asistente que hable MCP lo puede usar. Aquí está cómo conectarlo desde Claude Code, Claude en el escritorio, Codex, Gemini CLI, Cursor y VS Code.

Los fragmentos de configuración se revisaron el **3 de diciembre de 2026** en la documentación oficial de cada uno, enlazada en cada sección. Estas herramientas cambian seguido: si algo no coincide con tu versión, manda la documentación de la herramienta, y avísanos con un issue.

## Antes de empezar

1. Clona el repositorio e instala sus dependencias (necesitas Node.js 22 o más nuevo):

   ```bash
   git clone https://github.com/Estado-X/gemelo-bogota
   cd gemelo-bogota
   npm install
   ```

2. Comprueba que el conector arranca: `npm run pregunta`. Se queda esperando en silencio, porque habla por la entrada estándar; ciérralo con Ctrl+C.

3. Ten a mano la **ruta completa** de la carpeta del repositorio. En los ejemplos aparece como `/ruta/al/gemelo-bogota`; cámbiala por la tuya. En Windows sirve con barras normales, por ejemplo `C:/Users/tu-usuario/gemelo-bogota`, y así no hay que escapar nada en JSON ni en TOML.

El conector se arranca siempre igual: `node` con dos rutas, la de `tsx` (que viene con `npm install`) y la del servidor.

```
node /ruta/al/gemelo-bogota/node_modules/tsx/dist/cli.mjs /ruta/al/gemelo-bogota/mcp/servidor.ts
```

El 3 de diciembre de 2026 comprobamos, con la versión 1.0, que así arranca desde otra carpeta, lista sus ocho herramientas y responde (por ejemplo, `que_hay`): el servidor busca sus datos junto a su propio archivo, no en la carpeta desde donde lo llamas. No lo hemos probado todavía dentro de cada asistente de esta guía.

Con rutas completas funciona en cualquier asistente. Algunos aceptan rutas relativas a la carpeta del proyecto; cada sección lo dice.

## Claude Code

El repositorio ya trae el conector en [`.mcp.json`](../.mcp.json). Abre una sesión de Claude Code en la carpeta del repositorio: la primera vez te pregunta si apruebas el servidor del proyecto. Dile que sí.

Para tenerlo también fuera del repositorio, en todos tus proyectos:

```bash
claude mcp add --transport stdio --scope user preguntale-a-bogota -- node /ruta/al/gemelo-bogota/node_modules/tsx/dist/cli.mjs /ruta/al/gemelo-bogota/mcp/servidor.ts
```

Todo lo que va después de `--` es el comando del conector. `--scope` puede ser `local` (solo tú, en este proyecto; es el de por defecto), `project` (lo guarda en `.mcp.json` para todos) o `user` (solo tú, en todos tus proyectos).

Documentación: <https://code.claude.com/docs/en/mcp> (consultada el 3 dic 2026).

## Claude en el escritorio (Claude Desktop)

1. En el menú **Claude** de la barra del sistema (no en la ventana del chat), entra a **Settings…**, luego a la pestaña **Developer**, y toca **Edit Config**. Se abre el archivo `claude_desktop_config.json`:
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`
   - Linux: `~/.config/Claude/claude_desktop_config.json`
2. Agrega el conector. Aquí **las rutas tienen que ser completas**, no relativas:

   ```json
   {
     "mcpServers": {
       "preguntale-a-bogota": {
         "command": "node",
         "args": [
           "/ruta/al/gemelo-bogota/node_modules/tsx/dist/cli.mjs",
           "/ruta/al/gemelo-bogota/mcp/servidor.ts"
         ]
       }
     }
   }
   ```

   Si el archivo ya tiene otros servidores, agrega solo la entrada `"preguntale-a-bogota"` dentro de `"mcpServers"`.
3. Cierra Claude por completo y ábrelo de nuevo. El conector aparece en el chat, en el botón de agregar archivos y conectores, bajo **Connectors**.

Si no aparece, mira los registros: `~/Library/Logs/Claude` en macOS, `%APPDATA%\Claude\logs` en Windows y `~/.config/Claude/logs` en Linux. El de este conector se llama `mcp-server-preguntale-a-bogota.log`.

La pestaña **Code** de la app de escritorio es Claude Code: ahí vale la sección anterior.

Documentación: <https://modelcontextprotocol.io/docs/develop/connect-local-servers> (consultada el 3 dic 2026).

## Codex (OpenAI)

Con un comando:

```bash
codex mcp add preguntale-a-bogota -- node /ruta/al/gemelo-bogota/node_modules/tsx/dist/cli.mjs /ruta/al/gemelo-bogota/mcp/servidor.ts
```

O a mano, en `~/.codex/config.toml`:

```toml
[mcp_servers.preguntale-a-bogota]
command = "node"
args = ["node_modules/tsx/dist/cli.mjs", "mcp/servidor.ts"]
cwd = "/ruta/al/gemelo-bogota"
```

`cwd` es la carpeta desde donde arranca el conector; con ella, las rutas de `args` pueden ser relativas. Según la documentación, la app de escritorio, la terminal (Codex CLI) y la extensión para editores comparten esta configuración. También se puede poner solo para un proyecto, en `.codex/config.toml`, pero Codex solo la lee en proyectos de confianza.

Documentación: <https://developers.openai.com/codex/mcp>, que hoy lleva a <https://learn.chatgpt.com/docs/extend/mcp?surface=cli> (consultada el 3 dic 2026).

## Gemini CLI (Google)

Con un comando, desde la carpeta del repositorio:

```bash
gemini mcp add preguntale-a-bogota node /ruta/al/gemelo-bogota/node_modules/tsx/dist/cli.mjs /ruta/al/gemelo-bogota/mcp/servidor.ts
```

Por defecto lo guarda para el proyecto, en `.gemini/settings.json`; con `--scope user` lo guarda para ti en `~/.gemini/settings.json`.

O a mano, en cualquiera de esos dos archivos:

```json
{
  "mcpServers": {
    "preguntale-a-bogota": {
      "command": "node",
      "args": ["node_modules/tsx/dist/cli.mjs", "mcp/servidor.ts"],
      "cwd": "/ruta/al/gemelo-bogota"
    }
  }
}
```

Gemini CLI pide confirmación antes de usar cada herramienta; `"trust": true` se la salta. Déjalo apagado.

Ojo: la página de la documentación avisa que, desde el 18 de junio de 2026, Gemini CLI fue reemplazado por Antigravity CLI para quienes usan la versión gratuita o Google One. Si usas Antigravity CLI, revisa su propia documentación.

Documentación: <https://geminicli.com/docs/tools/mcp-server/> (consultada el 3 dic 2026).

## Cursor

Crea `.cursor/mcp.json` en la carpeta del repositorio (solo para este proyecto) o `~/.cursor/mcp.json` (para todos tus proyectos):

```json
{
  "mcpServers": {
    "preguntale-a-bogota": {
      "type": "stdio",
      "command": "node",
      "args": [
        "${workspaceFolder}/node_modules/tsx/dist/cli.mjs",
        "${workspaceFolder}/mcp/servidor.ts"
      ]
    }
  }
}
```

`${workspaceFolder}` es la carpeta del proyecto abierto, así que en `.cursor/mcp.json` no hace falta escribir la ruta. En `~/.cursor/mcp.json` usa la ruta completa.

Ojo: el 3 de diciembre de 2026, la documentación de Cursor (`cursor.com/docs/context/mcp`) redirigía a la de Grok Build (<https://docs.grok.com/build/agents-window/mcp>), que describe estos mismos archivos `.cursor/mcp.json`. Esta sección sigue esa página.

## VS Code (GitHub Copilot)

La forma que hoy recomienda VS Code es la configuración de Copilot, con la llave `mcpServers`. Para tenerlo en todos tus proyectos, en `~/.copilot/mcp-config.json` (o en `$COPILOT_HOME/mcp-config.json` si tienes esa variable):

```json
{
  "mcpServers": {
    "preguntale-a-bogota": {
      "type": "stdio",
      "command": "node",
      "args": [
        "/ruta/al/gemelo-bogota/node_modules/tsx/dist/cli.mjs",
        "/ruta/al/gemelo-bogota/mcp/servidor.ts"
      ]
    }
  }
}
```

VS Code también lee el `.mcp.json` de la raíz del proyecto, el mismo que usa Claude Code. Pero ese archivo usa rutas relativas y la documentación no dice desde qué carpeta arranca el servidor en esa forma, así que no sabemos si funciona sin cambios. Si no te aparece, usa la configuración de arriba con rutas completas.

La forma anterior, `.vscode/mcp.json` con la llave `servers`, todavía funciona, pero VS Code la marca como de la forma vieja y anuncia que la quita en febrero de 2027. No la recomendamos para empezar.

Documentación: <https://code.visualstudio.com/docs/agents/reference/mcp-configuration> (consultada el 3 dic 2026).

## Para probarlo

Cuando el asistente vea el conector, pregúntale algo como:

- «¿Qué hay en el gemelo, y de qué fuentes sale?»
- «¿Qué CAI hay a menos de 500 metros de la Plaza de Bolívar?»
- «¿Cuál es la dirección del CAI Candelaria según Catastro, y qué más hay en su manzana?»
- «¿Está lloviendo ahora en Usme?»

Cada respuesta tiene que decir de dónde sale el dato y de qué fecha es. Si el asistente da una cifra sin su procedencia, pídesela: el conector siempre la manda.

## Las ocho herramientas

Todas son de solo lectura: ninguna cambia nada, ni en el repositorio ni en la fuente.

| Herramienta | Qué responde |
| --- | --- |
| `que_hay` | Cuántos lugares hay por bloque y por tipo, cómo quedaron sus direcciones al revisarlas contra Catastro y de qué fuentes salen, con su licencia y su fecha. Es la primera que conviene usar |
| `buscar_lugares` | Lugares por palabras del nombre o la dirección, por bloque y por tipo, con su dirección revisada, su manzana y su fuente |
| `lugares_en_manzana` | Los lugares de una manzana catastral, dado su código |
| `lugares_cerca` | Los lugares a cierta distancia de un punto, del más cercano al más lejano, en línea recta (no por calles) |
| `buscar_fuentes` · `describir_fuente` | El catálogo, con licencia, frescura y límites de cada fuente |
| `buses_en_vivo` | Los buses de TransMilenio en una zona, en vivo ([`EN_VIVO.md`](EN_VIVO.md)) |
| `sensores_en_vivo` | La lluvia y el nivel de las quebradas del Sistema de Alerta de Bogotá, en vivo y sin guardar nada |

Los bloques son educación, salud, seguridad y emergencias, movilidad y cultura; los tipos, colegios, IPS, estaciones de policía, CAI, estaciones de bomberos, equipamientos culturales y estaciones de TransMilenio y del metro. Los lugares son una copia fechada, no datos en vivo.

Solo `buses_en_vivo` y `sensores_en_vivo` salen a internet, y van directo a la fuente oficial. Lo demás responde con lo que ya está en el repositorio. Los sensores del IDIGER tienen licencia no comercial: el asistente no los debe guardar.

## Si trabajas en el código con un asistente

El conector sirve para preguntarle a la ciudad. Para trabajar en el repositorio, tu asistente debe leer primero [`AGENTS.md`](../AGENTS.md), las reglas que valen para cualquier agente, y [`llms.txt`](../llms.txt), el mapa del repositorio en pocas líneas.
