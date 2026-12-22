/**
 * El escenario de la mascota: cada celda de la terminal son 2×2 puntos, así que se mueve de
 * media en media celda. Aquí solo hay cálculo; mascot.tsx pone el reloj y dibuja.
 */
export const STAGE = { columns: 37, rows: 5 } as const

/** Un tramo de la fila; `isFace` va oscuro sobre el color del cuerpo. */
export type Run = { text: string; color: string; isFace?: true }

type Arm = 'down' | 'up' | 'high' | 'low'
type Mark = { x: number; y: number; text: string; color: string }
type Pose = {
  x: number
  y: number
  look: -1 | 0 | 1
  eyes: 'open' | 'shut' | 'wide' | 'happy' | 'asleep'
  lean: number
  left: Arm
  right: Arm
  legs: 'stand' | 'stepA' | 'stepB' | 'none'
  marks: Mark[]
}
type Scene = { ticks: number; at: (tick: number, greeting: string) => Partial<Pose> }

const BODY = 'claude'
const BLUE = '#5c9cf5'
const GREEN = '#7fd88f'
const YELLOW = '#e5c07b'
const PINK = '#f28bb3'
const GRAY = '#808080'

const SPRITE_WIDTH = 18
const HOME = (STAGE.columns * 2 - SPRITE_WIDTH) / 2
const GROUND = 5
// En celdas: centro de la cabeza y primera columna libre a cada lado del cuerpo.
const CENTER = Math.floor(STAGE.columns / 2)
const LEFT_SIDE = HOME / 2 - 2
const RIGHT_SIDE = (HOME + SPRITE_WIDTH) / 2 + 1

const REST: Pose = {
  x: HOME, y: GROUND, look: 0, eyes: 'open', lean: 0, left: 'down', right: 'down', legs: 'stand', marks: [],
}

const cycle = <T>(list: readonly T[], tick: number, every = 1): T =>
  list[Math.floor(tick / every) % list.length] as T

/** Camina de `from` a `to`, levantando un poco el cuerpo en cada paso. */
const walk = (from: number, to: number, ticks: number) => (tick: number): Partial<Pose> => {
  const x = Math.round(from + ((to - from) * tick) / (ticks - 1))
  const isUp = tick % 4 < 2
  return {
    x,
    y: GROUND - (isUp ? 1 : 0),
    look: 1,
    legs: isUp ? 'stepA' : 'stepB',
    left: isUp ? 'low' : 'down',
    right: isUp ? 'down' : 'low',
    marks: tick % 6 < 3 ? [{ x: Math.floor(x / 2) - 1, y: 4, text: '·', color: GRAY }] : [],
  }
}

const HOP = [0, 0, -2, -4, -5, -5, -5, -4, -2, 0, 0, 0] as const

/** Un salto: se agacha, sube con los brazos en alto y cae. */
const hop = (tick: number): Partial<Pose> => {
  const step = tick % HOP.length
  const lift = HOP[step] as number
  const isCrouched = step < 2 || step === 9
  if (isCrouched) return { y: GROUND + 1, legs: 'none', left: 'low', right: 'low' }
  return lift === 0 ? {} : { y: GROUND + lift, left: 'high', right: 'high', eyes: 'happy' }
}

/** Símbolos que suben desde los lados del cuerpo, con un leve vaivén. */
const rising = (tick: number, every: number, texts: readonly string[], colors: readonly string[]): Mark[] =>
  [0, 1, 2].flatMap(offset => {
    const born = Math.floor(tick / every) - offset
    if (born < 0) return []
    const age = tick - born * every
    const y = 3 - Math.floor(age / 4)
    if (y < 0) return []
    const sway = Math.floor(age / 4) % 2
    const x = born % 2 === 0 ? LEFT_SIDE - sway : RIGHT_SIDE + sway
    return [{ x, y, text: cycle(texts, born), color: cycle(colors, born) }]
  })

const SPARKLES: readonly (readonly [number, number])[] = [
  [LEFT_SIDE - 1, 1], [RIGHT_SIDE + 1, 0], [LEFT_SIDE - 3, 3], [RIGHT_SIDE + 3, 2], [LEFT_SIDE - 4, 0], [RIGHT_SIDE + 4, 4],
]

