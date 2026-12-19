export function acceptsChunk(expected: number, actual: number, requested: number, received: number) {
  return actual === expected && received === requested
}

export function canRetry(attempt: number, opened: boolean, timeout: boolean) {
  return attempt < 4 && opened && timeout
}

export function ownsPending(pending: { command: number } | null, request: { command: number }) {
  // A later request can reuse the opcode before the earlier send promise settles.
  return pending === request
}

export function validLevels(brightness: number, speed: number, enabled: unknown) {
  return typeof enabled === 'boolean' && Number.isInteger(brightness) && brightness >= 0 && brightness <= 4 &&
    Number.isInteger(speed) && speed >= 0 && speed <= 4
}

export function validMacroSize(name: string, count: number) {
  // A zero-length name marks an unused slot on readback.
  return name.length > 0 && new TextEncoder().encode(name).length <= 30 && count <= 70
}

export function validEventNumbers(type: number, value: number, delay: number) {
  return Number.isInteger(type) && type >= 0 && type <= 0x0f &&
    Number.isInteger(value) && value >= 0 && value <= 0xffff &&
    Number.isInteger(delay) && delay >= 0 && delay <= 0xffff
}
