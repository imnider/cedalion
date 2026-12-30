import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { McpSummary, Repo, SavedChats, Section, Todo, Unmeasured } from '../types'
import { COLORS } from './look'
import { LANGUAGES } from './texts'
import type { Texts } from './texts'
import { TIMELINE } from './timeline'
import { baseName, branchLine, chatWidth, cut, HINTED_SESSIONS, mcpSummary, needsThemeHint, NO_CHAT, provisionalTitle, share, tilde, titleIn, until } from './tools'

const PANE = 'cedalion'
const title = atom({ plugin: 'cedalion', key: 'title' } as const, '', { shape: 'title-2' })
// Stands in as the title until there is one: Claude Code doesn't title very short messages ("hi").
const firstMessage = atom({ plugin: 'cedalion', key: 'firstMessage' } as const, '', { shape: 'first-1' })
const NO_SERVERS: McpSummary = { active: [], signedOut: 0 }
const mcp = atom({ plugin: 'cedalion', key: 'mcp' } as const, NO_SERVERS, { shape: 'mcp-1' })
const todos = atom({ plugin: 'cedalion', key: 'todos' } as const, [], { shape: 'todos-1' })
const ticks = atom({ plugin: 'cedalion', key: 'ticks' } as const, 0, { shape: 'ticks-1' })

// Width of the panel while docked on the right; 0 in any other case.
const dock = atom({ plugin: 'cedalion', key: 'dock' } as const, 0, { shape: 'dock-1' })

// The strip beside the prompt may take a third of the terminal: 36 fits from 111 columns up.
const branch = atom({ plugin: 'cedalion', key: 'branch' } as const, '', { shape: 'branch-1' })

const free = atom({ plugin: 'cedalion', key: 'free' } as const, 0, { shape: 'free-1' })
const columns = atom({ plugin: 'cedalion', key: 'columns' } as const, 0, { shape: 'columns-1' })

// Tokens at which the conversation is compacted: the real limit, which may be below the model's.
const limit = atom({ plugin: 'cedalion', key: 'limit' } as const, 0, { shape: 'limit-1' })

// What it means that there is no context figure: Claude Code only has the last response's, and drops it when compacting.
const unmeasured = atom({ plugin: 'cedalion', key: 'unmeasured' } as const, 'new' as Unmeasured, { shape: 'unmeasured-1' })

// Hidden for lack of room, and opened by hand even though it doesn't fit beside the chat.
const isAutoHidden = atom({ plugin: 'cedalion', key: 'isAutoHidden' } as const, false, { shape: 'hidden-1' })
const isPinned = atom({ plugin: 'cedalion', key: 'isPinned' } as const, false, { shape: 'pinned-1' })
const section = atom({ plugin: 'cedalion', key: 'section' } as const, 'git' as Section, { shape: 'section-1' })
const repos = atom({ plugin: 'cedalion', key: 'repos' } as const, [] as Repo[], { shape: 'repos-1' })

const PANE_COLUMNS = 36

// From here up both the panel and its footer fit; the footer can't exceed a third of the terminal.
const ROOMY_COLUMNS = 111
const TAIL_BYTES = 512 * 1024
const FOOT_ROWS = 40
const TITLE_RETRY_MS = 4000
// Waits when a turn starts: the automatic title is saved a few seconds in.
const TITLE_WAITS_MS = [1500, 1500, 2000, 3000, 5000, 10000, 20000]
const SERVER_WAITS_MS = [500, 2500, 5000, 12000]
const FOLDERS_CHECKED = 40

// Margin, title (up to two rows), context and the MCP heading, with the gaps between them.
const HEAD_ROWS = 10

// With less room than this for the open list, the whole panel scrolls.
const LEAST_LIST_ROWS = 3
const TODO_ROWS = 6
const THEME_WAIT_MS = 1500
const COUNTDOWN_MS = 20_000

const PROVISIONAL: readonly string[] = ['model-default', 'auto']
const SHELLS: readonly string[] = ['Bash', 'PowerShell']

