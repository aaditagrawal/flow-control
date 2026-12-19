import { activity, canConnect, idle } from '../src/session.ts'

// Start with a live client and a staged change. Only the current operation's
// finally block dispatches a completion; releaseClient invalidates that token.
let busy = idle
let connected = true
let operation = 'none'

export function connect() {
  if (!canConnect(busy, connected)) return
  busy = activity(busy, 'connect')
  operation = 'connect'
}
export function apply() {
  if (!connected || busy.applying) return
  busy = activity(busy, 'apply')
  operation = 'apply'
}
export function disconnect() {
  if (!connected) return
  busy = activity(busy, 'disconnect')
  connected = false
  operation = 'none'
}
export function finish(success: boolean) {
  if (operation === 'none') return
  if (operation === 'connect' && success) connected = true
  busy = activity(busy, operation === 'connect' ? 'connectDone' : 'applyDone')
  operation = 'none'
}
export function canReconnect() {
  return connected || operation !== 'none' || canConnect(busy, connected)
}
export function oneOperation() { return !busy.connecting || !busy.applying }
