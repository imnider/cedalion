// Writes every mascot frame to out/mascot.json; mascot.py draws them.
import { mkdirSync, writeFileSync } from 'node:fs'
import { frameAt, LOOP_TICKS } from '../hooks/stage.ts'

const out = new URL('./out/', import.meta.url)
mkdirSync(out, { recursive: true })
const frames = Array.from({ length: LOOP_TICKS }, (_, tick) => frameAt(tick, 'hello!'))
writeFileSync(new URL('mascot.json', out), JSON.stringify(frames))
console.log(`${LOOP_TICKS} frames`)
