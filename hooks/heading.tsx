import type { ClientModule } from 'claude-code'

import { COLORS } from './look'

type Props = { label: string; count: number; isOpen: boolean }

/**
 * Heading that opens when clicked. It isn't a Button because there, if the mouse moves a little before
 * release, the terminal selects text and the click is lost; here the mouse is captured.
 */
const Heading: ClientModule<Props, boolean> = ({ label, count, isOpen }, surface) => {
  const { Text } = surface.elements

  if (surface.state === undefined) {
    surface.setState(false)
    surface.onPointer(event => {
      if (event.type === 'enter') surface.setState(true)
      if (event.type === 'leave') surface.setState(false)
      if (event.type === 'down' && event.button === 'left') surface.post({ isPressed: true })
    })
  }

  return (
    <Text>
      <Text color={surface.state ? COLORS.text : COLORS.muted}>{isOpen ? '▾' : '▸'} </Text>
      <Text bold color={COLORS.text}>{label}</Text>
      <Text color={COLORS.muted}> {count}</Text>
    </Text>
  )
}

export default Heading
