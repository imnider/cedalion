import type { ClientModule } from 'claude-code'

/** Lo que mide y lo que el mod ya sabe, para avisar solo si cambió. */
type Props = { known: number; columns: number; knownColumns: number }

/** Hueco invisible que mide las columnas libres a la derecha de la etiqueta de modo. */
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
