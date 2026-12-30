export type McpSummary = { active: string[]; signedOut: number }
export type Pending = { text: string; turnId: string; isHeld: boolean }

export type AgentType = { name: string; description: string; source: string }
/** `branch` es null cuando el repo está en un commit suelto. */
export type Repo = { name: string; branch: string | null; commit: string }
/** La lista del panel que está abierta: solo una a la vez, porque el panel admite una zona con desplazamiento. */
export type Section = 'git' | 'mcp' | 'none'
export type Todo = { id: string; text: string; status: 'pending' | 'in_progress' | 'completed' }

/** Un mensaje de la persona en `/timeline`; `id` es el de su fila en la conversación. */
export type Entry = { id: string; text: string }

/**
 * `/btw` acoplado: ancho de la terminal al abrirlo, el que se pidió para él (0 si no hay) y si el
 * panel volverá al cerrarlo.
 */
export type SideChat = { terminal: number; asked: number; isPanelDue: boolean }

/** Ancho de la fila bajo la caja de texto y el que tenía entonces la conversación. */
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
      isAutoHidden: Shaped<boolean>
      isPinned: Shaped<boolean>
      sideChat: Shaped<SideChat>
      pending: Shaped<Pending[]>
      entries: Shaped<Entry[]>
      chosen: Shaped<number>
    }
  }
}