const MARKS = { pending: '[ ]', in_progress: '[•]', completed: '[✓]' } as const

/** Reads the session's real title; returns whether it found one. */
async function refreshTitle($: EngineInterface): Promise<boolean> {
  try {
    const own = await $.store.get(`title:${await $.session.id()}`)
    if (typeof own === 'string') {
      await update($, title, () => own)
      return true
    }
    const { transcriptPath } = await $.session.info()
    if (!transcriptPath || !(await $.fs.exists(transcriptPath))) return false
    const { size } = await $.fs.stat(transcriptPath)
    const offset = Math.max(0, size - TAIL_BYTES)
    const found = titleIn(await $.fs.read(transcriptPath, { offset, length: TAIL_BYTES }))
    if (found) await update($, title, () => found)
    return found !== null
  } catch {
    return false
  }
}

/** Looks for the title during the turn, which may be long; does nothing if it is already known. */
async function followTitle($: EngineInterface): Promise<void> {
  for (const wait of TITLE_WAITS_MS) {
    if (await read($, title)) return
    await $.clock.sleep(wait)
    if (await refreshTitle($)) return
  }
}

async function repoAt($: EngineInterface, path: string): Promise<Repo | null> {
  const copy = await $.vcs.detect({ path }).catch(() => null)
  if (!copy) return null
  return { name: baseName(copy.root), branch: copy.branch, commit: (copy.revision ?? '').slice(0, 7) }
}

/** The repo of the session's folder and those directly inside it, each with its branch. */
async function refreshRepos($: EngineInterface): Promise<void> {
  const root = await $.session.root()
  const own = await repoAt($, root)
  const entries = await $.fs.list(root).catch(() => [])
  const folders = entries.filter(entry => entry.kind === 'dir' && !entry.name.startsWith('.')).slice(0, FOLDERS_CHECKED)
  const inner = await Promise.all(
    folders.map(async ({ name }) => {
      const path = `${root}/${name}`
      const isRepo = await $.fs.exists(`${path}/.git`).catch(() => false)
      return isRepo ? repoAt($, path) : null
    }),
  )
  const found = [own, ...inner].filter(repo => repo !== null)
  await update($, repos, () => found)
  await update($, branch, () => own?.branch ?? '')
}

/**
 * The conversation's real limit. Before the first turn the engine still answers with the model's, so
 * at the start the last one seen with that model is a better guess; after a turn it is final.
 */
async function refreshLimit($: EngineInterface, isAnswered: boolean): Promise<void> {
  const { context } = await $.session.usage({ breakdown: 'summary' })
  const found = context.breakdown
  if (!found) return
  const key = `limit:${found.model}`
  if (isAnswered) await $.store.set(key, found.rawMaxTokens)
  const isProvisional = !isAnswered && PROVISIONAL.includes(found.autocompactSource)
  const seen = isProvisional ? await $.store.get(key) : undefined
  await update($, limit, () => (typeof seen === 'number' ? seen : found.rawMaxTokens))
}

/**
 * Keeps what a missing figure would mean from now on. Claude Code doesn't let mods see a compaction, but
 * one is the only thing that drops the figure of a conversation already measured without switching to another.
 */
async function noteMeasured($: EngineInterface): Promise<void> {
  const { context } = await $.session.usage()
  if (context.tokens !== undefined) return void (await update($, unmeasured, () => 'compacted'))
  const rows = await $.session.messages({ last: 1 })
  const hasMessages = Array.isArray(rows) && rows.length > 0
  await update($, unmeasured, why => (!hasMessages ? 'new' : why === 'new' ? 'unknown' : why))
}

// The open /btw questions. Claude Code docks them in the panel's place, as tabs of it and with a
// different width: while there is any, the panel steps aside and then comes back.
const SIDE_CHAT = /^btw-\d+$/
const sideChats = new Set<string>()
// Those already closed. /btw only hides them, and would reopen them all with the next question.
const closedChats = new Set<string>()
let isPanelDue = false
// Between closing a question and opening its replacement, the panel must not show up.
let isReplacing = false
// Claude Code keeps at most 8 questions; an unread one stays unread until it is drawn.
const CLOSE_TRIES = 8
const READ_WAIT_MS = 120
let wasPinned = false
// Terminal width when /btw is typed: the engine only gives it at that moment.
let terminal = 0
// The same, for what is drawn beside and below the text box.
const sideChat = atom({ plugin: 'cedalion', key: 'sideChat' } as const, NO_CHAT, { shape: 'chat-3' })

