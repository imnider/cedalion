import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { agentReport } from '../hooks/agents'
import { createLedger, stillQueued } from '../hooks/queue'
import { frameAt, LOOP_TICKS, STAGE } from '../hooks/stage'
import { LANGUAGES } from '../hooks/texts'
import { baseName, branchLine, callOutput, chatRow, chatWidth, needsThemeHint, footerColumns, hintParts, mcpSummary, modeByFree, mentions, modelName, moveBy, place, promptsIn, provisionalTitle, share, tilde, titleIn, windowOf } from '../hooks/tools'

const call = {
  tool_use_id: 't1',
  tool: 'Bash',
  input: { command: 'git   status' },
  isRunning: false,
  isErrored: false,
  isInterrupted: false,
}

test('a known tool is drawn compact', async ($, on) => {
  on('session.root', () => ({ value: '/demo' }))
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'ToolUse', requestId: 't1', props: call,
  })
  expect((await ui.find({ type: 'Text', text: /git status/ }))?.text).toBe('$ git status')
  await ui.unmount()
})

test('ctrl+o and unknown tools are left to the engine', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  for (const props of [{ ...call, isExpanded: true }, { ...call, tool: 'Monitor' }]) {
    const ui = await $.ui.mount({
      plugin: 'cedalion', surface: 'terminal', component: 'ToolUse', requestId: 't1', props,
    })
    expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
    await ui.unmount()
  }
})

test('the welcome screen shows model and folder', async $ => {
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Welcome', requestId: 'site:welcome',
    props: { version: '9.9.9', model: 'Model X', plan: 'Plan', cwd: '~/demo', agent: null, isLive: true },
  })
  expect(await ui.find({ type: 'Text', text: /Model X/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /~\/demo/ })).toBeDefined()
  await ui.unmount()
})

test("a group lists its calls with short paths and passes if it doesn't know them all", async ($, on) => {
  on('session.root', () => ({ value: '/demo' }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const read = { ...call, tool: 'Read', input: { file_path: '/demo/src/a.ts' } }
  const base = { isActive: false, isExpanded: false, isCallsOnly: true }
  const site = {
    plugin: 'cedalion', surface: 'terminal', component: 'ToolGroup', requestId: 'g1',
  } as const

  const known = await $.ui.mount({ ...site, props: { ...base, calls: [read, call] } })
  expect((await known.find({ type: 'Text', text: /Read/ }))?.text).toBe('→ Read src/a.ts')
  await known.unmount()

  const mixed = await $.ui.mount({ ...site, props: { ...base, calls: [read, { ...call, tool: 'Monitor' }] } })
  expect((await mixed.find({ type: 'Text' }))?.text).toBe('engine')
  await mixed.unmount()
})

test('the panel shows tasks and active MCP servers', { options: { language: 'es' } }, async ($, on) => {
  const saved: unknown[] = []
  on('store.set', (_, e) => {
    saved.push([e.key, e.value])
    return { value: undefined }
  })
  on('session.root', () => ({ value: '/demo' }))
  on('agent.list', () => ({ value: [] }))
  on('clock.now', () => ({ value: 0 }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000, tokens: 50000, percent: 25 }, rateLimits: [{ kind: 'five_hour', percentUsed: 12, resetsAt: '1970-01-01T03:18:00Z' }] },
  }))
  on('tool.call', (_, e) => {
    if (e.tool === 'TaskCreate') return { result: { task: { id: '1', subject: 'Try it' } } } as never
    return { result: { success: true } } as never
  })

  await $.tool.call({ tool: 'TaskCreate', subject: 'Try it', description: 'x' })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'completed' })

  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Pane', requestId: 'cedalion',
    props: {
      title: 'Session', isFocused: false, bodyColumns: 40, placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 }, view: {},
    },
  })
  expect(await ui.find({ type: 'Text', text: /Ninguno activo/ })).toBeUndefined()
  await ui.pointer({ type: 'down', x: 2, y: 0, button: 'left', in: 'section-mcp' })
  expect(await ui.find({ type: 'Text', text: /Ninguno activo/ })).toBeDefined()
  await ui.pointer({ type: 'down', x: 2, y: 0, button: 'left', in: 'section-mcp' })
  expect(await ui.find({ type: 'Text', text: /Ninguno activo/ })).toBeUndefined()
  expect(JSON.stringify(saved)).toBe('[["section","mcp"],["section","none"]]')
  expect(await ui.find({ type: 'Text', text: /\[✓\] Try it/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /25% usado/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^12% · 3h 18m$/ })).toBeDefined()
  await ui.unmount()
})

