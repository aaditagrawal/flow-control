import { afterApply } from '../src/session.ts'

// One editable setting. Successful readback equals the submitted snapshot.
let saved = 1000
let draft = 1000
let submitted = 0
let latest = 1000

export function edit(rate: 125 | 500 | 1000) {
  draft = rate
  latest = rate
}
export function apply() {
  if (submitted !== 0 || draft === saved) return
  submitted = draft
}
export function finish(success: boolean) {
  if (submitted === 0) return
  if (success) {
    draft = afterApply(draft, submitted, submitted)
    saved = submitted
  }
  submitted = 0
}
export function keepLaterEdit() { return draft === latest }
