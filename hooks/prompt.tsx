import { atom, read } from 'claude-code'
import type { On } from 'claude-code'

import type { Footer } from '../types'
import { COLORS } from './look'
import type { Texts } from './texts'
import { chatRow, footerColumns, hintParts, mentions, modeByFree, modelName, NO_CHAT, pick, place, reserved, share } from './tools'

// Los mismos valores que guarda sidebar.tsx: el motor pide declararlos en cada archivo que los lee.
const dock = atom({ plugin: 'cedalion', key: 'dock' } as const, 0, { shape: 'dock-1' })
const branch = atom({ plugin: 'cedalion', key: 'branch' } as const, '', { shape: 'branch-1' })

const limit = atom({ plugin: 'cedalion', key: 'limit' } as const, 0, { shape: 'limit-1' })
const seenColumns = atom({ plugin: 'cedalion', key: 'columns' } as const, 0, { shape: 'columns-1' })
const free = atom({ plugin: 'cedalion', key: 'free' } as const, 0, { shape: 'free-1' })

const sideChat = atom({ plugin: 'cedalion', key: 'sideChat' } as const, NO_CHAT, { shape: 'chat-3' })

// El ancho real de la fila solo lo recibe la línea de estado, que se dibuja antes que la del modo; esta
// se repite tras cada medida de `gauge`, así que lee siempre el último.
let footer: Footer = { row: 0, beside: 0 }

const LONGEST_PILL = 30

/** La zona de escritura: ejemplo, menciones en color y las líneas de debajo. */
export function registerPrompt(on: On, texts: Texts): void {
  on('ui.render', { component: 'Placeholder' }, ($, e, next) =>
    next({
      ...e,
      props: { ...e.props, text: `${texts.ask} "${pick(texts.examples, e.props.sessionId)}"` },
    }),
  )

  on('prompt.edit', async ($, e, next) => {
    const edited = await next(e)
    const marks = mentions(edited.text).map(range => ({ ...range, color: COLORS.accent, bold: true }))
    if (marks.length === 0) return edited
    return { ...edited, decorations: [...(edited.decorations ?? []), ...marks] }
  })

  // El motor escribe delante `⏵⏵ auto mode on · ` y no dice qué modo es: se deduce de cuánto
  // ocupa. Con una medida desconocida se deja a la vista la etiqueta del motor.
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const { hint, isWorking, isShellMode } = e.props
    if (e.surface !== 'terminal' || isShellMode) return next(e)

    const { Box, Client, Text } = $.ui.resolve(e)
    const [model, freeColumns, width, knownColumns, chat] = await Promise.all([
      $.session.model(),
      read($, free),
      read($, dock),
      read($, seenColumns),
      read($, sideChat),
    ])
    const columns = e.viewport?.columns ?? 80
    const known = chat.asked > 0 ? chatRow(chat, footer, columns) : footerColumns(columns, width > 0)
    const row = known || footerColumns(columns, false)
    const used = freeColumns > 0 ? row - freeColumns : 0
    // `don't ask` ocupa lo mismo que `auto`: si es el modo de la configuración, no se adivina.
    const setting = (await $.config.list()).find(item => item.key === 'permissionMode')?.value
    // Sin saber cuánto mide la fila (al cambiar la ventana con /btw abierto), tampoco.
    const mode = setting === 'dontAsk' || known === 0 ? null : modeByFree(row, freeColumns)
    const rest = hintParts(hint).join('  ')

    return (
      <Box height={2} flexDirection="column">
        <Box width={reserved(row)} height={0} />
        <Box position="absolute" top={0} left={0} right={0} height={1}>
          <Client key="gauge" module="./gauge.tsx" props={{ known: freeColumns, columns, knownColumns }} width="100%" height={1} />
        </Box>
        <Box position="absolute" top={0} left={mode ? -used : 0} width={row} flexDirection="column">
          <Text wrap="truncate-end">
            <Text color={COLORS.second} bold>{mode ? texts.mode : ''}</Text>
            {mode ? ` ${mode.label} · ` : ''}
            <Text color={COLORS.accent} bold>Claude</Text> {modelName(model)}
            <Text color={COLORS.muted}>{rest ? `   ${rest}` : ''}{' '.repeat(LONGEST_PILL)}</Text>
          </Text>
          <Box columnGap={2}>
            {isWorking ? <Client key="pulse" module="./pulse.tsx" props={null} width={8} height={1} /> : null}
            {isWorking ? (
              <Text>
                esc <Text color={COLORS.muted}>{texts.interrupt}</Text>
              </Text>
            ) : null}
            <Text>{' '.repeat(LONGEST_PILL)}</Text>
          </Box>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    footer = { row: e.props.columns, beside: e.viewport?.columns ?? 0 }
    // Un comando statusLine propio de la persona tiene prioridad.
    if (e.surface !== 'terminal' || e.props.text !== null || e.props.isManaged || e.props.maxRows < 1) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    // Con el panel abierto, la carpeta y el contexto ya se ven allí.
    if ((await read($, dock)) > 0) return Box({})
    // Con /btw, la carpeta está en el pie de al lado (la fila mide menos), pero el contexto no.
    const isChatting = (await read($, sideChat)).asked > 0
    const beside = e.viewport?.columns ?? 0
    const isBesideFoot = isChatting && e.props.columns === footerColumns(beside, true)

    const [usage, root, home, line, max] = await Promise.all([
      $.session.usage(),
      $.session.root(),
      $.env.get('USERPROFILE'),
      read($, branch),
      read($, limit),
    ])
    const { tokens, window } = usage.context
    const context = tokens === undefined ? '' : `${Math.round(tokens / 1000)}K (${share(tokens, max || window)}%)`
    const cost = usage.cost && usage.cost.usd > 0 ? `$${usage.cost.usd.toFixed(2)}` : ''

    return (
      <Box width="100%" justifyContent="space-between" columnGap={2} paddingRight={1}>
        <Text color={COLORS.muted} wrap="truncate-start">{isBesideFoot ? '' : place(root, home, line)}</Text>
        <Box flexShrink={0}>
          <Text color={COLORS.muted}>{[context, cost].filter(Boolean).join('  ')}</Text>
        </Box>
      </Box>
    )
  })
}