test('the title appears during the turn and survives a rejected switch', async ($, on) => {
  let isSaved = false
  let isShort = true
  on('store.get', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'a' }))
  on('session.info', () => ({ value: { transcriptPath: '/t/a.jsonl' } }) as never)
  on('fs.exists', () => ({ value: true }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 10, mtimeMs: 0 } }) as never)
  on('fs.read', () => ({ value: isSaved ? '{"type":"ai-title","aiTitle":"First title"}' : '' }) as never)
  on('clock.now', () => ({ value: 0 }))
  on('clock.sleep', () => {
    isSaved = !isShort
    return { value: undefined }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  // The simulator doesn't support an accepted switch: /resume and /clear are checked in a real session.
  on('session.load', () => ({ skip: 'no' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [] } }))
  const shown = async (text: RegExp) => {
    const ui = await $.ui.mount({
      plugin: 'cedalion', surface: 'terminal', component: 'Pane', requestId: 'cedalion',
      props: {
        title: 'x', isFocused: false, bodyColumns: 40, placement: 'dock',
        scroll: { offset: 0, bodyRows: 30 }, view: {},
      },
    })
    let isFound = false
    for (let i = 0; i < 50 && !isFound; i += 1) {
      isFound = (await ui.find({ type: 'Text', text })) !== undefined
    }
    await ui.unmount()
    return isFound
  }

  expect(await shown(/^New session$/)).toBe(true)
  await $.turn.start({ text: 'hello', turnId: 't1' })
  expect(await shown(/^hello$/)).toBe(true)
  isShort = false
  await $.turn.start({ text: 'explain this', turnId: 't2' })
  expect(await shown(/^First title$/)).toBe(true)
  await $.session.load({ id: 'b' })
  expect(await shown(/^First title$/)).toBe(true)
})

test("a command's output is drawn without escape sequences", async $ => {
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'ToolResult', requestId: 't1',
    props: {
      tool_use_id: 't1', tool: 'Bash', isErrored: false,
      output: { stdout: '\x1b[31mred\x1b[0m\n', stderr: '', interrupted: false },
    },
  })
  expect((await ui.find({ type: 'Text', text: /red/ }))?.text).toBe('red')
  await ui.unmount()
})

test('the title comes from the transcript and /rename wins', async () => {
  const auto = '{"type":"ai-title","aiTitle":"Automatic","sessionId":"x"}'
  const custom = '{"type":"custom-title","customTitle":"Mine","sessionId":"x"}'
  expect(titleIn(`cut"}\n${auto}\n{"type":"ai-ti`)).toBe('Automatic')
  expect(titleIn(`${custom}\n${auto}`)).toBe('Mine')
  expect(titleIn('{"type":"user"}')).toBe(null)
})

test('without an automatic title the first message is used, unless it is a command', async () => {
  expect(provisionalTitle(' Hi\nhow are you? ')).toBe('Hi how are you?')
  expect(provisionalTitle('/init')).toBe('')
  expect(provisionalTitle('<task-notification>')).toBe('')
  expect(provisionalTitle('a'.repeat(200)).length).toBe(60)
})

