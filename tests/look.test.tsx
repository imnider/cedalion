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

test('una herramienta conocida se dibuja compacta', async ($, on) => {
  on('session.root', () => ({ value: '/demo' }))
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'ToolUse', requestId: 't1', props: call,
  })
  expect((await ui.find({ type: 'Text', text: /git status/ }))?.text).toBe('$ git status')
  await ui.unmount()
})

test('ctrl+o y herramientas desconocidas quedan al motor', async ($, on) => {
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

test('el inicio muestra modelo y carpeta', async $ => {
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Welcome', requestId: 'site:welcome',
    props: { version: '9.9.9', model: 'Modelo X', plan: 'Plan', cwd: '~/demo', agent: null, isLive: true },
  })
  expect(await ui.find({ type: 'Text', text: /Modelo X/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /~\/demo/ })).toBeDefined()
  await ui.unmount()
})

test('un grupo lista sus llamadas con rutas cortas y pasa si no las conoce todas', async ($, on) => {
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

test('el panel muestra tareas y MCP activos', { options: { language: 'es' } }, async ($, on) => {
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
    if (e.tool === 'TaskCreate') return { result: { task: { id: '1', subject: 'Probar' } } } as never
    return { result: { success: true } } as never
  })

  await $.tool.call({ tool: 'TaskCreate', subject: 'Probar', description: 'x' })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'completed' })

  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'Pane', requestId: 'cedalion',
    props: {
      title: 'Sesión', isFocused: false, bodyColumns: 40, placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 }, view: {},
    },
  })
  expect(await ui.find({ type: 'Text', text: /Ninguno activo/ })).toBeUndefined()
  await ui.pointer({ type: 'down', x: 2, y: 0, button: 'left', in: 'section-mcp' })
  expect(await ui.find({ type: 'Text', text: /Ninguno activo/ })).toBeDefined()
  await ui.pointer({ type: 'down', x: 2, y: 0, button: 'left', in: 'section-mcp' })
  expect(await ui.find({ type: 'Text', text: /Ninguno activo/ })).toBeUndefined()
  expect(JSON.stringify(saved)).toBe('[["section","mcp"],["section","none"]]')
  expect(await ui.find({ type: 'Text', text: /\[✓\] Probar/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /25% usado/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^12% · 3h 18m$/ })).toBeDefined()
  await ui.unmount()
})

test('el título aparece durante el turno y sobrevive a un cambio rechazado', async ($, on) => {
  let isSaved = false
  let isShort = true
  on('store.get', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'a' }))
  on('session.info', () => ({ value: { transcriptPath: '/t/a.jsonl' } }) as never)
  on('fs.exists', () => ({ value: true }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 10, mtimeMs: 0 } }) as never)
  on('fs.read', () => ({ value: isSaved ? '{"type":"ai-title","aiTitle":"Primera"}' : '' }) as never)
  on('clock.now', () => ({ value: 0 }))
  on('clock.sleep', () => {
    isSaved = !isShort
    return { value: undefined }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  // El simulador no admite un cambio aceptado: /resume y /clear se comprueban en una sesión real.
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
  await $.turn.start({ text: 'hola', turnId: 't1' })
  expect(await shown(/^hola$/)).toBe(true)
  isShort = false
  await $.turn.start({ text: 'explica esto', turnId: 't2' })
  expect(await shown(/^Primera$/)).toBe(true)
  await $.session.load({ id: 'b' })
  expect(await shown(/^Primera$/)).toBe(true)
})

test('la salida de un comando se dibuja sin secuencias de escape', async $ => {
  const ui = await $.ui.mount({
    plugin: 'cedalion', surface: 'terminal', component: 'ToolResult', requestId: 't1',
    props: {
      tool_use_id: 't1', tool: 'Bash', isErrored: false,
      output: { stdout: '\x1b[31mrojo\x1b[0m\n', stderr: '', interrupted: false },
    },
  })
  expect((await ui.find({ type: 'Text', text: /rojo/ }))?.text).toBe('rojo')
  await ui.unmount()
})

test('el título sale de la transcripción y /rename gana', async () => {
  const auto = '{"type":"ai-title","aiTitle":"Automático","sessionId":"x"}'
  const custom = '{"type":"custom-title","customTitle":"Mío","sessionId":"x"}'
  expect(titleIn(`cortada"}\n${auto}\n{"type":"ai-ti`)).toBe('Automático')
  expect(titleIn(`${custom}\n${auto}`)).toBe('Mío')
  expect(titleIn('{"type":"user"}')).toBe(null)
})

