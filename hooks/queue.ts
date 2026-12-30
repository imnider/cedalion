import type { Pending } from '../types'

/**
 * The messages still queued when a request to the model starts. The engine delivers normal ones
 * between two steps of the turn; those sent to wait, when the turn ends.
 */
export function stillQueued(pending: readonly Pending[], turnId: string): Pending[] {
  return pending.filter(item => item.isHeld && item.turnId === turnId)
}

const COMMAND = /^\/[\w:-]+(\s|$)/

/**
 * Tells whether a row is a queued message. The engine doesn't say so and keeps changing its id, so it
 * is recognized by its text; rows already drawn as read don't go back to the queue.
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
      // A command is only drawn like this while it waits, and the engine doesn't announce its submission.
      if (COMMAND.test(text) && !submitted.has(text)) return true
      if (pending.some(item => item.text === text)) return true
      settled.add(id)
      return false
    },
  }
}
