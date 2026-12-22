import type { ClientModule } from 'claude-code'

/** `known` es el ancho que el mod tiene guardado; /clear lo borra y hay que repetirlo. */
type Props = { isDocked: boolean; known: number; isPinned: boolean }

/** Fila vacía que avisa al mod el ancho real del panel, también si se arrastra. */
const Ruler: ClientModule<Props, number> = ({ isDocked, known, isPinned }, surface) => {
  const { Text } = surface.elements

  // El ancho es 0 hasta que la fila se dibuja, así que se revisa con el reloj.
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
