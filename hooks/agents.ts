import { atom, read, update } from 'claude-code'
import type { On } from 'claude-code'

import type { AgentType } from '../types'
import type { Texts } from './texts'

const agentTypes = atom({ plugin: 'cedalion', key: 'agentTypes' } as const, [] as AgentType[], {
  shape: 'agents-1',
})

const DESCRIPTION_COLUMNS = 50

/** `/subagents`: los tipos de subagente de la sesión, separados por su origen. */
export function registerAgents(on: On, texts: Texts): void {
  // El motor lo anuncia por cada tipo que ofrece a Claude, con su origen.
  on('agent.offer', async ($, e, next) => {
    const offer = await next(e)
    const type: AgentType = { name: e.agent, description: e.description, source: e.source }
    const known = (await read($, agentTypes)).find(one => one.name === type.name)
    const isSame = known?.source === type.source && known.description === type.description
    if (offer.isOffered ? !isSame : known) {
      await update($, agentTypes, list => {
        const others = list.filter(one => one.name !== type.name)
        return offer.isOffered ? [...others, type] : others
      })
    }
    return offer
  })

  on('command.run', { command: 'subagents' }, async $ => ({
    text: agentReport(await read($, agentTypes), texts),
    // Es para la persona: no hace falta gastar contexto de Claude.
    isTextDisplayOnly: true,
  }))
}

/** La lista para leer: proyecto y globales siempre; los demás orígenes, si tienen alguno. */
export function agentReport(types: readonly AgentType[], texts: Texts): string {
  if (types.length === 0) return texts.agentsUnknown

  const groups = { project: [], global: [], plugin: [], builtIn: [], other: [] } as Record<Group, AgentType[]>
  for (const type of types) groups[groupOf(type.source)].push(type)

  const nameColumns = Math.max(...types.map(type => type.name.length))

  return (Object.keys(groups) as Group[])
    .filter(group => groups[group].length > 0 || group === 'project' || group === 'global')
    .map(group => {
      const rows = groups[group]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(type => `  ${type.name.padEnd(nameColumns)}  ${summary(type.description)}`)
      return [`${texts.agentGroups[group]} (${rows.length})`, ...rows].join('\n')
    })
    .join('\n\n')
}

type Group = keyof Texts['agentGroups']

function groupOf(source: string): Group {
  if (source === 'projectSettings' || source === 'localSettings') return 'project'
  if (source === 'userSettings') return 'global'
  if (source === 'plugin') return 'plugin'
  return source === 'built-in' ? 'builtIn' : 'other'
}

function summary(description: string): string {
  const line = description.replace(/\s+/g, ' ').trim()
  const sentence = line.split(/(?<=[.:]) /)[0] ?? line
  return sentence.length > DESCRIPTION_COLUMNS ? `${sentence.slice(0, DESCRIPTION_COLUMNS - 1)}…` : sentence
}
