import { validLevels } from '../src/guards.ts'

let accepted = false
let valid = false
export function stage(level: -1 | 0 | 4 | 5, speed: 0 | 4 | 5, kind: 0 | 1 | 2 | 3) {
  const enabled = kind === 0 ? 'false' : kind === 1 ? 0 : kind === 2
  accepted = validLevels(level, speed, enabled)
  valid = level >= 0 && level <= 4 && speed <= 4 && kind >= 2
}
export function booleanSwitch() { return accepted === valid }
