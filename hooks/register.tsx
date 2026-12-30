import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Pending } from '../types'
import { registerAgents } from './agents'
import { COLORS, wordmark } from './look'
import { registerPrompt } from './prompt'
import { createLedger, stillQueued } from './queue'
import { openFirstPane, registerSidebar } from './sidebar'
import { STAGE } from './stage'
import { textsFor } from './texts'
import { registerTimeline } from './timeline'
import { callOutput, describe, duration, editView, modelName, needsThemeHint, relative, shellOutput } from './tools'

const WORDMARK_COLUMNS = 50
const GROUP_ROWS = 8
const OUTPUT_ROWS = 10
const GROUP_OUTPUT_ROWS = 3
const FILE_ROWS = 20

const pending = atom({ plugin: 'cedalion', key: 'pending' } as const, [] as Pending[], { shape: 'pending-1' })

export const register: Register = (on, options) => {
  const texts = textsFor(options.language)
  const ledger = createLedger()
  registerAgents(on, texts)
  registerSidebar(on, texts)
  registerPrompt(on, texts)
  registerTimeline(on, texts)

  on('ui.render', { component: 'Welcome' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)

    const { Box, Client, Text } = $.ui.resolve(e)
    const { model, cwd, agent } = e.props
    const columns = e.viewport?.columns ?? 80
    // In full screen the welcome moves down towards the center, as in OpenCode.
    const top = e.viewport?.isFullscreen
      ? Math.max(1, Math.min(7, Math.floor((e.viewport.rows - 28) / 2)))
      : 1
    const [rows, sessions] = await Promise.all([
      $.config.list().catch(() => []),
      $.store.get('sessions').catch(() => undefined),
    ])
    const theme = rows.find(row => row.key === 'theme')
    const isHinted = theme !== undefined && needsThemeHint(theme.value, Number(sessions ?? 0))
    const claude = wordmark('claude')
    const code = wordmark('code')

    return (
      <Box flexDirection="column" alignItems="center" width="100%" paddingTop={top} paddingBottom={1}>
        <Client key="mascot" module="./mascot.tsx" props={{ greeting: texts.greeting }} width={STAGE.columns} height={STAGE.rows} />
        {columns >= WORDMARK_COLUMNS + 4 ? (
          <Box flexDirection="column">
            {claude.map((runs, row) => (
              <Text wrap="truncate-end">
                {runs.map(run => (
                  <Text color={COLORS.muted} backgroundColor={run.isShaded ? '#2a2a2a' : undefined}>{run.text}</Text>
                ))}
                {'  '}
                {(code[row] ?? []).map(run => (
                  <Text color={COLORS.text} backgroundColor={run.isShaded ? '#444444' : undefined}>{run.text}</Text>
                ))}
              </Text>
            ))}
          </Box>
        ) : (
          <Text bold>claude code</Text>
        )}
        <Box marginTop={1} flexDirection="column" alignItems="center">
          <Text wrap="truncate-end">
            <Text color={COLORS.accent}>{agent ?? 'Claude'}</Text>
            {model ? <Text color={COLORS.muted}> · </Text> : null}
            {model}
          </Text>
          <Text color={COLORS.muted} wrap="truncate-middle">{cwd}</Text>
        </Box>
        {isHinted ? (
          <Box marginTop={1}>
            <Text wrap="truncate-end">
              <Text color={COLORS.accent}>/theme</Text> <Text color={COLORS.muted}>{texts.themeHint}</Text>
            </Text>
          </Box>
        ) : null}
      </Box>
    )
  })

  // With `turnId`, the message was sent while a reply was in progress: it is queued.
  on('prompt.submit', async ($, e, next) => {
    await openFirstPane($, texts.session, false).catch(() => undefined)
    const text = e.text.trim()
    const { turnId } = e
    ledger.submit(text)
    if (turnId !== undefined && e.origin.kind === 'composer') {
      await update($, pending, list => [...list, { text, turnId, isHeld: e.wait }])
    }
    return next(e)
  })

  // The queue is delivered right before each request of the main conversation.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      const before = await read($, pending)
      const after = stillQueued(before, e.turnId)
      if (after.length < before.length) await update($, pending, () => after)
    }
    return yield* next(e)
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const { origin, task, from, text, isExpanded } = e.props
    if (e.surface === 'terminal' && task && !isExpanded) {
      const { Box, Text } = $.ui.resolve(e)
      return (
        <Box marginTop={1} paddingLeft={3}>
          <Text color={COLORS.muted} wrap="truncate-end">
            <Text color={COLORS.accent}>◉</Text> {text}
          </Text>
        </Box>
      )
    }

    const isPerson = origin.kind === 'composer' || origin.kind === 'bridge'
    if (e.surface !== 'terminal' || !isPerson || task || from) return next(e)

    const { Box, Text } = $.ui.resolve(e)

    const isQueued = ledger.isQueued(e.requestId, text, await read($, pending))

    return (
      <Box marginTop={1} width="100%">
        <Box width={1} flexShrink={0} overflow="hidden" backgroundColor={COLORS.panel}>
          <Box position="absolute" top={-1} bottom={-1} left={0} width={3} borderStyle="bold" borderColor={isQueued ? COLORS.dim : COLORS.accent} />
        </Box>
        <Box flexGrow={1} flexShrink={1} backgroundColor={COLORS.panel} paddingX={2} paddingY={1}>
          <Text color={isQueued ? COLORS.muted : COLORS.text}>{text}</Text>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isSummary) return next(e)

    const { Box, Markdown } = $.ui.resolve(e)

    return (
      <Box marginTop={1} paddingLeft={3} paddingRight={1} width="100%">
        <Markdown text={e.props.text} />
      </Box>
    )
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const { tool, input, isRunning, isErrored, isInterrupted, isExpanded } = e.props
    const row = describe({ tool, input })
    if (e.surface !== 'terminal' || isExpanded || isInterrupted || !row) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const label = relative(row.label, await $.session.root())
    const color = isErrored ? COLORS.error : isRunning ? COLORS.text : COLORS.muted

    return (
      <Box marginTop={1} paddingLeft={3}>
        <Text color={color} wrap="truncate-end">
          <Text color={isRunning ? COLORS.accent : color}>{row.icon}</Text> {label}
        </Text>
      </Box>
    )
  })

  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    const { calls, isActive, isExpanded, isCallsOnly } = e.props
    // A group with errors or in progress isn't `isCallsOnly`, but its rows read the same.
    const isOurs = isCallsOnly || isActive || calls.some(call => call.isErrored)
    if (e.surface !== 'terminal' || isExpanded || !isOurs) return next(e)

    const rows = calls.map(call => ({ call, row: describe(call) }))
    if (rows.some(({ row }) => row === null)) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const cwd = await $.session.root()
    const hidden = Math.max(0, rows.length - GROUP_ROWS)

    return (
      <Box marginTop={1} paddingLeft={3} flexDirection="column">
        {hidden > 0 ? <Text color={COLORS.muted}>⋯ {hidden} {texts.more} (ctrl+o)</Text> : null}
        {rows.slice(hidden).map(({ call, row }) => {
          const output = callOutput(call)
          const color = call.isErrored ? COLORS.error : call.isRunning ? COLORS.text : COLORS.muted
          const more = output.length - GROUP_OUTPUT_ROWS

          return (
            <Box flexDirection="column">
              <Text color={color} wrap="truncate-end">
                {call.isRunning ? <Text color={COLORS.accent}>{row?.icon ?? ''}</Text> : row?.icon ?? ''}{' '}
                {relative(row?.label ?? '', cwd)}
              </Text>
              {output.slice(0, GROUP_OUTPUT_ROWS).map(line => (
                <Text color={COLORS.dim} wrap="truncate-end">{'  │ '}{line}</Text>
              ))}
              {more > 0 ? <Text color={COLORS.dim}>{'  │ '}⋯ {more} {texts.more} (ctrl+o)</Text> : null}
            </Box>
          )
        })}
      </Box>
    )
  })

  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    const { tool, output, isErrored, isExpanded } = e.props
    if (e.surface !== 'terminal' || isErrored || isExpanded) return next(e)

    const isLaunched = (output as { status?: unknown } | null)?.status === 'async_launched'
    if (tool === 'Agent' && isLaunched) {
      const { Box, Text } = $.ui.resolve(e)
      return (
        <Box paddingLeft={5}>
          <Text color={COLORS.dim}>│ {texts.background}</Text>
        </Box>
      )
    }

    const { Box, Code, Text } = $.ui.resolve(e)
    const edit = tool === 'Edit' || tool === 'Write' ? editView(output, FILE_ROWS) : null
    const lines = tool === 'Bash' || tool === 'PowerShell' ? shellOutput(output) : null
    if (edit === null && lines === null) return next(e)
    if (lines !== null && lines.join('') === '') return Box({})

    const hidden = edit?.hidden ?? Math.max(0, (lines?.length ?? 0) - OUTPUT_ROWS)

    return (
      <Box paddingLeft={3} width="100%">
        <Box width={1} flexShrink={0} overflow="hidden" backgroundColor={COLORS.side}>
          <Box position="absolute" top={-1} bottom={-1} left={0} width={3} borderStyle="bold" borderColor={COLORS.faint} />
        </Box>
        <Box
          flexGrow={1}
          flexShrink={1}
          flexDirection="column"
          backgroundColor={COLORS.side}
          paddingX={edit ? 1 : 2}
          paddingY={1}
        >
          {edit === null ? null : edit.isDiff ? (
            <Code source={edit.source} path={edit.path} format="diff" />
          ) : (
            <Code source={edit.source} path={edit.path} startLine={1} />
          )}
          {(lines ?? []).slice(0, OUTPUT_ROWS).map(line => (
            <Text color={COLORS.muted} wrap="truncate-end">{line || ' '}</Text>
          ))}
          {hidden > 0 ? <Text color={COLORS.text}>⋯ {hidden} {texts.moreLines} (ctrl+o)</Text> : null}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'CommandOutput' }, ($, e, next) => {
    const { text, isErrored } = e.props
    // With color sequences (/context, for example) the engine draws it better.
    const hasControls = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(text)
    if (e.surface !== 'terminal' || isErrored || hasControls || !text.trim()) return next(e)

    const { Box, Markdown } = $.ui.resolve(e)

    return (
      <Box paddingLeft={3} width="100%">
        <Box width={1} flexShrink={0} overflow="hidden" backgroundColor={COLORS.side}>
          <Box position="absolute" top={-1} bottom={-1} left={0} width={3} borderStyle="bold" borderColor={COLORS.faint} />
        </Box>
        <Box flexGrow={1} flexShrink={1} backgroundColor={COLORS.side} paddingX={2}>
          <Markdown text={text} dimColor />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box paddingLeft={3}>{await next(e)}</Box>
  })

  on('ui.render', { component: 'TurnDuration' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isExpanded) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const { waitingFor } = e.props
    if (waitingFor) {
      if (waitingFor.workflows > 0) return next(e)
      const count = waitingFor.agents.length
      return (
        <Box marginTop={1} paddingLeft={3}>
          <Text color={COLORS.muted}>
            <Text color={COLORS.accent}>◌</Text> {texts.waiting} {count} {count === 1 ? texts.subagent : texts.subagents}
          </Text>
        </Box>
      )
    }

    const model = await $.session.model()

    return (
      <Box marginTop={1} paddingLeft={3}>
        <Text>
          <Text color={COLORS.accent}>▣</Text> Claude
          <Text color={COLORS.muted}>{` · ${modelName(model)} · ${duration(e.props.durationMs)}`}</Text>
        </Text>
      </Box>
    )
  })
}
