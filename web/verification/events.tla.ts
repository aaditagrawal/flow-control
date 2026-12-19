import { validEventNumbers } from '../src/guards.ts'

let accepted = false
let typeFits = false
let valueFits = false
let delayFits = false
export function stage(type: -1 | 0 | 15 | 16, value: -1 | 0 | 65535 | 65536, delay: -1 | 0 | 65535 | 65536) {
  accepted = validEventNumbers(type, value, delay)
  typeFits = type >= 0 && type < 16
  valueFits = value >= 0 && value < 65536
  delayFits = delay >= 0 && delay < 65536
}
export function encodableEvent() { return accepted === (typeFits && valueFits && delayFits) }
