// Dark palette in the OpenCode style, with Claude's orange as the accent.
export const COLORS = {
  accent: 'claude',
  second: '#5c9cf5',
  text: '#eeeeee',
  muted: '#808080',
  dim: '#606060',
  faint: '#3c3c3c',
  panel: '#1e1e1e',
  side: '#141414',
  // The engine paints the rows of the panel's frame with this key: using it evens out the background.
  pane: 'composerSidebarBackground',
  added: '#7fd88f',
  error: '#e06c75',
} as const

// Letters in the style of the OpenCode logo. Besides the blocks: `_` is shadow and `^`, half a
// letter block over shadow.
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

/** The four rows of a word, split into runs with and without shadow. */
export function wordmark(word: string): LogoRun[][] {
  return [0, 1, 2, 3].map(row => {
    const line = [...word].map(letter => GLYPHS[letter]?.[row] ?? '').join(' ')
    return (line.match(/[_^]+|[^_^]+/g) ?? []).map(part => ({
      text: part.replaceAll('_', ' ').replaceAll('^', '▀'),
      isShaded: /[_^]/.test(part),
    }))
  })
}
