import type { ClientModule } from 'claude-code'

import { frameAt, LOOP_TICKS, stillFrame } from './stage'

const TICK_MS = 100
const FACE = '#1e1e1e'

/** The welcome screen's mascot; still if the person asked for reduced motion. */
const Mascot: ClientModule<{ greeting: string }, number> = ({ greeting }, surface) => {
  const { Box, Text } = surface.elements

  if (surface.state === undefined) {
    let tick = 0
    surface.setState(tick)
    surface.every(TICK_MS, () => {
      if (!surface.isWindowFocused || surface.isMotionReduced) return
      tick = (tick + 1) % LOOP_TICKS
      surface.setState(tick)
    })
  }

  const rows = surface.isMotionReduced ? stillFrame() : frameAt(surface.state ?? 0, greeting)

  return (
    <Box flexDirection="column">
      {rows.map(runs => (
        <Text>
          {runs.map(run =>
            run.isFace ? (
              <Text color={FACE} backgroundColor={run.color} bold>{run.text}</Text>
            ) : (
              <Text color={run.color}>{run.text}</Text>
            ),
          )}
        </Text>
      ))}
    </Box>
  )
}

export default Mascot
