import type { ClientModule } from 'claude-code'

const CELLS = 8
const LAST = CELLS - 1

/** Sweep of squares that goes back and forth, like OpenCode's indicator. */
const Pulse: ClientModule<null, number> = (_props, surface) => {
  const { Text } = surface.elements

  if (surface.state === undefined) {
    let tick = 0
    surface.setState(0)
    surface.every(80, () => {
      if (surface.isMotionReduced) return
      tick = (tick + 1) % (LAST * 2)
      surface.setState(tick)
    })
  }

  const frame = surface.state ?? 0
  const isForward = frame <= LAST
  const head = isForward ? frame : LAST * 2 - frame

  return (
    <Text>
      {Array.from({ length: CELLS }, (_, cell) => {
        const behind = isForward ? head - cell : cell - head
        const isLit = behind >= 0 && behind < 3
        return (
          <Text color={isLit ? 'claude' : '#4a4a4a'} dimColor={isLit && behind > 0}>
            {isLit ? '■' : '⬝'}
          </Text>
        )
      })}
    </Text>
  )
}

export default Pulse