// Updating the mod reloads it in the open sessions and empties the variables above: they are saved here.
const NOTHING_SAVED: SavedChats = { open: [], closed: [], isPanelDue: false, wasPinned: false, terminal: 0 }
const savedChats = atom({ plugin: 'cedalion', key: 'savedChats' } as const, NOTHING_SAVED, { shape: 'saved-1' })

async function saveChats($: EngineInterface): Promise<void> {
  const now = { open: [...sideChats], closed: [...closedChats], isPanelDue, wasPinned, terminal }
  await update($, savedChats, () => now).catch(() => undefined)
}

// What is saved ends with the process, so it always describes this terminal.
async function recoverChats($: EngineInterface): Promise<void> {
  const saved = await read($, savedChats)
  for (const id of saved.closed) closedChats.add(id)
  for (const id of saved.open) sideChats.add(id)
  if (sideChats.size === 0) return
  isPanelDue = saved.isPanelDue
  wasPinned = saved.wasPinned
  terminal = saved.terminal
}

async function openPane($: EngineInterface, name: string): Promise<{ isPlaced: boolean }> {
  if (sideChats.size > 0) {
    isPanelDue = true
    return { isPlaced: false }
  }
  return $.ui.open({ id: PANE, title: name, backgroundColor: COLORS.pane, columns: PANE_COLUMNS })
}

const isPanelPlaced = async ($: EngineInterface): Promise<boolean> =>
  (await $.ui.panes()).some(pane => pane.id === PANE && pane.isPlaced)

async function setPanelAside($: EngineInterface, id: string): Promise<void> {
  const isFirst = sideChats.size === 0
  sideChats.add(id)
  if (!isFirst || isReplacing) return
  // Also if it is waiting undrawn for lack of room: it would show up when the window is widened.
  isPanelDue = (await $.ui.panes()).some(pane => pane.id === PANE)
  if (!isPanelDue) return
  // Closing it erases that it was pinned in a narrow window.
  wasPinned = await read($, isPinned)
  await $.ui.close({ id: PANE })
}

async function bringPanelBack($: EngineInterface, id: string, name: string): Promise<void> {
  if (!sideChats.delete(id)) return
  await restorePanel($, name)
}

async function restorePanel($: EngineInterface, name: string): Promise<void> {
  if (sideChats.size > 0 || isReplacing) return
  await update($, sideChat, () => NO_CHAT)
  if (!isPanelDue) return
  isPanelDue = false
  await update($, isPinned, () => wasPinned)
  wasPinned = false
  await openPane($, name)
}

/**
 * When the mod is first installed, Claude Code only places the panel by itself in terminals of 144
 * columns or more; in the rest it opens with the first message. After that, the person decides.
 */
export async function openFirstPane($: EngineInterface, name: string, isStart: boolean): Promise<void> {
  const isKnown = (await $.store.get('panelShown')) === true
  if (!isStart && (isKnown || (await read($, columns)) < ROOMY_COLUMNS)) return
  const { isPlaced } = await openPane($, name)
  if (isPlaced && !isKnown) await $.store.set('panelShown', true)
}

async function refreshServers($: EngineInterface): Promise<void> {
  const tools = await $.tool.list()
  await update($, mcp, () => mcpSummary(tools.map(tool => tool.name)))
}

/** Servers connect little by little when the session opens. */
async function followServers($: EngineInterface): Promise<void> {
  for (const wait of SERVER_WAITS_MS) {
    await $.clock.sleep(wait)
    await refreshServers($)
  }
}