test('/timeline lists only what the person wrote', async () => {
  const rows = [
    { role: 'user', text: ' Hi\nhow are you? ', uuid: 'a' },
    { role: 'assistant', text: 'Fine', uuid: 'b' },
    { role: 'user', text: '', uuid: 'c', toolResults: [{}] },
    { role: 'user', text: '<task-notification>x', uuid: 'd' },
    { role: 'user', text: '[Request interrupted by user]', uuid: 'e' },
    { role: 'user', text: 'Go on', uuid: 'f' },
  ]
  expect(JSON.stringify(promptsIn(rows))).toBe('[{"id":"a","text":"Hi how are you?"},{"id":"f","text":"Go on"}]')
})

test('the message list moves within bounds and keeps the chosen one in view', async () => {
  expect(['up', 'down', 'home', 'end', 'pageup', 'x'].map(key => String(moveBy(key, 1, 3))).join()).toBe('0,2,0,2,0,null')
  expect(moveBy('up', 0, 3)).toBe(0)
  expect(moveBy('up', 0, 0)).toBe(null)
  for (let index = 0; index < 50; index += 1) {
    const { start, end } = windowOf(50, index, 9)
    expect(end - start === 9 && start <= index && index < end && start >= 0 && end <= 50).toBe(true)
  }
  expect(JSON.stringify(windowOf(3, 2, 9))).toBe('{"start":0,"end":3}')
})

test('/timeline opens the list with the last message chosen', { options: { language: 'es' } }, async ($, on) => {
  const done: string[] = []
  on('session.messages', () => ({
    value: [
      { role: 'user', text: 'First', toolUses: [], uuid: 'a' },
      { role: 'user', text: 'Second', toolUses: [], uuid: 'b' },
    ],
  }))
  on('ui.open', (_, e) => {
    done.push(`open ${e.id}`)
    return { value: { isPlaced: true } }
  })
  await $.command.run({ command: 'timeline', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Pane', requestId: 'cedalion-timeline',
    props: {
      title: 'x', isFocused: true, bodyColumns: 36, placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 }, view: {},
    },
  })
  expect(await ui.find({ type: 'Text', text: /2\/2/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^First$/ })).toBeDefined()
  // The simulator has no conversation to scroll: the jump is checked in a real session.
  expect(done.join()).toBe('open cedalion-timeline')
  await ui.unmount()
})

test('grouped output includes the text of an error', async () => {
  const failed = callOutput({ tool: 'Bash', input: {}, output: 'Exit code 1\n\nfatal' })
  expect(failed.join('|')).toBe('Exit code 1|fatal')
  expect(callOutput({ tool: 'Read', input: {}, output: 'x' }).length).toBe(0)
})

test('readable model and mentions in the draft', async () => {
  expect(modelName('claude-haiku-5-5')).toBe('Haiku 5.5')
  expect(modelName('claude-opus-5-6[1m]')).toBe('Opus 5.6')
  expect(modelName('claude-haiku-4-20250101')).toBe('Haiku 4')
  expect(modelName('other')).toBe('other')
  expect(JSON.stringify(mentions('/plan look @a.ts or x@y.com'))).toBe(
    '[{"start":0,"end":5},{"start":11,"end":16}]',
  )
})

test('mode line and home folder', async () => {
  expect(hintParts('(shift+tab to cycle) · esc to interrupt · ← for agents').join('|')).toBe('')
  expect(hintParts('esc to interrupt · ↓ to manage').join('|')).toBe('↓ to manage')
  expect(tilde('C:\\Users\\x', 'C:\\Users\\x')).toBe('~')
  expect(place('/a', undefined, 'main')).toBe('/a:main')
  expect(baseName('C:\\x\\my-repo\\')).toBe('my-repo')
  expect(tilde('c:\\Users\\x\\dev', 'C:\\Users\\x')).toBe('~\\dev')
  expect(tilde('C:\\Users\\xy', 'C:\\Users\\x')).toBe('C:\\Users\\xy')
})

