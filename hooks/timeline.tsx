import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { Entry } from '../types'
import { COLORS } from './look'
import type { Texts } from './texts'
import { cut, moveBy, promptsIn, windowOf } from './tools'

export const TIMELINE = 'cedalion-timeline'
const PANE_COLUMNS = 36
const LAST_MESSAGES = 4096

// Título, ayuda y sus separaciones.
const CHROME_ROWS = 4
const INLINE_LIST_ROWS = 8

const entries = atom({ plugin: 'cedalion', key: 'entries' } as const, [] as Entry[], { shape: 'entries-1' })
const chosen = atom({ plugin: 'cedalion', key: 'chosen' } as const, 0, { shape: 'chosen-1' })

// Copia de lo guardado: una tecla tiene 50 ms para responder y leerlo antes gastaba parte.
let list: Entry[] = []
let index = 0

// Lo que responde el motor si la tecla se atendió fuera de plazo.
const TOO_LATE = 'not person-initiated'

/**
 * Lleva la conversación hasta un mensaje y lo marca. El salto va primero, por el plazo; si aun así
 * llega tarde, la marca no se mueve, para que la lista no diga algo distinto de lo que se ve.
 */
async function goTo($: EngineInterface, to: number): Promise<void> {
  const entry = list[to]
  if (!entry) return
  const target = { to: { requestId: entry.id }, block: 'start' } as const
  const { deny } = await $.ui.scroll(target)
  if (deny === TOO_LATE) return
  index = to
  await update($, chosen, () => index)
}

/** `/timeline`: los mensajes de la persona, para volver a cualquiera de ellos. */
export function registerTimeline(on: On, texts: Texts): void {
  on('command.run', { command: 'timeline' }, async $ => {
    const messages = await $.session.messages({ last: LAST_MESSAGES })
    list = Array.isArray(messages) ? promptsIn(messages) : []
    index = list.length - 1
    if (list.length === 0) return { text: texts.timelineEmpty, isTextDisplayOnly: true }
    await update($, entries, () => list)
    await update($, chosen, () => index)
    await $.ui.open({
      id: TIMELINE,
      title: texts.timeline,
      focus: true,
      closeOnEscape: true,
      backgroundColor: COLORS.pane,
      columns: PANE_COLUMNS,
      rows: Math.min(list.length, INLINE_LIST_ROWS) + CHROME_ROWS,
    })
    return {}
  })

  // El salto cuenta como un gesto de la persona solo dentro de esta respuesta.
  on('ui.key', { component: 'Pane', requestId: TIMELINE }, async ($, e, next) => {
    if (e.key === 'return') {
      await $.ui.close({ id: TIMELINE })
      return {}
    }
    const to = moveBy(e.key, index, list.length)
    if (to === null) return next(e)
    await goTo($, to)
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: TIMELINE }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const [shown, at] = await Promise.all([read($, entries), read($, chosen)])
    const isInline = e.props.placement === 'inline'
    const width = Math.max(10, e.props.bodyColumns - 6)
    const { start, end } = windowOf(shown.length, at, e.props.scroll.bodyRows - CHROME_ROWS)

    return (
      <Box flexDirection="column" paddingX={2} paddingTop={isInline ? 0 : 1} rowGap={1}>
        <Text wrap="truncate-end">
          <Text bold color={COLORS.text}>{texts.timeline}</Text>
          <Text color={COLORS.muted}> {at + 1}/{shown.length}</Text>
        </Text>
        <Box flexDirection="column">
          {shown.slice(start, end).map((entry, row) => {
            const isChosen = start + row === at
            return (
              <Button
                key={entry.id}
                plain
                onPress={async () => {
                  await goTo($, start + row)
                  await $.ui.close({ id: TIMELINE })
                }}
              >
                <Text color={isChosen ? COLORS.accent : COLORS.faint}>{isChosen ? '▸ ' : '  '}</Text>
                <Text bold={isChosen} color={isChosen ? COLORS.text : COLORS.muted}>{cut(entry.text, width)}</Text>
              </Button>
            )
          })}
        </Box>
        <Text color={COLORS.dim} wrap="truncate-end">{texts.timelineKeys}</Text>
      </Box>
    )
  })
}