test('sin título automático se usa el primer mensaje, si no es un comando', async () => {
  expect(provisionalTitle(' Hola\n¿qué tal? ')).toBe('Hola ¿qué tal?')
  expect(provisionalTitle('/init')).toBe('')
  expect(provisionalTitle('<task-notification>')).toBe('')
  expect(provisionalTitle('a'.repeat(200)).length).toBe(60)
})

test('/timeline lista solo lo que escribió la persona', async () => {
  const rows = [
    { role: 'user', text: ' Hola\n¿qué tal? ', uuid: 'a' },
    { role: 'assistant', text: 'Bien', uuid: 'b' },
    { role: 'user', text: '', uuid: 'c', toolResults: [{}] },
    { role: 'user', text: '<task-notification>x', uuid: 'd' },
    { role: 'user', text: '[Request interrupted by user]', uuid: 'e' },
    { role: 'user', text: 'Sigue', uuid: 'f' },
  ]
  expect(JSON.stringify(promptsIn(rows))).toBe('[{"id":"a","text":"Hola ¿qué tal?"},{"id":"f","text":"Sigue"}]')
})

test('la lista de mensajes se mueve sin salirse y deja a la vista el elegido', async () => {
  expect(['up', 'down', 'home', 'end', 'pageup', 'x'].map(key => String(moveBy(key, 1, 3))).join()).toBe('0,2,0,2,0,null')
  expect(moveBy('up', 0, 3)).toBe(0)
  expect(moveBy('up', 0, 0)).toBe(null)
  for (let index = 0; index < 50; index += 1) {
    const { start, end } = windowOf(50, index, 9)
    expect(end - start === 9 && start <= index && index < end && start >= 0 && end <= 50).toBe(true)
  }
  expect(JSON.stringify(windowOf(3, 2, 9))).toBe('{"start":0,"end":3}')
})

