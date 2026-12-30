# cedalion

**Un panel lateral, un tema cálido y un pequeño acompañante animado para la terminal de [Claude Code](https://code.claude.com).**

[English](README.md)

![La bienvenida con el panel lateral](docs/screenshot.png)

> Cuando el gigante Orión perdió la vista, subió a sus hombros al joven Cedalión para que lo guiara hacia el sol. Este se sienta al lado de Claude y te dice por dónde vas.

Solo cambia lo que ves. Claude trabaja igual que siempre.

## Instalación

Necesitas **Claude Code 2.1.355 o posterior**. Mira el tuyo con `claude --version`.

**1.** Abre Claude Code y pega esto:

```
/plugin install cedalion --marketplace imnider/cedalion
```

**2.** Responde a las preguntas:

| Te pregunta | Responde |
|---|---|
| Add marketplace? | `y` |
| Dónde instalarlo | La primera opción, tu usuario, para tenerlo en todos tus proyectos |
| Idioma | `en` o `es` |

**3.** Cierra Claude Code y vuelve a abrirlo. El selector de temas se abre una vez: elige **Cedalion**.

Listo. Deberías ver al acompañante entrar caminando y el panel a la derecha.

> **¿Por qué tengo que elegir el tema?** Claude Code no permite que un plugin elija un tema personalizado por ti. Solo se pregunta una vez.

### Windows: instalar con un script

Copia el plugin y deja el tema puesto de una vez. Necesita Git y [PowerShell 7](https://learn.microsoft.com/es-es/powershell/scripting/install/installing-powershell-on-windows). Usa esto **o** los pasos de arriba, no los dos.

```powershell
git clone https://github.com/imnider/cedalion.git
cd cedalion
./install.ps1 -Language es
```

| Opción | Para qué |
|---|---|
| `-Language es` | Interfaz en español |
| `-Config "$HOME\.claude-otra"` | Instalar en otra carpeta de configuración |
| `-NoTheme` | Conservar tu tema actual |

Tus ajustes anteriores quedan guardados en `settings.json.before-cedalion`.

### Actualizar

**No se actualiza solo** a menos que lo actives, porque Claude Code lo deja apagado en plugins como este.

- **Automático** (si lo instalaste con `/plugin`): escribe `/plugin`, abre la pestaña **Marketplaces**, elige `cedalion` y activa la actualización automática. Se hace una sola vez.
- **A mano** (si lo instalaste con `/plugin`): ejecuta estos dos comandos en tu terminal, fuera de Claude Code:

  ```
  claude plugin marketplace update cedalion
  claude plugin update cedalion@cedalion
  ```

- **Si usaste el script**: `git pull` y otra vez `./install.ps1`. Siempre es a mano.

Después abre una sesión nueva. En el [registro de cambios](CHANGELOG.md) está lo que trae cada versión.

### Desinstalar

- Si lo instalaste con `/plugin`: escribe `/plugin` y desinstala cedalion desde ahí.
- Si usaste el script: borra la carpeta `skills/cedalion` de tu configuración (`~/.claude` si no la cambiaste).

Después elige otro tema con `/theme`.

## ¿Algo no se ve bien?

**No aparece el panel.** Necesita la interfaz de pantalla completa: escribe `/tui fullscreen`. También una ventana de unas 111 columnas. En una instalación nueva con menos de 144, aparece tras tu primer mensaje. Siempre puedes abrirlo con `/panel`.

**Se abre con otro tema.** Los ajustes del proyecto mandan sobre los tuyos. Si la carpeta que abres tiene un `.claude/settings.json` con una línea `"theme"`, quítala. También pasa si usas `CLAUDE_CONFIG_DIR` y abres Claude Code en tu carpeta de usuario.

**El tope de contexto cambia tras la primera respuesta.** Claude Code solo informa el tope real cuando ya respondió. cedalion lo recuerda para tus próximas sesiones con ese modelo.

**Los límites de uso no coinciden con `/usage`.** El panel muestra los que llegaron con la última respuesta de Claude en esa sesión. Lo que gastes en otra ventana o equipo aparece con la siguiente respuesta.

**En los menús, la opción elegida sale en gris oscuro.** Claude Code usa ese mismo color en el borde del panel al pasar el cursor, y así el borde no cambia. Para darle otro, edita `suggestion` en `themes/cedalion.json`.

¿Otra cosa? [Abre un issue](https://github.com/imnider/cedalion/issues).

## Qué incluye

- **Panel** con el título de la sesión, el contexto usado, los límites de uso, las tareas, las ramas de Git y los MCP activos. Se oculta si la ventana es estrecha y vuelve cuando hay sitio.
- **Git de varios repositorios**: si abres una carpeta que contiene otros repositorios, ves la rama de cada uno.
- **El tope real de contexto**, el que hace que tu conversación se compacte, y no solo el máximo del modelo.
- **Mensajes en cola** en gris hasta que Claude los lee.
- **Un acompañante** que entra caminando, saluda, piensa, baila, hace malabares y se duerme.

![El acompañante](docs/mascot.gif)

| Comando | Qué hace |
|---|---|
| `/panel` | Muestra u oculta el panel |
| `/timeline` | Vuelve a un mensaje anterior |
| `/title nombre` | Cambia el título del panel; sin nombre, vuelve al automático |
| `/lang en` o `/lang es` | Cambia el idioma |
| `/subagents` | Lista los subagentes disponibles, separando los del proyecto de los globales |

`/timeline` lista los mensajes que has enviado. Muévete con ↑ ↓ y la conversación te sigue; Enter se queda ahí y Esc cierra la lista. También puedes hacer clic en un mensaje. Si la conversación se compactó, la lista empieza desde ese punto.

Mientras haya una pregunta de `/btw` abierta, el panel se aparta y la carpeta y la versión siguen abajo; vuelve al cerrarla (`/btw` otra vez, o Ctrl+X X). En ventanas de menos de 110 columnas, recupéralo con `/panel`. Una pregunta nueva ocupa el lugar de la anterior, abierta o cerrada; `/btw` a secas reabre la última. A partir de ocho en una conversación, las nuevas siguen dentro de la última.

Haz clic en **Git** o **MCP** en el panel para abrir o cerrar cada lista, y desplázala con la rueda del ratón.

## Bueno saberlo

- Probado en Windows 11 con Windows Terminal. Si lo usas en macOS o Linux, cuéntanos cómo va.
- Para cambiar el código, empieza por [docs/development.md](docs/development.md) (en inglés).

## Créditos

La idea fue de mi bella, inteligente, espectacular y diva novia, [@julsmagical](https://github.com/julsmagical).

[MIT](LICENSE). Inspirado en [OpenCode](https://opencode.ai). Sin afiliación con OpenCode ni Anthropic; Claude es una marca de Anthropic.
