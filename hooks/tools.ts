import type { Entry, Footer, McpSummary, SideChat } from '../types'

type Call = { tool: string; input: unknown }

/** Tiempo que falta para una fecha: `3h 18m`, `2d 5h`; vacío si ya pasó. */
export function until(iso: string | undefined, now: number): string {
  const minutes = iso ? Math.floor((Date.parse(iso) - now) / 60000) : 0
  if (!(minutes > 0)) return ''
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

function field(input: unknown, name: string): string {
  if (typeof input !== 'object' || input === null) return ''
  const value = (input as Record<string, unknown>)[name]
  return typeof value === 'string' || typeof value === 'number' ? oneLine(String(value)) : ''
}

const quoted = (text: string) => (text ? ` "${text}"` : '')
const spaced = (text: string) => (text ? ` ${text}` : '')

/** Icono y texto de una llamada; null si conviene la fila propia del motor. */
export function describe({ tool, input }: Call): { icon: string; label: string } | null {
  const get = (name: string) => field(input, name)
  const path = get('path') ? ` in ${get('path')}` : ''

  switch (tool) {
    case 'Bash':
    case 'PowerShell':
      return { icon: '$', label: get('command') || '…' }
    case 'Read':
      return { icon: '→', label: `Read${spaced(get('file_path'))}` }
    case 'Write':
      return { icon: '←', label: `Write${spaced(get('file_path'))}` }
    case 'Edit':
      return { icon: '←', label: `Edit${spaced(get('file_path'))}` }
    case 'NotebookEdit':
      return { icon: '←', label: `Edit${spaced(get('notebook_path'))}` }
    case 'Glob':
      return { icon: '✱', label: `Glob${quoted(get('pattern'))}${path}` }
    case 'Grep':
      return { icon: '✱', label: `Grep${quoted(get('pattern'))}${path}` }
    case 'WebFetch':
      return { icon: '%', label: `WebFetch${spaced(get('url'))}` }
    case 'WebSearch':
      return { icon: '◈', label: `WebSearch${quoted(get('query'))}` }
    case 'Skill':
      return { icon: '→', label: `Skill${quoted(get('skill'))}` }
    case 'Agent':
    case 'Task':
      return { icon: '◉', label: `${get('subagent_type') || 'Agent'}: ${get('description') || '…'}` }
    case 'ToolSearch':
      return { icon: '✱', label: `ToolSearch${quoted(get('query'))}` }
    default: {
      const mcp = /^mcp__(.+?)__(.+)$/.exec(tool)
      return mcp ? { icon: '⚙', label: `${mcp[1]} ${mcp[2]}` } : null
    }
  }
}

export function duration(ms: number): string {
  const seconds = Math.round(ms / 1000)
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

/** Quita la carpeta de trabajo de las rutas para que la fila quede corta. */
export function relative(label: string, cwd: string): string {
  if (!cwd) return label
  return label.replaceAll(`${cwd}\\`, '').replaceAll(`${cwd}/`, '')
}

/** Salida de un comando sin secuencias de escape; null si la dibuja mejor el motor. */
export function shellOutput(output: unknown): string[] | null {
  if (typeof output !== 'object' || output === null) return null
  const { stdout, stderr, isImage, interrupted, backgroundTaskId } = output as Record<string, unknown>
  if (typeof stdout !== 'string' || isImage || interrupted || backgroundTaskId) return null
  const text = [stdout, typeof stderr === 'string' ? stderr : ''].filter(Boolean).join('\n')
  return text
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, '')
    .trimEnd()
    .split('\n')
}

/** Diff unificado de una edición, o el inicio de un archivo nuevo; null si no se puede leer. */
export function editView(
  output: unknown,
  rows: number,
): { path: string; source: string; isDiff: boolean; hidden: number } | null {
  if (typeof output !== 'object' || output === null) return null
  const { filePath, structuredPatch, type, content, staged } = output as Record<string, unknown>
  if (typeof filePath !== 'string' || staged) return null

  const clean = (text: string) => text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')

  if (type === 'create' && typeof content === 'string') {
    const lines = clean(content).trimEnd().split('\n')
    const source = lines.slice(0, rows).join('\n')
    return { path: filePath, source, isDiff: false, hidden: Math.max(0, lines.length - rows) }
  }

  if (!Array.isArray(structuredPatch) || structuredPatch.length === 0) return null
  const hunks = structuredPatch as {
    oldStart: number
    oldLines: number
    newStart: number
    newLines: number
    lines: string[]
  }[]
  const source = hunks
    .map(hunk =>
      [
        `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`,
        ...hunk.lines.map(clean),
      ].join('\n'),
    )
    .join('\n')
  // Un diff cortado a la mitad no se puede interpretar: los enormes quedan al motor.
  return source.length > 20000 ? null : { path: filePath, source, isDiff: true, hidden: 0 }
}

/** Último título guardado en la transcripción; el puesto con /rename gana al automático. */
export function titleIn(transcript: string): string | null {
  let custom: string | null = null
  let auto: string | null = null
  for (const line of transcript.split('\n')) {
    if (!line.startsWith('{"type":"ai-title"') && !line.startsWith('{"type":"custom-title"')) continue
    try {
      const row = JSON.parse(line) as { customTitle?: unknown; aiTitle?: unknown }
      if (typeof row.customTitle === 'string') custom = oneLine(row.customTitle) || null
      if (typeof row.aiTitle === 'string') auto = oneLine(row.aiTitle) || null
    } catch {
      // Línea a medio escribir: la siguiente lectura la recoge.
    }
  }
  return custom ?? auto
}

const PROVISIONAL_COLUMNS = 60

/** Un mensaje como título provisional; vacío si es un comando o texto que añade el motor. */
export function provisionalTitle(message: string): string {
  const text = oneLine(message)
  return /^[/<]/.test(text) ? '' : cut(text, PROVISIONAL_COLUMNS)
}

/** Líneas de salida de una llamada de terminal agrupada, con o sin error. */
export function callOutput(call: Call & { output?: unknown }): string[] {
  if (call.tool !== 'Bash' && call.tool !== 'PowerShell') return []
  const output = typeof call.output === 'string' ? { stdout: call.output } : call.output
  return (shellOutput(output) ?? []).filter(line => line.trim() !== '')
}

/** `claude-haiku-5-5` pasa a `Haiku 5.5`; un nombre con otra forma queda igual. */
export function modelName(id: string): string {
  const match = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?=$|[-[])/.exec(id)
  if (!match?.[1]) return id
  const [, family, major, minor] = match
  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ''}`
}

/** Tramos del borrador que son un comando `/…` inicial o una mención `@…`. */
export function mentions(text: string): { start: number; end: number }[] {
  const command = /^\/[\w:-]+/.exec(text)
  const files = [...text.matchAll(/(^|\s)(@\S+)/g)].map(match => {
    const start = match.index + (match[1] ?? '').length
    return { start, end: start + (match[2] ?? '').length }
  })
  return [...(command ? [{ start: 0, end: command[0].length }] : []), ...files]
}

/** Elige siempre el mismo elemento para la misma semilla. */
export function pick<T>(list: readonly T[], seed: string): T | undefined {
  const sum = [...seed].reduce((total, letter) => total + letter.charCodeAt(0), 0)
  return list[sum % list.length]
}

/** Ruta con la carpeta personal como `~`. */
export function tilde(path: string, home: string | undefined): string {
  if (!home || !path.toLowerCase().startsWith(home.toLowerCase())) return path
  const rest = path.slice(home.length)
  return rest === '' || /^[\\/]/.test(rest) ? `~${rest}` : path
}

/** Partes de la línea de ayuda que se conservan; el motor ya dibuja el modo delante. */
export function hintParts(hint: string): string[] {
  return hint
    .split(' · ')
    .map(part => part.trim())
    .filter(part => part !== '' && part !== 'esc to interrupt' && part !== '← for agents' && part !== '(shift+tab to cycle)')
}

/** Carpeta y rama como las escribe OpenCode: `~\proyecto:main`. */
export function place(root: string, home: string | undefined, branch: string): string {
  return branch ? `${tilde(root, home)}:${branch}` : tilde(root, home)
}

type Mode = { id: string; label: string; pill: string }

const MODES: readonly Mode[] = [
  { id: 'auto', label: 'Auto', pill: '⏵⏵ auto mode on · ' },
  { id: 'default', label: 'Manual', pill: '⏸ manual mode on · ' },
  { id: 'plan', label: 'Plan', pill: '⏸ plan mode on · ' },
  { id: 'acceptEdits', label: 'Accept', pill: '⏵⏵ accept edits on · ' },
]

/** Columnas de la fila bajo la caja de texto, sin sus márgenes. */
export const footerColumns = (columns: number, isDocked: boolean): number => columns - (isDocked ? 5 : 4)

export const NO_CHAT: SideChat = { terminal: 0, asked: 0, isPanelDue: false }

/**
 * Ancho real de /btw, o 0 si no se sabe. `beside` son las columnas que deja a la conversación. La
 * persona pudo arrastrar el panel (la terminal mide igual) o cambiar la ventana (el panel mide
 * igual): vale lo que encaje con `room`, un tercio de la terminal de ahora.
 */
export function chatWidth({ terminal, asked }: Pick<SideChat, 'terminal' | 'asked'>, beside: number, room: number): number {
  if (Math.floor(terminal / 3) === room) return Math.max(0, terminal - beside - 1)
  return Math.floor((beside + asked + 1) / 3) === room ? asked : 0
}

/**
 * Columnas de la fila bajo la caja de texto con /btw abierto; 0 si no se sabe. Vale lo que informó
 * la línea de estado con este mismo ancho; hasta que llega, lo que mide si nada cambió al abrirlo.
 */
export function chatRow({ terminal, asked }: Pick<SideChat, 'terminal' | 'asked'>, footer: Footer, beside: number): number {
  if (footer.beside === beside) return footer.row
  return terminal - beside - 1 === asked ? footerColumns(beside, true) : 0
}

const SHORTEST_PILL = Math.min(...MODES.map(mode => mode.pill.length))

/**
 * Lo que pide la línea del mod: la fila menos la etiqueta más corta. Así las etiquetas más
 * largas le quitan columnas, y por las que le quedan se sabe cuál es.
 */
export const reserved = (row: number): number => Math.max(1, row - SHORTEST_PILL)

/**
 * El modo cuya etiqueta deja libres `free` de las `row` columnas. Al faltar sitio, el motor
 * reparte el recorte según el ancho de cada parte. Null si no encaja ninguno o si encajan varios.
 */
export function modeByFree(row: number, free: number): Mode | null {
  if (free <= 0) return null
  const fits = MODES.filter(({ pill }) => {
    const wanted = pill.length + reserved(row)
    const width = pill.length - ((wanted - row) * pill.length) / wanted
    return Math.round(width) === row - free
  })
  return fits.length === 1 ? (fits[0] ?? null) : null
}

// Los trae Claude Code por su cuenta; no son servidores que la persona haya configurado.
const BUILT_IN_SERVERS = new Set(['claude-artifacts', 'claude-code-remote', 'plugin-authoring', 'ide'])
const SIGN_IN_TOOLS = new Set(['authenticate', 'complete_authentication'])

/** Los MCP según sus herramientas: uno que solo ofrece autenticarse está sin iniciar sesión. */
export function mcpSummary(tools: readonly string[]): McpSummary {
  const isActive = new Map<string, boolean>()
  for (const tool of tools) {
    const [, server = '', name = ''] = /^mcp__(.+?)__(.+)$/.exec(tool) ?? []
    if (!server || BUILT_IN_SERVERS.has(server)) continue
    isActive.set(server, isActive.get(server) || !SIGN_IN_TOOLS.has(name))
  }
  const active = [...isActive].filter(([, isOn]) => isOn).map(([server]) => serverName(server))
  return { active: active.sort((a, b) => a.localeCompare(b)), signedOut: isActive.size - active.length }
}

/** `claude_ai_Google_Drive` es «Google Drive»; `plugin_gitlab_gitlab`, «gitlab». */
function serverName(server: string): string {
  return server.replace(/^claude_ai_/, '').replace(/^plugin_[^_]+_/, '').replaceAll('_', ' ')
}

/** El último tramo de una ruta. */
export const baseName = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path

/** `part` sobre `whole` en porcentaje entero, sin pasar de 100. */
export const share = (part: number, whole: number): number =>
  whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0

/** Corta el texto a `width` columnas, con puntos suspensivos si no cabe. */
export const cut = (text: string, width: number): string =>
  text.length <= width ? text : `${text.slice(0, Math.max(0, width - 1))}…`

/**
 * La rama en una sola fila de `width` columnas. Si no cabe, se quitan antes las carpetas
 * (`feature/ana/…`), que dicen menos que el final, y luego se corta.
 */
export function branchLine(branch: string, width: number): string {
  if (branch.length <= width) return branch
  const last = branch.slice(branch.lastIndexOf('/') + 1)
  return cut(last === branch ? branch : `…/${last}`, width)
}

type Row = { role: string; text: string; uuid?: string; toolResults?: readonly unknown[] }

/** Los mensajes que escribió la persona, sin resultados de herramientas ni avisos del motor. */
export function promptsIn(messages: readonly Row[]): Entry[] {
  return messages.flatMap(({ role, text, uuid, toolResults }) => {
    const line = oneLine(text)
    const isPrompt = role === 'user' && !toolResults?.length && line !== '' && !/^(<|\[Request interrupted)/.test(line)
    return isPrompt && uuid ? [{ id: uuid, text: line }] : []
  })
}

const PAGE = 10

/** La posición a la que lleva una tecla en una lista de `count`; null si no mueve. */
export function moveBy(key: string, index: number, count: number): number | null {
  const steps: Record<string, number> = {
    up: -1, down: 1, pageup: -PAGE, pagedown: PAGE, home: -count, end: count,
  }
  const step = steps[key]
  return step === undefined || count === 0 ? null : Math.max(0, Math.min(count - 1, index + step))
}

/** El tramo de `rows` filas que deja `index` a la vista, centrado si se puede. */
export function windowOf(count: number, index: number, rows: number): { start: number; end: number } {
  const size = Math.max(1, Math.min(count, rows))
  const start = Math.max(0, Math.min(count - size, index - Math.floor(size / 2)))
  return { start, end: start + size }
}

export const HINTED_SESSIONS = 3

// El tema que trae el mod y su copia en la carpeta de temas de la persona.
const OWN_THEMES: readonly unknown[] = ['custom:cedalion:cedalion', 'custom:cedalion']

/** Un mod no puede elegir un tema personalizado, así que se sugiere hacerlo con /theme. */
export const needsThemeHint = (theme: unknown, sessions: number): boolean =>
  sessions <= HINTED_SESSIONS && !OWN_THEMES.includes(theme)
