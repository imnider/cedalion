import type { ClientModule } from 'claude-code'

/** `known` is the width the mod has stored; /clear erases it and it must be sent again. */
type Props = { isDocked: boolean; known: number; isPinned: boolean }

/** Empty row that tells the mod the panel's real width, also when it is dragged. */
const Ruler: ClientModule<Props, number> = ({ isDocked, known, isPinned }, surface) => {
  const { Text } = surface.elements

  // The width is 0 until the row is drawn, so it is checked on the clock.
  if (surface.state === undefined) {
    let last = 0
    surface.setState(0)
    surface.every(100, () => {
      if (surface.columns === last) return
      last = surface.columns
      surface.setState(last)
    })
  } else if (surface.state > 0) {
    const width = isDocked ? surface.state : 0
    if (width !== known || (!isDocked && !isPinned)) surface.post({ width, isDocked })
  }

  return <Text> </Text>
}

export default Ruler