const SCENES: readonly Scene[] = [
  // Entra caminando y saluda.
  { ticks: 32, at: walk(-SPRITE_WIDTH, HOME, 32) },
  {
    ticks: 34,
    at: (tick, greeting) => ({
      eyes: tick === 14 || tick === 17 ? 'shut' : 'open',
      right: tick < 26 ? cycle<Arm>(['up', 'high'], tick, 3) : 'down',
      lean: tick < 26 ? cycle([0, 1], tick, 6) : 0,
      marks: tick < 32 ? [{ x: RIGHT_SIDE + 1, y: 1, text: greeting.slice(0, Math.ceil(tick / 2)), color: '#eeeeee' }] : [],
    }),
  },
  // Piensa, con la estrella de Claude sobre la cabeza, y da con la idea.
  {
    ticks: 44,
    at: tick => ({
      look: cycle([-1, -1, 0, 1, 1, 0] as const, tick, 5),
      right: 'up',
      eyes: tick === 20 ? 'shut' : 'open',
      marks: [{ x: CENTER, y: 1, text: cycle(['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'], tick, 2), color: BODY }],
    }),
  },
  { ticks: 8, at: () => ({ eyes: 'wide', left: 'up', right: 'up', marks: [{ x: CENTER, y: 1, text: '!', color: YELLOW }] }) },
  {
    ticks: HOP.length * 3,
    at: tick => ({
      ...hop(tick),
      marks: SPARKLES.flatMap(([x, y], index) => {
        const age = (tick + index * 5) % 18
        return age < 9 ? [{ x, y, text: cycle(['·', '✧', '✦'], age, 3), color: index % 2 ? YELLOW : '#eeeeee' }] : []
      }),
    }),
  },
  { ticks: 10, at: tick => ({ eyes: tick === 5 ? 'shut' : 'open' }) },
  // Baila: se inclina, desplaza los pies y alterna los brazos.
  {
    ticks: 72,
    at: tick => {
      const beat = Math.floor(tick / 4) % 4
      const side = beat < 2 ? -1 : 1
      const isDip = beat % 2 === 1
      return {
        x: HOME + side * (isDip ? 3 : 1),
        y: GROUND - (isDip ? 0 : 1),
        lean: side,
        look: side < 0 ? -1 : 1,
        eyes: tick % 32 > 15 ? 'happy' : 'open',
        left: side < 0 ? 'high' : 'low',
        right: side < 0 ? 'low' : 'high',
        legs: isDip ? 'stand' : side < 0 ? 'stepA' : 'stepB',
        marks: rising(tick, 7, ['♪', '♫'], [BLUE, YELLOW, GREEN, PINK]),
      }
    },
  },
  { ticks: 8, at: () => ({}) },
  // Malabares: tres bolas que cruzan de mano a mano por encima de la cabeza.
  {
    ticks: 72,
    at: tick => {
      const balls = [BLUE, GREEN, YELLOW].map((color, index) => {
        const time = tick / 12 + index / 3 + (index % 2)
        const isBack = Math.floor(time) % 2 === 1
        const part = time % 1
        const across = isBack ? 1 - part : part
        return {
          x: Math.round(LEFT_SIDE + 1 + (RIGHT_SIDE - LEFT_SIDE - 2) * across),
          y: Math.round(2.4 - 2.4 * Math.sin(Math.PI * part)),
          text: '●',
          color,
        }
      })
      const highest = balls.reduce((top, ball) => (ball.y < top.y ? ball : top))
      return {
        look: highest.x < CENTER - 1 ? -1 : highest.x > CENTER + 1 ? 1 : 0,
        left: cycle<Arm>(['up', 'down'], tick, 4),
        right: cycle<Arm>(['down', 'up'], tick, 4),
        marks: balls,
      }
    },
  },
  // Se enamora.
  {
    ticks: 46,
    at: tick => ({
      eyes: tick < 6 ? 'wide' : 'happy',
      lean: cycle([0, 1, 0, -1], tick, 5),
      left: 'up',
      right: 'up',
      marks: rising(tick, 6, ['♥'], [PINK, '#e06c75']),
    }),
  },
  { ticks: 8, at: tick => ({ eyes: tick === 4 ? 'shut' : 'open' }) },
  // Le entra sueño, ronca y se despierta de un salto.
  { ticks: 16, at: tick => ({ eyes: tick % 8 < 5 ? 'open' : 'shut', left: 'low', right: 'low' }) },
  {
    ticks: 60,
    at: tick => ({
      y: GROUND + 1,
      legs: 'none',
      eyes: 'asleep',
      left: cycle<Arm>(['low', 'down'], tick, 8),
      right: cycle<Arm>(['low', 'down'], tick, 8),
      marks: ['z', 'z', 'Z'].flatMap((text, index) => {
        const age = (tick % 24) - index * 5
        return age < 0 || tick % 24 > 21 ? [] : [{ x: RIGHT_SIDE + index * 2, y: 3 - index, text, color: GRAY }]
      }),
    }),
  },
  { ticks: 6, at: () => ({ eyes: 'wide', marks: [{ x: CENTER, y: 1, text: '!', color: YELLOW }] }) },
  { ticks: HOP.length, at: tick => ({ ...hop(tick), eyes: 'wide' }) },
  // Se va por la derecha; al repetir vuelve a entrar por la izquierda.
  { ticks: 32, at: walk(HOME, STAGE.columns * 2, 32) },
  { ticks: 8, at: () => ({ x: STAGE.columns * 2 }) },
]