test('English changes the texts and /lang saves the option', { options: { language: 'en' } }, async ($, on) => {
  const written: unknown[] = []
  on('config.set', (_, e) => {
    written.push([e.key, e.value])
    return { value: e.value }
  })
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Welcome', requestId: 'site:welcome',
    props: { version: '9.9.9', model: 'X', plan: '', cwd: '~', agent: null, isLive: true },
  })
  expect(await ui.find({ type: 'Text', text: /Claude/ })).toBeDefined()
  await ui.unmount()
  await $.command.run({ command: 'lang', args: 'es' } as never)
  expect(JSON.stringify(written)).toBe('[["cedalion.language","es"]]')
})

test("the welcome screen suggests the theme only at first and if it isn't set", async () => {
  expect(needsThemeHint('dark', 1)).toBe(true)
  expect(needsThemeHint('dark', 4)).toBe(false)
  expect(needsThemeHint('custom:cedalion', 1)).toBe(false)
  expect(needsThemeHint('custom:cedalion:cedalion', 1)).toBe(false)
})

test('the mode is inferred from what was measured in a real terminal', async () => {
  const seen = (columns: number, isDocked: boolean, free: number) =>
    modeByFree(footerColumns(columns, isDocked), free)?.id ?? null
  const all = 'auto,default,acceptEdits,plan'
  expect([70, 69, 68, 71].map(free => seen(93, true, free)).join()).toBe(all)
  expect([140, 139, 138, 141].map(free => seen(163, true, free)).join()).toBe(all)
  expect([66, 65, 64, 67].map(free => seen(88, false, free)).join()).toBe(all)
  // At 74 columns, auto and manual are equally wide: no guessing.
  expect([52, 50, 53].map(free => String(seen(74, false, free))).join()).toBe('null,acceptEdits,plan')
  expect(seen(93, true, 0)).toBe(null)
  expect(seen(93, true, 60)).toBe(null)
})

test('the footer is as wide as /btw, also if the window changes or it is dragged', async () => {
  const chat = { terminal: 150, asked: 49 }
  expect(chatWidth(chat, 100, 50)).toBe(49)
  // Not docked yet, the conversation takes the whole window.
  expect(chatWidth(chat, 150, 50)).toBe(0)
  // Window at 170 columns; panel dragged to 40; window and panel at once: unknown.
  expect(chatWidth(chat, 120, 56)).toBe(49)
  expect(chatWidth(chat, 109, 50)).toBe(40)
  expect(chatWidth(chat, 90, 56)).toBe(0)
})

test('with /btw, the mode row is as wide as the status line reports', async () => {
  const chat = { terminal: 150, asked: 36 }
  expect(chatRow(chat, { row: 0, beside: 0 }, 113)).toBe(108)
  // Window shrunk to 113 columns, with /btw above the text box: the measurement wins.
  expect(chatRow(chat, { row: 109, beside: 113 }, 113)).toBe(109)
  expect(chatRow(chat, { row: 109, beside: 113 }, 90)).toBe(0)
})

test('a message goes from queued to read even if the engine changes its id', async () => {
  const ledger = createLedger()
  const sent = [{ text: 'go on', turnId: 't1', isHeld: false }, { text: 'wait', turnId: 't1', isHeld: true }]
  expect(ledger.isQueued('old', 'go on', [])).toBe(false)
  expect(['a', 'b', 'old'].map(id => ledger.isQueued(id, 'go on ', sent)).join()).toBe('true,true,false')

  const left = stillQueued(sent, 't1')
  expect(left.map(item => item.text).join()).toBe('wait')
  expect(stillQueued(sent, 't2').length).toBe(0)
  expect(ledger.isQueued('c', 'go on', left)).toBe(false)

  expect(ledger.isQueued('d', '/list-agents', [])).toBe(true)
  expect(ledger.isQueued('e', "/tmp/a.txt won't open", [])).toBe(false)
  ledger.submit('/my-skill')
  expect(ledger.isQueued('f', '/my-skill', [])).toBe(false)
})

