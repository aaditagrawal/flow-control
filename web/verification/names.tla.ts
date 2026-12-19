import { validMacroSize } from '../src/guards.ts'

let accepted = false
let empty = false
let fits = false
// Each ASCII character occupies one byte, each é two. Both use one UTF-16 unit.
export function stage(ascii: 0 | 1 | 29 | 30 | 31, accents: 0 | 1 | 15 | 16, count: 0 | 70 | 71) {
  const bytes = ascii + 2 * accents
  accepted = validMacroSize('a'.repeat(ascii) + 'é'.repeat(accents), count)
  empty = bytes === 0
  fits = bytes <= 30 && count <= 70
}
export function readableMacro() { return accepted === (!empty && fits) }
