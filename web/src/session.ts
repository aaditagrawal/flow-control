export const idle = { connecting: false, applying: false }
type Activity = typeof idle
type Event = 'connect' | 'apply' | 'disconnect' | 'connectDone' | 'applyDone'

export function activity(state: Activity, event: Event): Activity {
  switch (event) {
    case 'connect': return { ...state, connecting: true }
    case 'apply': return { ...state, applying: true }
    case 'disconnect': return idle
    case 'connectDone': return { ...state, connecting: false }
    case 'applyDone': return { ...state, applying: false }
  }
}

export function canConnect(state: Activity, connected: boolean) {
  return !connected && !state.connecting && !state.applying
}

export function afterApply<T>(current: T, submitted: T, verified: T): T {
  return current === submitted ? verified : current
}
