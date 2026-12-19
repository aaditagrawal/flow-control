export function acceptsChunk(expected: number, actual: number, _requested: number, _received: number) {
  return actual === expected
}

export function canRetry(attempt: number, opened: boolean, _timeout: boolean) {
  return attempt < 4 && opened
}

export function ownsPending(pending: { command: number } | null, request: { command: number }) {
  return pending?.command === request.command
}

export function validLevels(brightness: number, speed: number, _enabled: unknown) {
  return Number.isInteger(brightness) && brightness >= 0 && brightness <= 4 &&
    Number.isInteger(speed) && speed >= 0 && speed <= 4
}

export function validMacroSize(name: string, count: number) {
  return name.length <= 30 && count <= 70
}

export function validEventNumbers(type: number, value: number, delay: number) {
  return Number.isInteger(type) && Number.isInteger(value) && Number.isInteger(delay) && delay >= 0 && delay <= 0xffff
}
