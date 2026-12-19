export const idle = { connecting: false, applying: false }
type Activity = typeof idle
type Event = 'connect' | 'apply' | 'disconnect' | 'connectDone' | 'applyDone'

export function activity(state: Activity, event: Event): Activity {
  switch (event) {
    case 'connect': return { ...state, connecting: true }
    case 'apply': return { ...state, applying: true }
    case 'disconnect': return state
    case 'connectDone': return { ...state, connecting: false }
    case 'applyDone': return { ...state, applying: false }
  }
}

export function canConnect(state: Activity, _connected: boolean) {
  return !state.connecting && !state.applying
}

export function afterApply<T>(_current: T, _submitted: T, verified: T): T {
  return verified
}
