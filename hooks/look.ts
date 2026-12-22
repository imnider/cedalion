// Paleta oscura al estilo OpenCode, con el naranja de Claude como acento.
export const COLORS = {
  accent: 'claude',
  second: '#5c9cf5',
  text: '#eeeeee',
  muted: '#808080',
  dim: '#606060',
  faint: '#3c3c3c',
  panel: '#1e1e1e',
  side: '#141414',
  // El motor pinta con esta clave las filas del marco del panel: usarla iguala todo el fondo.
  pane: 'composerSidebarBackground',
  added: '#7fd88f',
  error: '#e06c75',
} as const

// Letras al estilo del logo de OpenCode. Además de los bloques: `_` es sombra y `^`, medio
// bloque de letra sobre sombra.
const GLYPHS: Record<string, readonly [string, string, string, string]> = {
  c: ['    ', '█▀▀▀', '█___', '▀▀▀▀'],
  l: ['▄', '█', '█', '▀'],
  a: ['    ', '▀▀▀█', '█^^█', '▀▀▀▀'],
  u: ['    ', '█  █', '█__█', '▀▀▀▀'],
  d: ['   ▄', '█▀▀█', '█__█', '▀▀▀▀'],
  e: ['    ', '█▀▀█', '█^^^', '▀▀▀▀'],
  o: ['    ', '█▀▀█', '█__█', '▀▀▀▀'],
}

export type LogoRun = { text: string; isShaded: boolean }

/** Las cuatro filas de una palabra, partidas en tramos con sombra y sin ella. */
export function wordmark(word: string): LogoRun[][] {
  return [0, 1, 2, 3].map(row => {
    const line = [...word].map(letter => GLYPHS[letter]?.[row] ?? '').join(' ')
    return (line.match(/[_^]+|[^_^]+/g) ?? []).map(part => ({
      text: part.replaceAll('_', ' ').replaceAll('^', '▀'),
      isShaded: /[_^]/.test(part),
    }))
  })
}
