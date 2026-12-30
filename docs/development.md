# Desarrollo

Notas para quien quiera cambiar el mod. Las reglas de trabajo están en [CLAUDE.md](../CLAUDE.md).

## Estructura

| Ruta | Contenido |
|---|---|
| `.claude-plugin/plugin.json` | Nombre, versión y opción de idioma. |
| `.claude-plugin/marketplace.json` | Permite instalar el mod directamente desde el repositorio. |
| `hooks/register.tsx` | Punto de entrada: bienvenida, mensajes, herramientas y duración de cada turno. |
| `hooks/sidebar.tsx` | Panel lateral, comandos y datos que muestra (Git, MCP, contexto). |
| `hooks/prompt.tsx` | Zona de escritura y líneas de debajo. |
| `hooks/stage.ts`, `mascot.tsx` | Rutina de la mascota y su reloj. |
| `hooks/queue.ts` | Mensajes en cola. |
| `hooks/agents.ts` | `/subagents`. |
| `hooks/timeline.tsx` | `/timeline`: lista de mensajes y salto a cada uno. |
| `hooks/heading.tsx` | Encabezados de Git y MCP, que se abren al pulsar. |
| `hooks/gauge.tsx`, `ruler.tsx`, `pulse.tsx` | Medidores de ancho y animación de espera. |
| `hooks/look.ts`, `texts.ts`, `tools.ts` | Colores y logo, textos en los dos idiomas y funciones sin efectos. |
| `themes/cedalion.json` | Tema de la terminal. |
| `types/index.d.ts` | Valores que el mod guarda durante la sesión. |
| `tests/` | Pruebas. |
| `tools/` | Capturas de una sesión real y lámina de la mascota. |

## Probar un cambio

```
claude --plugin-dir .        # sesión con el mod de esta carpeta, sin instalarlo
claude plugin test .         # pruebas
claude plugin validate .     # lo que Claude Code rechazaría
```

La primera vez que se carga con `--plugin-dir`, Claude Code escribe los tipos de su API en `.claude-plugin/types/` (ignorado por Git). Con ellos se pueden revisar los tipos: `npx -p typescript tsc -p .`

Las pruebas no detectan los fallos visuales. Para eso están las herramientas (Windows, Python 3), que abren una sesión en una terminal simulada y guardan cada pantalla en `tools/out`:

```
cd tools
pip install -r requirements.txt
python capture.py panel 130 34 clic=MCP rueda=6 size=95
node --experimental-strip-types mascot.mjs
python mascot.py
```

`python capture.py` sin argumentos explica los pasos disponibles. Para probar una instalación desde cero, apunta `CLAUDE_CONFIG_DIR` a una carpeta vacía.

## Publicar una versión

1. Sube `version` en `.claude-plugin/plugin.json` y anota el cambio en `CHANGELOG.md`.
2. Pasa las pruebas, la validación y una captura real.
3. Instala con `./install.ps1` y abre una sesión nueva.

## Límites de Claude Code

Comprobados con la 2.1.355. Conviene repetir la prueba solo con una versión nueva.

- **Tema:** un mod no puede elegir un tema personalizado. `$.config.set`, `/config`, `/theme nombre` y un `settings.json` dentro del plugin lo rechazan o lo ignoran. Por eso el mod abre `/theme` una vez y existe `install.ps1`.
- **Línea del panel:** la dibuja Claude Code y no se puede tapar entera. Al pasar el cursor usa el color `suggestion` sin atenuar; con `#666666` se ve igual que en reposo si el texto por defecto de la terminal es `#cccccc`.
- **Aviso «Update installed»:** se dibuja encima de la caja de texto y no se puede mover ni ocultar.
- **Desplazamiento:** solo se admite una zona por panel, por eso se abre una lista a la vez.
- **Ancho del panel:** sin que la persona lo pida, se coloca desde 144 columnas, o desde 110 si ya lo abrió antes.
- **Modo:** Claude Code no informa qué modo está activo; se deduce del ancho de su etiqueta. `--permission-mode dontAsk` se ve como «Auto».
- **Tope de contexto:** hasta la primera respuesta se informa el del modelo, no el real.
- **Cola:** la señal fiable de que un mensaje se leyó es `turn.step`. Los comandos `/` no pasan por `prompt.submit` mientras están en cola.
- **Eventos únicos:** `session.start` y `session.load` solo se pueden registrar una vez por mod; están en `sidebar.tsx`.
- **Salto a un mensaje:** `$.ui.scroll` a una fila solo funciona al responder a un gesto de la persona (tecla, clic). Con una tecla hay que pedirlo en menos de 50 ms, así que va antes de leer nada: con dos lecturas delante se rechazaba el 18 %. Solo se conocen los mensajes desde la última compactación.
- **`/btw`** (2.1.358): lo abre un plugin interno con paneles `btw-N`, y Claude Code los acopla a la derecha, como pestañas del nuestro. Un mod no puede pedir que salgan sobre la caja de texto ni usar el `/btw` clásico: `presentation` está fijado, `$.command.run` se rechaza desde `command.run`, y negar `ui.open` deja un error o un aviso. Por eso el panel se aparta. Por debajo de 110 columnas no vuelve solo: ahí solo se coloca un panel pedido por la persona. Un gancho de `ui.open` sí puede cambiarle `columns`: se pide el del panel, para que el pie quede alineado y quepa en las mismas ventanas. Solo al abrirlo: un panel ajeno no se puede cerrar, ocultar ni redimensionar, y `$.command.run` de `/btw` desde un mod no lo alterna (escribe la ayuda del clásico). Su `ui.render` no llega al mod, así que el ancho real se deduce (`chatWidth`), y el de la fila del modo lo da `StatusLine` en `columns`, porque `viewport.columns` no basta. `StatusLine` no admite `Client`. Al cerrar con `/btw`, el plugin interno guarda el chat (máximo 8; después, sigue en el último) y lo reabre con la siguiente pregunta, sin `focus`; el mod responde esas aperturas sin pasarlas. Si hay una abierta, el gancho de `command.run` pasa antes `/btw` a secas (`next` admite dos llamadas) para que se cierre. Solo la ✕ o Ctrl+X X lo borran. Quien prefiera el `/btw` clásico puede apagar `cc-plugin-btw@builtin` en `enabledPlugins`.
- **Título automático:** no se genera para mensajes muy cortos («Hola», «Di: hola»); llega con el primer mensaje más largo. Mientras tanto, el panel muestra el primer mensaje.
