import { acceptsChunk } from '../src/guards.ts'

let accepted = false
let complete = false
export function receive(address: 256 | 257, requested: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10,
  received: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10) {
  accepted = acceptsChunk(256, address, requested, received)
  complete = address === 256 && requested === received
}
export function exactReadback() { return accepted === complete }