export const LOOP_TICKS = SCENES.reduce((sum, scene) => sum + scene.ticks, 0)

/** El cuadro de la rutina en ese instante, por filas y tramos de color. */
export function frameAt(tick: number, greeting: string): Run[][] {
  let left = tick % LOOP_TICKS
  for (const scene of SCENES) {
    if (left < scene.ticks) return draw({ ...REST, ...scene.at(left, greeting) })
    left -= scene.ticks
  }
  return stillFrame()
}

export const stillFrame = (): Run[][] => draw(REST)

const LEGS = { stand: [4, 6, 11, 13], stepA: [4, 11], stepB: [6, 13], none: [] } as const

// Puntos de cada brazo izquierdo: [columna, fila]; el derecho es su espejo.
const ARMS: Record<Arm, readonly (readonly [number, number])[]> = {
  down: [[1, 2], [2, 2]],
  up: [[2, 2], [2, 1], [1, 1], [1, 0]],
  high: [[2, 1], [2, 0], [1, 0], [1, -1]],
  low: [[2, 2], [2, 3], [1, 3]],
}

function dotsOf(pose: Pose): Set<string> {
  const dots = new Set<string>()
  const put = (column: number, row: number) => {
    const lean = row < 2 ? pose.lean : 0
    dots.add(`${pose.x + column + lean},${pose.y + row}`)
  }
  const isEye = (column: number, row: number) => {
    if (pose.eyes !== 'open' && pose.eyes !== 'wide') return false
    const isEyeRow = row === 1 || (pose.eyes === 'wide' && row === 2)
    return isEyeRow && (column === 5 + pose.look || column === 12 + pose.look)
  }

  for (let row = 0; row < 4; row += 1) {
    for (let column = 3; column < 15; column += 1) if (!isEye(column, row)) put(column, row)
  }
  for (const [column, row] of ARMS[pose.left]) put(column, row)
  for (const [column, row] of ARMS[pose.right]) put(SPRITE_WIDTH - 1 - column, row)
  for (const column of LEGS[pose.legs]) put(column, 4)
  return dots
}

// Un bloque por cada combinación de puntos: 1 arriba izq., 2 arriba der., 4 abajo izq., 8 abajo der.
const BLOCKS = [' ', '▘', '▝', '▀', '▖', '▌', '▞', '▛', '▗', '▚', '▐', '▜', '▄', '▙', '▟', '█'] as const

function draw(pose: Pose): Run[][] {
  const dots = dotsOf(pose)
  const letters = new Map<string, { text: string; color: string }>()
  for (const mark of pose.marks) {
    ;[...mark.text].forEach((text, index) => letters.set(`${mark.x + index},${mark.y}`, { text, color: mark.color }))
  }

  // Los ojos felices o dormidos son un trazo sobre el cuerpo, no un hueco.
  const face = pose.eyes === 'happy' ? '^' : pose.eyes === 'asleep' ? '-' : null
  const eyeRow = Math.floor((pose.y + 1) / 2)
  const eyeCells = [5, 12].map(column => Math.floor((pose.x + pose.lean + pose.look + column) / 2))

  return Array.from({ length: STAGE.rows }, (_, y) => {
    const runs: Run[] = []
    for (let x = 0; x < STAGE.columns; x += 1) {
      const has = (dx: number, dy: number) => dots.has(`${x * 2 + dx},${y * 2 + dy}`)
      const block = BLOCKS[(has(0, 0) ? 1 : 0) + (has(1, 0) ? 2 : 0) + (has(0, 1) ? 4 : 0) + (has(1, 1) ? 8 : 0)] ?? ' '
      const isFace = face !== null && block === '█' && y === eyeRow && eyeCells.includes(x)
      const cell: Run = isFace ? { text: face, color: BODY, isFace } : block === ' ' ? (letters.get(`${x},${y}`) ?? { text: ' ', color: BODY }) : { text: block, color: BODY }
      const last = runs.at(-1)
      if (last && last.color === cell.color && last.isFace === cell.isFace) last.text += cell.text
      else runs.push({ ...cell })
    }
    return runs
  })
}
