import type { ClientModule } from 'claude-code'

/** What it measures and what the mod already knows, to report only changes. */
type Props = { known: number; columns: number; knownColumns: number }

/** Invisible gap that measures the free columns to the right of the mode label. */
const Gauge: ClientModule<Props, number> = ({ known, columns, knownColumns }, surface) => {
  const { Text } = surface.elements

  if (surface.state === undefined) {
    let last = 0
    surface.setState(0)
    surface.every(80, () => {
      if (surface.columns === last) return
      last = surface.columns
      surface.setState(last)
    })
  } else if (surface.state > 0 && (surface.state !== known || columns !== knownColumns)) {
    surface.post({ free: surface.state, columns })
  }

  return <Text> </Text>
}

export default Gauge
