import { expect, test } from 'bun:test'
import { activity, afterApply, canConnect, idle } from './session'

test('only one client can start work and disconnect frees the controls', () => {
  expect(canConnect(idle, true)).toBe(false)
  expect(canConnect(idle, false)).toBe(true)
  for (const action of ['connect', 'apply'] as const) {
    const busy = activity(idle, action)
    expect(canConnect(busy, false)).toBe(false)
    expect(activity(busy, 'disconnect')).toEqual(idle)
  }
})

test('successful verification does not replace a newer draft', () => {
  const submitted = { rate: 125 }
  const verified = { rate: 125 }
  const edited = { rate: 500 }
  expect(afterApply(submitted, submitted, verified)).toBe(verified)
  expect(afterApply(edited, submitted, verified)).toBe(edited)
})
