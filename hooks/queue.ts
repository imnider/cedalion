import type { Pending } from '../types'

/**
 * Los mensajes que siguen en cola cuando empieza una petición al modelo. El motor entrega los
 * normales entre dos pasos del turno; los enviados con espera, al acabar el turno.
 */
export function stillQueued(pending: readonly Pending[], turnId: string): Pending[] {
  return pending.filter(item => item.isHeld && item.turnId === turnId)
}

const COMMAND = /^\/[\w:-]+(\s|$)/

/**
 * Dice si una fila es un mensaje en cola. El motor no lo indica y le va cambiando el id, así que
 * se reconoce por el texto; las filas ya dibujadas como leídas no vuelven a la cola.
 */
export function createLedger() {
  const settled = new Set<string>()
  const submitted = new Set<string>()

  return {
    submit(text: string): void {
      submitted.add(text)
    },
    isQueued(id: string, raw: string, pending: readonly Pending[]): boolean {
      if (settled.has(id)) return false
      const text = raw.trim()
      // Un comando solo se dibuja así mientras espera, y el motor no avisa de su envío.
      if (COMMAND.test(text) && !submitted.has(text)) return true
      if (pending.some(item => item.text === text)) return true
      settled.add(id)
      return false
    },
  }
}