test('/timeline abre la lista con el último mensaje elegido', { options: { language: 'es' } }, async ($, on) => {
  const done: string[] = []
  on('session.messages', () => ({
    value: [
      { role: 'user', text: 'Primero', toolUses: [], uuid: 'a' },
      { role: 'user', text: 'Segundo', toolUses: [], uuid: 'b' },
    ],
  }))
  on('ui.open', (_, e) => {
    done.push(`abre ${e.id}`)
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
  expect(await ui.find({ type: 'Text', text: /^Primero$/ })).toBeDefined()
  // El simulador no tiene conversación que mover: el salto se comprueba en una sesión real.
  expect(done.join()).toBe('abre cedalion-timeline')
  await ui.unmount()
})

test('la salida agrupada incluye el texto de un error', async () => {
  const failed = callOutput({ tool: 'Bash', input: {}, output: 'Exit code 1\n\nfatal' })
  expect(failed.join('|')).toBe('Exit code 1|fatal')
  expect(callOutput({ tool: 'Read', input: {}, output: 'x' }).length).toBe(0)
})

test('modelo legible y menciones del borrador', async () => {
  expect(modelName('claude-haiku-5-5')).toBe('Haiku 5.5')
  expect(modelName('claude-opus-5-6[1m]')).toBe('Opus 5.6')
  expect(modelName('claude-haiku-4-20250101')).toBe('Haiku 4')
  expect(modelName('otro')).toBe('otro')
  expect(JSON.stringify(mentions('/plan mira @a.ts y x@y.com'))).toBe(
    '[{"start":0,"end":5},{"start":11,"end":16}]',
  )
})

test('línea de modo y carpeta personal', async () => {
  expect(hintParts('(shift+tab to cycle) · esc to interrupt · ← for agents').join('|')).toBe('')
  expect(hintParts('esc to interrupt · ↓ to manage').join('|')).toBe('↓ to manage')
  expect(tilde('C:\\Users\\x', 'C:\\Users\\x')).toBe('~')
  expect(place('/a', undefined, 'main')).toBe('/a:main')
  expect(baseName('C:\\x\\mi-repo\\')).toBe('mi-repo')
  expect(tilde('c:\\Users\\x\\dev', 'C:\\Users\\x')).toBe('~\\dev')
  expect(tilde('C:\\Users\\xy', 'C:\\Users\\x')).toBe('C:\\Users\\xy')
})

test('el idioma inglés cambia los textos y /lang guarda la opción', { options: { language: 'en' } }, async ($, on) => {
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

test('la bienvenida sugiere el tema solo al principio y si no está puesto', async () => {
  expect(needsThemeHint('dark', 1)).toBe(true)
  expect(needsThemeHint('dark', 4)).toBe(false)
  expect(needsThemeHint('custom:cedalion', 1)).toBe(false)
  expect(needsThemeHint('custom:cedalion:cedalion', 1)).toBe(false)
})

test('el modo se deduce de lo medido en una terminal real', async () => {
  const seen = (columns: number, isDocked: boolean, free: number) =>
    modeByFree(footerColumns(columns, isDocked), free)?.id ?? null
  const all = 'auto,default,acceptEdits,plan'
  expect([70, 69, 68, 71].map(free => seen(93, true, free)).join()).toBe(all)
  expect([140, 139, 138, 141].map(free => seen(163, true, free)).join()).toBe(all)
  expect([66, 65, 64, 67].map(free => seen(88, false, free)).join()).toBe(all)
  // Con 74 columnas, auto y manual miden igual: no se adivina.
  expect([52, 50, 53].map(free => String(seen(74, false, free))).join()).toBe('null,acceptEdits,plan')
  expect(seen(93, true, 0)).toBe(null)
  expect(seen(93, true, 60)).toBe(null)
})

test('el pie mide lo mismo que /btw, también si cambia la ventana o se arrastra', async () => {
  const chat = { terminal: 150, asked: 49 }
  expect(chatWidth(chat, 100, 50)).toBe(49)
  // Aún sin acoplar, la conversación ocupa toda la ventana.
  expect(chatWidth(chat, 150, 50)).toBe(0)
  // Ventana a 170 columnas; panel arrastrado a 40; ventana y panel a la vez: no se sabe.
  expect(chatWidth(chat, 120, 56)).toBe(49)
  expect(chatWidth(chat, 109, 50)).toBe(40)
  expect(chatWidth(chat, 90, 56)).toBe(0)
})

test('con /btw, la fila del modo mide lo que informa la línea de estado', async () => {
  const chat = { terminal: 150, asked: 36 }
  expect(chatRow(chat, { row: 0, beside: 0 }, 113)).toBe(108)
  // Ventana encogida a 113 columnas, con /btw encima de la caja: manda lo medido.
  expect(chatRow(chat, { row: 109, beside: 113 }, 113)).toBe(109)
  expect(chatRow(chat, { row: 109, beside: 113 }, 90)).toBe(0)
})

test('un mensaje pasa de en cola a leído aunque el motor le cambie el id', async () => {
  const ledger = createLedger()
  const sent = [{ text: 'sigue', turnId: 't1', isHeld: false }, { text: 'espera', turnId: 't1', isHeld: true }]
  expect(ledger.isQueued('viejo', 'sigue', [])).toBe(false)
  expect(['a', 'b', 'viejo'].map(id => ledger.isQueued(id, 'sigue ', sent)).join()).toBe('true,true,false')

  const left = stillQueued(sent, 't1')
  expect(left.map(item => item.text).join()).toBe('espera')
  expect(stillQueued(sent, 't2').length).toBe(0)
  expect(ledger.isQueued('c', 'sigue', left)).toBe(false)

  expect(ledger.isQueued('d', '/list-agents', [])).toBe(true)
  expect(ledger.isQueued('e', '/tmp/a.txt no abre', [])).toBe(false)
  ledger.submit('/mi-skill')
  expect(ledger.isQueued('f', '/mi-skill', [])).toBe(false)
})

test('los MCP se separan entre activos y sin iniciar sesión', async () => {
  const tools = [
    'Bash', 'mcp__kb__search', 'mcp__claude_ai_Google_Drive__authenticate', 'mcp__claude_ai_Google_Drive__search',
    'mcp__claude_ai_Slack__authenticate', 'mcp__claude_ai_Slack__complete_authentication',
    'mcp__plugin_gitlab_gitlab__authenticate', 'mcp__claude-artifacts__guide',
  ]
  expect(JSON.stringify(mcpSummary(tools))).toBe('{"active":["Google Drive","kb"],"signedOut":2}')
})

test('/subagents separa los de proyecto de los globales', async () => {
  const one = (name: string, source: string) => ({ name, source, description: `Hace ${name}. Más detalle.` })
  const report = agentReport([one('Explore', 'built-in'), one('mio', 'projectSettings')], LANGUAGES.es)
  expect(report.replace(/ +/g, ' ')).toBe(
    'De proyecto (1)\n mio Hace mio.\n\nGlobales (0)\n\nIntegrados en Claude Code (1)\n Explore Hace Explore.',
  )
  expect(agentReport([], LANGUAGES.es)).toBe(LANGUAGES.es.agentsUnknown)
})

test('todos los cuadros de la mascota llenan el escenario exacto', async () => {
  for (let tick = 0; tick < LOOP_TICKS; tick += 1) {
    const rows = frameAt(tick, '¡hola!').map(runs => [...runs.map(run => run.text).join('')].length)
    expect(rows.join()).toBe(Array(STAGE.rows).fill(STAGE.columns).join())
  }
})

test('la rama ocupa siempre una sola fila', async () => {
  expect(branchLine('develop', 30)).toBe('develop')
  expect(branchLine('feature/ana/pago-con-tarjeta-nueva', 30)).toBe('…/pago-con-tarjeta-nueva')
  for (const branch of ['main', 'feature/x', 'una-rama-sin-carpetas-pero-larguisima', 'a/una-rama-con-carpeta-pero-larguisima']) {
    expect(branchLine(branch, 30).length <= 30).toBe(true)
  }
})

test('el porcentaje usado se mide contra el tope real', async () => {
  expect([share(346800, 400000), share(5, 0), share(9, 3)].join()).toBe('87,0,100')
})

// Hace de /btw: abre y cierra sus paneles desde otro mod.
const sideChat = {
  name: 'side-chat',
  tier: 'builtin' as const,
  register: (on: On) => {
    on('command.run', { command: 'abre' }, async ($, e) => {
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
    on('command.run', { command: 'retoma' }, async ($, e) => {
      await $.ui.open({ id: e.args })
      return {}
    })
    on('command.run', { command: 'cierra' }, async ($, e) => {
      await $.ui.close({ id: e.args })
      return {}
    })
  },
}

test('el panel se aparta mientras /btw está abierto y vuelve al cerrarlo', { plugins: [sideChat] }, async ($, on) => {
  const open = new Set<string>()
  const asked: string[] = []
  on('ui.open', (_, e) => {
    open.add(e.id)
    asked.push(`abre ${e.id}`)
    return { value: { isPlaced: true as const } }
  })
  on('ui.close', (_, e) => {
    open.delete(e.id)
    asked.push(`cierra ${e.id}`)
    return { value: undefined }
  })
  on('ui.panes', () => ({
    value: [...open].map(id => ({ id, title: id, isShown: true, isFocused: false, isPlaced: true })),
  }))
  const run = (command: string, args = '') => $.command.run({ command, args, presentation: { isFullscreen: true, columns: 150 } } as never)
  const shown = () => [...open].sort().join(' ')

  await run('panel')
  expect(shown()).toBe('cedalion')
  await run('abre', 'btw-1')
  await run('abre', 'btw-2')
  expect(shown()).toBe('btw-1 btw-2')
  await run('cierra', 'btw-1')
  expect(shown()).toBe('btw-2')
  await run('cierra', 'btw-2')
  expect(shown()).toBe('cedalion')

  // /panel con /btw abierto decide si el panel vuelve, sin mezclarlos.
  await run('abre', 'btw-1')
  expect((await run('panel')).text).toBe(LANGUAGES.en.panelClosed)
  await run('cierra', 'btw-1')
  expect(shown()).toBe('')

  // Una pregunta nueva no trae de vuelta las cerradas, aunque /btw intente abrirlas.
  await run('retoma', 'btw-1')
  await run('abre', 'btw-3')
  expect(shown()).toBe('btw-3')
  await run('cierra', 'btw-3')

  // Otra pregunta con una abierta: se cierra esa antes, sin que asome el panel entre las dos.
  await run('panel')
  await run('btw', 'btw-4')
  asked.length = 0
  await run('btw', 'btw-5')
  expect(asked.join()).toBe('cierra btw-4,abre btw-5')
  expect(shown()).toBe('btw-5')
  await run('btw')
  expect(shown()).toBe('cedalion')
  await run('panel')

  // Oculto antes de /btw, sigue oculto después.
  await run('abre', 'btw-1')
  expect(shown()).toBe('btw-1')
  await run('cierra', 'btw-1')
  expect(shown()).toBe('')
})
