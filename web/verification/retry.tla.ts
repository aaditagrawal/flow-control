import { canRetry } from '../src/guards.ts'

let attempts = 1
let wrongRetry = false
export function fail(opened: boolean, timeout: boolean) {
  const retry = canRetry(attempts, opened, timeout)
  wrongRetry = retry !== (attempts < 4 && opened && timeout)
  attempts = retry ? attempts + 1 : 1 // start a fresh transaction on terminal failure
}
export function retryOnlyTimeouts() { return !wrongRetry && attempts <= 4 }