test('MCP servers are split between active and signed out', async () => {
  const tools = [
    'Bash', 'mcp__kb__search', 'mcp__claude_ai_Google_Drive__authenticate', 'mcp__claude_ai_Google_Drive__search',
    'mcp__claude_ai_Slack__authenticate', 'mcp__claude_ai_Slack__complete_authentication',
    'mcp__plugin_gitlab_gitlab__authenticate', 'mcp__claude-artifacts__guide',
  ]
  expect(JSON.stringify(mcpSummary(tools))).toBe('{"active":["Google Drive","kb"],"signedOut":2}')
})

test('the panel redraws its usage limits when the engine measures them', async ($, on) => {
  let percentUsed = 12
  on('clock.now', () => ({ value: 0 }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000 }, rateLimits: [{ kind: 'five_hour', percentUsed }] },
  }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Pane', requestId: 'cedalion',
    props: {
      title: 'x', isFocused: false, bodyColumns: 40, placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 }, view: {},
    },
  })
  expect(await ui.find({ type: 'Text', text: /^12%$/ })).toBeDefined()
  percentUsed = 13
  await $.session.measure({ context: { window: 200000 }, rateLimits: [], changed: ['rateLimits'] })
  expect(await ui.find({ type: 'Text', text: /^13%$/ })).toBeDefined()
  await ui.unmount()
})

test('the context is not shown as 0 after compacting', async ($, on) => {
  let tokens: number | undefined
  on('clock.now', () => ({ value: 0 }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens }, rateLimits: [] } }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Pane', requestId: 'cedalion',
    props: {
      title: 'x', isFocused: false, bodyColumns: 40, placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 }, view: {},
    },
  })
  const measure = (now?: number) => {
    tokens = now
    return $.session.measure({ context: { window: 200000, tokens }, rateLimits: [], changed: ['context'] })
  }
  const shows = async (text: RegExp) => (await ui.find({ type: 'Text', text })) !== undefined

  // A new conversation really is at 0.
  expect(await shows(/^0% used/)).toBe(true)
  await measure(50000)
  expect(await shows(/^25% used/)).toBe(true)
  await measure(undefined)
  expect(await shows(/^Session compacted$/)).toBe(true)
  expect(await shows(/0% used/)).toBe(false)
  await measure(60000)
  expect(await shows(/^30% used/)).toBe(true)
  expect(await shows(/Session compacted/)).toBe(false)
  await ui.unmount()
})

test('/autocompact changes the limit in the panel without waiting for the turn to end', async ($, on) => {
  let max = 400000
  on('clock.now', () => ({ value: 0 }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('session.usage', () => ({
    value: {
      startedAt: 0, rateLimits: [],
      context: { window: 1000000, tokens: 50000, breakdown: { model: 'm', rawMaxTokens: max, autocompactSource: 'settings' } },
    },
  }) as never)
  on('command.run', { command: 'autocompact' }, () => {
    max = 200000
    return { text: 'ok' }
  })
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Pane', requestId: 'cedalion',
    props: {
      title: 'x', isFocused: false, bodyColumns: 40, placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 }, view: {},
    },
  })
  await $.command.run({ command: 'autocompact', args: '200k' } as never)
  expect(await ui.find({ type: 'Text', text: /of 200K tokens/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^25% used/ })).toBeDefined()
  await ui.unmount()
})

test('/subagents separates project ones from global ones', async () => {
  const one = (name: string, source: string) => ({ name, source, description: `Does ${name}. More detail.` })
  const report = agentReport([one('Explore', 'built-in'), one('mine', 'projectSettings')], LANGUAGES.es)
  expect(report.replace(/ +/g, ' ')).toBe(
    'De proyecto (1)\n mine Does mine.\n\nGlobales (0)\n\nIntegrados en Claude Code (1)\n Explore Does Explore.',
  )
  expect(agentReport([], LANGUAGES.es)).toBe(LANGUAGES.es.agentsUnknown)
})

