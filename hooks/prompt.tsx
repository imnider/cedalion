import { atom, read } from 'claude-code'
import type { On } from 'claude-code'

import type { Footer } from '../types'
import { COLORS } from './look'
import type { Texts } from './texts'
import { chatRow, footerColumns, hintParts, mentions, modeByFree, modelName, NO_CHAT, pick, place, reserved, share } from './tools'

// The same values sidebar.tsx stores: the engine wants them declared in every file that reads them.
const dock = atom({ plugin: 'cedalion', key: 'dock' } as const, 0, { shape: 'dock-1' })
const branch = atom({ plugin: 'cedalion', key: 'branch' } as const, '', { shape: 'branch-1' })

const limit = atom({ plugin: 'cedalion', key: 'limit' } as const, 0, { shape: 'limit-1' })
const seenColumns = atom({ plugin: 'cedalion', key: 'columns' } as const, 0, { shape: 'columns-1' })
const free = atom({ plugin: 'cedalion', key: 'free' } as const, 0, { shape: 'free-1' })

const sideChat = atom({ plugin: 'cedalion', key: 'sideChat' } as const, NO_CHAT, { shape: 'chat-3' })

// Only the status line is told the row's real width, and it is drawn before the mode line; the latter
// redraws after each `gauge` measurement, so it always reads the latest one.
let footer: Footer = { row: 0, beside: 0 }

const LONGEST_PILL = 30

/** The prompt area: example, colored mentions and the lines below. */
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

  // The engine writes `⏵⏵ auto mode on · ` in front and doesn't say which mode it is: we infer it from
  // the space it takes. If the measurement is unknown, the engine's own label stays visible.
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
    // `don't ask` is as wide as `auto`: if it is the configured mode, we don't guess.
    const setting = (await $.config.list()).find(item => item.key === 'permissionMode')?.value
    // Nor when the row's width is unknown (the window changed with /btw open).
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
    // A person's own statusLine command takes priority.
    if (e.surface !== 'terminal' || e.props.text !== null || e.props.isManaged || e.props.maxRows < 1) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    // With the panel open, the folder and the context are already shown there.
    if ((await read($, dock)) > 0) return Box({})
    // With /btw, the folder is in the footer beside it (this row is narrower), but the context isn't.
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
