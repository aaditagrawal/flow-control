import { ownsPending } from '../src/guards.ts'

// Two calls on one client. The first send promise can settle after inputreport.
let sending = false
let pending = 0
let waiting = false
let sameCommand = false

export function sendFirst() {
  if (sending || pending !== 0) return
  sending = true
  pending = 1
}
export function report() {
  if (pending === 0) return
  pending = 0
  waiting = false
}
export function sendSecond(same: boolean) {
  if (!sending || pending !== 0) return
  sameCommand = same
  pending = 2
  waiting = true
}
export function rejectFirst() {
  if (!sending) return
  sending = false
  const first = { command: 8 }
  const current = pending === 1 ? first : pending === 2 ? { command: sameCommand ? 8 : 7 } : null
  if (ownsPending(current, first)) pending = 0
}
export function preserveWaiter() { return (pending === 2) === waiting && (pending !== 1 || sending) }