test('every mascot frame fills the stage exactly', async () => {
  for (let tick = 0; tick < LOOP_TICKS; tick += 1) {
    const rows = frameAt(tick, 'hello!').map(runs => [...runs.map(run => run.text).join('')].length)
    expect(rows.join()).toBe(Array(STAGE.rows).fill(STAGE.columns).join())
  }
})

test('the branch always takes a single row', async () => {
  expect(branchLine('develop', 30)).toBe('develop')
  expect(branchLine('feature/ana/pay-with-a-new-card-ok', 30)).toBe('…/pay-with-a-new-card-ok')
  for (const branch of ['main', 'feature/x', 'a-branch-without-folders-but-very-long', 'a/branch-with-a-folder-but-very-very-long']) {
    expect(branchLine(branch, 30).length <= 30).toBe(true)
  }
})

test('the percentage used is measured against the real limit', async () => {
  expect([share(346800, 400000), share(5, 0), share(9, 3)].join()).toBe('87,0,100')
})

// Plays the part of /btw: opens and closes its panels from another mod.
const sideChat = {
  name: 'side-chat',
  tier: 'builtin' as const,
  register: (on: On) => {
    on('command.run', { command: 'open' }, async ($, e) => {
      await $.ui.open({ id: e.args })
      await $.ui.open({ id: e.args, focus: true })
      return {}
    })
    let current = ''
    on('command.run', { command: 'btw' }, async ($, e) => {
      if (e.args) await $.ui.open({ id: e.args, focus: true })
      else await $.ui.close({ id: current })
      current = e.args
      return {}
    })
    on('command.run', { command: 'reopen' }, async ($, e) => {
      await $.ui.open({ id: e.args })
      return {}
    })
    on('command.run', { command: 'close' }, async ($, e) => {
      await $.ui.close({ id: e.args })
      return {}
    })
  },
}

test('the panel steps aside while /btw is open and comes back when it closes', { plugins: [sideChat] }, async ($, on) => {
  const open = new Set<string>()
  const asked: string[] = []
  on('ui.open', (_, e) => {
    open.add(e.id)
    asked.push(`open ${e.id}`)
    return { value: { isPlaced: true as const } }
  })
  on('ui.close', (_, e) => {
    open.delete(e.id)
    asked.push(`close ${e.id}`)
    return { value: undefined }
  })
  on('ui.panes', () => ({
    value: [...open].map(id => ({ id, title: id, isShown: true, isFocused: false, isPlaced: true })),
  }))
  const run = (command: string, args = '') => $.command.run({ command, args, presentation: { isFullscreen: true, columns: 150 } } as never)
  const shown = () => [...open].sort().join(' ')

  await run('panel')
  expect(shown()).toBe('cedalion')
  await run('open', 'btw-1')
  await run('open', 'btw-2')
  expect(shown()).toBe('btw-1 btw-2')
  await run('close', 'btw-1')
  expect(shown()).toBe('btw-2')
  await run('close', 'btw-2')
  expect(shown()).toBe('cedalion')

  // /panel with /btw open decides whether the panel comes back, without mixing them.
  await run('open', 'btw-1')
  expect((await run('panel')).text).toBe(LANGUAGES.en.panelClosed)
  await run('close', 'btw-1')
  expect(shown()).toBe('')

  // A new question doesn't bring back the closed ones, even if /btw tries to open them.
  await run('reopen', 'btw-1')
  await run('open', 'btw-3')
  expect(shown()).toBe('btw-3')
  await run('close', 'btw-3')

  // Another question with one open: that one closes first, and the panel doesn't show up in between.
  await run('panel')
  await run('btw', 'btw-4')
  asked.length = 0
  await run('btw', 'btw-5')
  expect(asked.join()).toBe('close btw-4,open btw-5')
  expect(shown()).toBe('btw-5')
  await run('btw')
  expect(shown()).toBe('cedalion')
  await run('panel')

  // Hidden before /btw, still hidden afterwards.
  await run('open', 'btw-1')
  expect(shown()).toBe('btw-1')
  await run('close', 'btw-1')
  expect(shown()).toBe('')
})
