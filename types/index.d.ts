export type McpSummary = { active: string[]; signedOut: number }
export type Pending = { text: string; turnId: string; isHeld: boolean }

export type AgentType = { name: string; description: string; source: string }
/** `branch` is null when the repo is on a detached commit. */
export type Repo = { name: string; branch: string | null; commit: string }
/** The panel list that is open: one at a time, because the panel allows a single scrolling area. */
export type Section = 'git' | 'mcp' | 'none'
/** What a missing context figure means: nothing sent yet, just compacted, or messages nobody has measured. */
export type Unmeasured = 'new' | 'compacted' | 'unknown'
export type Todo = { id: string; text: string; status: 'pending' | 'in_progress' | 'completed' }

/** One of the person's messages in `/timeline`; `id` is that of its row in the conversation. */
export type Entry = { id: string; text: string }

/**
 * `/btw` docked: terminal width when it opened, the width requested for it (0 if there is none) and
 * whether the panel will come back when it closes.
 */
export type SideChat = { terminal: number; asked: number; isPanelDue: boolean }

/** What the mod knows about `/btw`, kept so that it survives a reload of the mod (an update, for example). */
export type SavedChats = {
  open: string[]
  closed: string[]
  isPanelDue: boolean
  wasPinned: boolean
  terminal: number
}

/** Width of the row below the text box and the width the conversation had at that moment. */
export type Footer = { row: number; beside: number }

declare module 'claude-code' {
  interface PluginState {
    'cedalion': {
      title: Shaped<string>
      firstMessage: Shaped<string>
      mcp: Shaped<McpSummary>
      agentTypes: Shaped<AgentType[]>
      todos: Shaped<Todo[]>
      ticks: Shaped<number>
      dock: Shaped<number>
      branch: Shaped<string>
      repos: Shaped<Repo[]>
      section: Shaped<Section>
      free: Shaped<number>
      columns: Shaped<number>
      limit: Shaped<number>
      unmeasured: Shaped<Unmeasured>
      isAutoHidden: Shaped<boolean>
      isPinned: Shaped<boolean>
      sideChat: Shaped<SideChat>
      savedChats: Shaped<SavedChats>
      pending: Shaped<Pending[]>
      entries: Shaped<Entry[]>
      chosen: Shaped<number>
    }
  }
}