/** Opens one list and closes the other; closes it if it was open. Remembered between sessions. */
async function toggleSection($: EngineInterface, name: Section): Promise<void> {
  const chosen = (await read($, section)) === name ? 'none' : name
  await update($, section, () => chosen)
  await $.store.set('section', chosen)
}

async function restoreSection($: EngineInterface): Promise<void> {
  const saved = await $.store.get('section')
  if (saved === 'git' || saved === 'mcp' || saved === 'none') await update($, section, () => saved)
}

/**
 * A mod can't choose a custom theme, but it can open the picker: it does so only once, the first time
 * the mod runs, if its theme isn't set.
 */
async function offerTheme($: EngineInterface): Promise<void> {
  const theme = (await $.config.list()).find(row => row.key === 'theme')
  if (!theme || theme.isLocked || !needsThemeHint(theme.value, 1)) return
  if (await $.store.get('themeOffered')) return
  await $.store.set('themeOffered', true)
  await $.clock.sleep(THEME_WAIT_MS)
  await $.command.run({ command: 'theme' })
}

/** Counts sessions: the welcome screen only suggests the theme in the first few. */
async function countSession($: EngineInterface): Promise<void> {
  const seen = Number((await $.store.get('sessions')) ?? 0)
  if (seen <= HINTED_SESSIONS) await $.store.set('sessions', seen + 1)
}

export function registerSidebar(on: On, texts: Texts): void {
  const limitNames: Record<string, string> = { five_hour: texts.session, seven_day: texts.week }

  on('session.start', async ($, e, next) => {
    if (e.isInteractive) {
      await recoverChats($).catch(() => undefined)
      // Without `immediate` they wait for the turn to end. /subagents does wait: its text isn't drawn until
      // then anyway, and a queued row at least shows it is coming. So does /lang, which may reload the mod.
      await $.command.register({ name: 'panel', description: texts.panelHelp, immediate: true })
      await $.command.register({ name: 'subagents', description: texts.agentsHelp })
      await $.command.register({ name: 'title', description: texts.titleHelp, immediate: true })
      await $.command.register({ name: 'lang', description: texts.langHelp })
      await $.command.register({ name: 'timeline', description: texts.timelineHelp, immediate: true })
      void countSession($).catch(() => undefined)
      void restoreSection($).catch(() => undefined)
      void offerTheme($).catch(() => undefined)
      void refreshRepos($).catch(() => undefined)
      void refreshTitle($)
      void followServers($).catch(() => undefined)
      void refreshLimit($, false).catch(() => undefined)
      void noteMeasured($).catch(() => undefined)
      void openFirstPane($, texts.session, true).catch(() => undefined)
      // Keeps the time left of the usage limits moving while nothing else happens.
      $.clock.every(COUNTDOWN_MS, () => update($, ticks, n => n + 1))
    }
    return next(e)
  })

  // /resume, /clear and the like switch conversations without repeating `session.start`.
  on('session.load', async ($, e, next) => {
    const loaded = await next(e)
    if (loaded.skip !== undefined) return loaded
    closedChats.clear()
    await saveChats($)
    await update($, title, () => '')
    await update($, firstMessage, () => '')
    await update($, unmeasured, () => 'new')
    void noteMeasured($).catch(() => undefined)
    // What is kept in `$.state` belongs to each conversation: a new one starts without its limit.
    void refreshLimit($, false).catch(() => undefined)
    // Another conversation has other messages.
    await $.ui.close({ id: TIMELINE }).catch(() => undefined)
    void refreshTitle($)
    return loaded
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await update($, firstMessage, first => first || provisionalTitle(e.text))
      void followTitle($).catch(() => undefined)
    }
    return next(e)
  })

  on('command.run', { command: 'lang' }, async ($, e) => {
    const value = e.args.trim().toLowerCase()
    if (!(value in LANGUAGES)) return { text: texts.langUse }
    const { deny } = await $.config.set({ key: 'cedalion.language', value })
    return { text: deny === undefined ? `✓ ${value}` : `${texts.langFailed} ${deny}` }
  })

  on('command.run', { command: 'title' }, async ($, e) => {
    const name = e.args.trim().slice(0, 120)
    const key = `title:${await $.session.id()}`
    if (name) {
      await $.store.set(key, name)
      await update($, title, () => name)
      return { text: `✓ ${name}`, isTextDisplayOnly: true }
    }
    await $.store.delete(key)
    await update($, title, () => '')
    await refreshTitle($)
    return { text: texts.titleReset, isTextDisplayOnly: true }
  })

  on('command.run', { command: 'rename' }, async ($, e, next) => {
    const renamed = await next(e)
    void $.clock.sleep(500).then(() => refreshTitle($)).catch(() => undefined)
    return renamed
  })

  // It applies right away, also in the middle of a turn: waiting for the end would leave the old limit.
  on('command.run', { command: 'autocompact' }, async ($, e, next) => {
    const done = await next(e)
    // With a measured conversation the engine already answers with the real limit.
    const isAnswered = (await read($, unmeasured)) === 'compacted'
    await refreshLimit($, isAnswered).catch(() => undefined)
    return done
  })

  // When /mcp closes there may be new or newly authenticated servers.
  on('command.run', { command: 'mcp' }, async ($, e, next) => {
    const done = await next(e)
    void refreshServers($).catch(() => undefined)
    return done
  })

  on('ui.open', async ($, e, next) => {
    if (!SIDE_CHAT.test(e.id)) return next(e)
    // It ends by focusing the right one (the new question, or the last with bare /btw): only that one returns.
    if (closedChats.has(e.id) && !e.focus) return { value: { isPlaced: false, reason: 'closed' } }
    closedChats.delete(e.id)
    await setPanelAside($, e.id).catch(() => undefined)
    // The panel's width: that way its footer fits below /btw in the same windows, also if they are
    // narrowed later, because another plugin's open panel can't be resized. 0 if it never docks.
    const asked = terminal > 0 ? PANE_COLUMNS : 0
    if (asked > 0) await update($, sideChat, () => ({ terminal, asked, isPanelDue }))
    const opened = await next(asked > 0 ? { ...e, columns: asked } : e)
    if (!opened.value?.isPlaced) await bringPanelBack($, e.id, texts.session).catch(() => undefined)
    await saveChats($)
    return opened
  })

  on('command.run', { command: 'btw' }, async ($, e, next) => {
    terminal = e.presentation.isFullscreen ? e.presentation.columns : 0
    if (sideChats.size === 0) return next(e)
    // With one open, the new one would go to another tab: a bare `/btw` closes the current one first.
    const isQuestion = e.args.trim() !== ''
    isReplacing = isQuestion
    try {
      let closed = await next({ ...e, args: '' })
      // If another finished replying while hidden, a bare `/btw` shows it instead of closing: try again.
      for (let tries = 1; sideChats.size > 0 && tries < CLOSE_TRIES; tries += 1) {
        await $.clock.sleep(READ_WAIT_MS)
        closed = await next({ ...e, args: '' })
      }
      return isQuestion ? await next(e) : closed
    } finally {
      isReplacing = false
      await restorePanel($, texts.session).catch(() => undefined)
      await saveChats($)
    }
  })

  on('ui.close', async ($, e, next) => {
    const closed = await next(e)
    if (!sideChats.has(e.id)) return closed
    closedChats.add(e.id)
    await bringPanelBack($, e.id, texts.session).catch(() => undefined)
    await saveChats($)
    return closed
  })

  on('command.run', { command: 'panel' }, async $ => {
    if (sideChats.size > 0) {
      isPanelDue = !isPanelDue
      await update($, sideChat, chat => ({ ...chat, isPanelDue }))
      await saveChats($)
      return { text: isPanelDue ? texts.panelLater : texts.panelClosed, isTextDisplayOnly: true }
    }
    if (await isPanelPlaced($)) {
      await $.ui.close({ id: PANE })
      await update($, dock, () => 0)
      return { text: texts.panelClosed, isTextDisplayOnly: true }
    }
    const width = await read($, columns)
    await update($, isPinned, () => width > 0 && width < ROOMY_COLUMNS)
    await update($, isAutoHidden, () => false)
    await openPane($, texts.session)
    return { text: texts.panelOpen, isTextDisplayOnly: true }
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError) return ran

    if (!e.agentId && e.tool === 'TaskCreate') {
      const { task } = ran.result as { task?: { id: string; subject: string } }
      if (task) {
        const todo: Todo = { id: task.id, text: task.subject, status: 'pending' }
        await update($, todos, list => [...list.filter(one => one.id !== todo.id), todo])
      }
    } else if (!e.agentId && e.tool === 'TaskUpdate') {
      const { taskId, status, subject } = e as unknown as {
        taskId: string
        status?: Todo['status'] | 'deleted'
        subject?: string
      }
      await update($, todos, list =>
        status === 'deleted'
          ? list.filter(one => one.id !== taskId)
          : list.map(one =>
              one.id === taskId
                ? { ...one, status: status ?? one.status, text: subject ?? one.text }
                : one,
            ),
      )
    } else if (!e.agentId && e.tool === 'TodoWrite') {
      const { newTodos } = ran.result as { newTodos?: { content: string; status: Todo['status'] }[] }
      if (newTodos) {
        await update($, todos, () =>
          newTodos.map((one, id) => ({ id: String(id), text: one.content, status: one.status })),
        )
      }
    }

    if (SHELLS.includes(e.tool) && /\bgit\b/.test(String((e as { command?: unknown }).command))) {
      void refreshRepos($).catch(() => undefined)
    }
    await update($, ticks, n => n + 1)
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    void refreshRepos($).catch(() => undefined)
    void refreshServers($).catch(() => undefined)
    void refreshLimit($, true).catch(() => undefined)
    await update($, ticks, n => n + 1)
    // The automatic title may be saved a little after the first turn.
    void refreshTitle($).then(async isFound => {
      if (isFound) return
      await $.clock.sleep(TITLE_RETRY_MS)
      await refreshTitle($)
    })
    return done
  })

  // The figures are those of the last response in this session: usage spent elsewhere shows up with the next.
  on('session.measure', async ($, e, next) => {
    const measured = await next(e)
    if (e.context.tokens !== undefined) await update($, unmeasured, () => 'compacted')
    await update($, ticks, n => n + 1)
    return measured
  })

  on('ui.message', { element: 'section-git' }, async ($, e, next) => {
    await toggleSection($, 'git')
    return next(e)
  })

  on('ui.message', { element: 'section-mcp' }, async ($, e, next) => {
    await toggleSection($, 'mcp')
    return next(e)
  })

  on('ui.message', { element: 'ruler' }, async ($, e, next) => {
    const { width, isDocked } = e.data as { width?: unknown; isDocked?: unknown }
    if (typeof width === 'number') await update($, dock, () => width)
    if (isDocked === true) {
      await update($, isPinned, () => false)
    } else if (isDocked === false && !(await read($, isPinned))) {
      // It no longer fits beside the chat and the engine moved it above the text box: hide it.
      await $.ui.close({ id: PANE })
      await update($, isAutoHidden, () => true)
    }
    return next(e)
  })

  on('ui.message', { element: 'gauge' }, async ($, e, next) => {
    const data = e.data as { free?: unknown; columns?: unknown }
    const { free: room, columns: width } = data
    if (typeof room === 'number') await update($, free, () => room)
    if (typeof width === 'number') {
      await update($, columns, () => width)
      if (width >= ROOMY_COLUMNS && (await read($, isAutoHidden))) {
        await update($, isAutoHidden, () => false)
        await openPane($, texts.session)
      }
    }
    return next(e)
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    const closed = await next(e)
    await update($, dock, () => 0)
    await update($, isPinned, () => false)
    return closed
  })

  // Continues the panel beside the text box, down to the bottom edge.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const chat = await read($, sideChat)
    const width = chat.asked > 0
      ? chatWidth(chat, e.viewport?.columns ?? 0, e.props.maxColumns)
      : await read($, dock)
    if (e.surface !== 'terminal' || width === 0 || e.props.maxColumns < width + 1) return next(e)
    if (chat.asked === 0 && !(await isPanelPlaced($))) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const [root, version, home] = await Promise.all([
      $.session.root(),
      $.session.version(),
      $.env.get('USERPROFILE'),
    ])

    return (
      <Box height={FOOT_ROWS} width={width + 1}>
        {/* Only the left border is visible: that way it uses the same dimmed stroke as the panel. */}
        <Box width={1} height={FOOT_ROWS} flexShrink={0} overflow="hidden" backgroundColor={COLORS.pane}>
          <Box
            width={4}
            height={FOOT_ROWS + 1}
            flexShrink={0}
            borderStyle="single"
            borderDimColor
            backgroundColor={COLORS.pane}
          />
        </Box>
        <Box
          width={width}
          flexDirection="column"
          justifyContent="flex-end"
          backgroundColor={COLORS.pane}
          paddingX={2}
          paddingBottom={1}
          rowGap={chat.isPanelDue ? 0 : 1}
        >
          {chat.isPanelDue ? (
            <Box paddingBottom={1}>
              <Text color={COLORS.muted} wrap="truncate-end">
                <Text color={COLORS.accent}>/btw</Text> {texts.panelBack}
              </Text>
            </Box>
          ) : null}
          <Text color={COLORS.muted} wrap="truncate-start">{tilde(root, home)}</Text>
          <Text color={COLORS.muted} wrap="truncate-end">
            <Text color={COLORS.accent}>●</Text> <Text bold color={COLORS.text}>Claude Code</Text>{' '}
            {version.version}
          </Text>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)

    const { Box, Client, Text } = $.ui.resolve(e)
    const [name, first, servers, copies, opened, list, usage, now, known, limitTokens, pinned, why] = await Promise.all([
      read($, title),
      read($, firstMessage),
      read($, mcp),
      read($, repos),
      read($, section),
      read($, todos),
      $.session.usage(),
      $.clock.now(),
      read($, dock),
      read($, limit),
      read($, isPinned),
      read($, unmeasured),
      read($, ticks),
    ])
    const { tokens = 0, window } = usage.context
    // Without a figure, 0 would be false unless the conversation is new.
    const missing = usage.context.tokens === undefined && why !== 'new' ? texts.unmeasured[why] : undefined
    const max = limitTokens || window
    const percent = share(tokens, max)
    const width = Math.max(10, e.props.bodyColumns - 4)
    const filled = Math.min(width, Math.round((percent / 100) * width))
    const isInline = e.props.placement === 'inline'
    const limits = usage.rateLimits
    const shownTodos = list.slice(isInline ? -4 : -TODO_ROWS)
    const block = (count: number) => (count > 0 ? count + 2 : 0)
    const freeRows = e.props.scroll.bodyRows - HEAD_ROWS
      - block(limits.length) - block(shownTodos.length) - (copies.length > 0 ? 2 : 0)
    const listRows = opened === 'git' ? copies.length * 2 : servers.active.length + (servers.signedOut > 0 ? 1 : 0)
    // The scrolling area takes all the free height: only used if the list doesn't fit.
    const isScrolled = !isInline && listRows > freeRows && freeRows >= LEAST_LIST_ROWS
    const overflowY = isScrolled ? 'scroll' : undefined

    const heading = (id: Section, label: string, count: number) => (
      <Client
        key={`section-${id}`}
        module="./heading.tsx"
        props={{ label, count, isOpen: opened === id }}
        width="100%"
        height={1}
      />
    )

    return (
      <Box flexDirection="column" paddingX={2} rowGap={1}>
        <Box position="absolute" top={0} left={0} width={e.props.bodyColumns} height={1}>
          <Client
            key="ruler"
            module="./ruler.tsx"
            props={{ isDocked: e.props.placement === 'dock', known, isPinned: pinned }}
            width="100%"
            height={1}
          />
        </Box>
        <Box paddingTop={isInline ? 0 : 1}>
          <Text bold color={COLORS.text} maxLines={2}>{name || first || texts.newSession}</Text>
        </Box>

        <Box flexDirection="column">
          <Text bold color={COLORS.text}>{texts.context}</Text>
          <Text color={COLORS.muted}>
            {missing ?? `${tokens.toLocaleString('en-US')} ${texts.of} ${Math.round(max / 1000)}K tokens`}
          </Text>
          <Text wrap="truncate-end">
            <Text color={percent >= 80 ? COLORS.error : COLORS.accent}>{'━'.repeat(filled)}</Text>
            <Text color={COLORS.faint}>{'━'.repeat(width - filled)}</Text>
          </Text>
          <Text color={COLORS.muted}>
            {missing ? texts.measuredLater : `${percent}% ${texts.used}`}{usage.cost ? ` · $${usage.cost.usd.toFixed(2)}` : ''}
          </Text>
        </Box>

        {limits.length > 0 && !isInline ? (
          <Box flexDirection="column">
            <Text bold color={COLORS.text}>{texts.limits}</Text>
            {limits.map(limit => {
              const left = until(limit.resetsAt, now)
              return (
                <Box justifyContent="space-between" columnGap={1}>
                  <Text color={COLORS.muted}>{limitNames[limit.kind] ?? limit.kind}</Text>
                  <Text color={COLORS.muted}>
                    <Text color={limit.percentUsed >= 80 ? COLORS.error : COLORS.text}>
                      {Math.round(limit.percentUsed)}%
                    </Text>
                    {left ? ` · ${left}` : ''}
                  </Text>
                </Box>
              )
            })}
          </Box>
        ) : null}

        {shownTodos.length > 0 ? (
          <Box flexDirection="column">
            <Text bold color={COLORS.text}>
              {texts.tasks} <Text color={COLORS.muted}>
                {list.filter(one => one.status === 'completed').length}/{list.length}
              </Text>
            </Text>
            {shownTodos.map(todo => (
              <Text
                color={todo.status === 'in_progress' ? COLORS.accent : COLORS.muted}
                wrap="truncate-end"
              >
                {MARKS[todo.status]} {todo.text}
              </Text>
            ))}
          </Box>
        ) : null}

        {/* The right margin of each list is for the bar the engine draws on hover. */}
        {copies.length > 0 ? (
          <Box flexDirection="column">
            {heading('git', 'Git', copies.length)}
            {opened === 'git' ? (
              <Box flexDirection="column" marginRight={-2} paddingRight={2} overflowY={overflowY}>
                {copies.map(repo => {
                  const line = repo.branch ?? `${texts.detached} (${repo.commit})`
                  return (
                    <Box flexDirection="column" paddingLeft={2}>
                      <Text color={COLORS.muted}>{cut(repo.name, width - 2)}</Text>
                      <Text color={repo.branch ? COLORS.second : COLORS.dim}>
                        {/* Box-drawing strokes: every font has them and they never turn into an emoji. */}
                        <Text color={COLORS.dim}>{repo.branch ? '├╴' : '  '}</Text>{branchLine(line, width - 4)}
                      </Text>
                    </Box>
                  )
                })}
              </Box>
            ) : null}
          </Box>
        ) : null}

        <Box flexDirection="column">
          {heading('mcp', 'MCP', servers.active.length)}
          {opened === 'mcp' ? (
            <Box flexDirection="column" marginRight={-2} paddingRight={2} overflowY={overflowY}>
              {servers.active.map(server => (
                <Text color={COLORS.muted} wrap="truncate-end">
                  {'  '}<Text color={COLORS.added}>●</Text> {server}
                </Text>
              ))}
              {servers.signedOut > 0 ? (
                <Text color={COLORS.dim} wrap="truncate-end">{'  '}○ {servers.signedOut} {texts.signedOut}</Text>
              ) : null}
              {servers.active.length + servers.signedOut === 0 ? (
                <Text color={COLORS.muted}>{'  '}{texts.none}</Text>
              ) : null}
            </Box>
          ) : null}
        </Box>
      </Box>
    )
  })
}
