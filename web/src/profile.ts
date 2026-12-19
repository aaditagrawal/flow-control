import { MACRO_SLOT_COUNT } from '../../packages/protocol/src'
import { validLevels, validMacroSize, validEventNumbers } from './guards'
import { ASSIGNMENTS, KEY_ROWS, LIGHTING_MODES, LIGHTING_SLEEP_TIMES, type KeyboardProfile } from './config'

const keyIds = new Set(KEY_ROWS.flat().map((key) => key.id))
const assignmentPairs = new Set(ASSIGNMENTS.map((item) => `${item.type & 0x0f}:${item.value}`))
const sleepTimes = new Set<number>(LIGHTING_SLEEP_TIMES.map((item) => item.value))
const lightingValues = new Set(LIGHTING_MODES.map((item) => item.rawValue))
const rates = new Set([125, 250, 500, 1000])

export function cloneProfile(profile: KeyboardProfile): KeyboardProfile {
  return JSON.parse(JSON.stringify(profile)) as KeyboardProfile
}

function fail(message: string): never { throw new Error(`Invalid Flow Lite profile: ${message}`) }

export function validateProfile(value: unknown): KeyboardProfile {
  if (!value || typeof value !== 'object') fail('expected an object')
  const profile = value as KeyboardProfile
  if (profile.version !== 1) fail('unsupported version')
  if (!profile.keymaps || !profile.lighting || !profile.device || !profile.metadata || !Array.isArray(profile.macros)) fail('missing required sections')
  if (profile.macros.length !== MACRO_SLOT_COUNT) fail(`expected ${MACRO_SLOT_COUNT} macros`)
  for (const system of ['win', 'mac'] as const) for (const layer of ['normal', 'fn'] as const) {
    const map = profile.keymaps[system]?.[layer]
    if (!map || Object.keys(map).length !== keyIds.size) fail(`invalid ${system}/${layer} layer`)
    for (const key of keyIds) {
      const assignment = map[key]
      if (!assignment || !Number.isInteger(assignment.type) || assignment.type < 0 || assignment.type > 0x0f || !Number.isInteger(assignment.value) || assignment.value < 0 || assignment.value > 0xffff || !assignmentPairs.has(`${assignment.type}:${assignment.value}`)) fail(`unsupported assignment for ${key}`)
    }
  }
  if (!lightingValues.has(profile.lighting.mode) || !validLevels(profile.lighting.brightness, profile.lighting.speed, profile.lighting.enabled) || !sleepTimes.has(profile.lighting.offTime)) fail('invalid lighting settings')
  if (!rates.has(profile.device.pollingRate) || !['win', 'mac'].includes(profile.device.currentSystem) || typeof profile.device.fnLock !== 'boolean' || typeof profile.device.fullKeyLock !== 'boolean') fail('invalid device settings')
  validateMacros(profile.macros)
  return profile
}

export function validateMacros(macros: KeyboardProfile['macros']) {
  for (const [index, macro] of macros.entries()) {
    if (!macro || typeof macro.name !== 'string' || !Array.isArray(macro.events) || !validMacroSize(macro.name, macro.events.length)) {
      fail(`invalid macro ${index + 1}: use a name of 1–30 UTF-8 bytes and up to 70 events`)
    }
    for (const event of macro.events) {
      if (!event || !['down', 'up'].includes(event.status) || !validEventNumbers(event.type, event.value, event.delay)) {
        fail(`invalid macro event in slot ${index + 1}`)
      }
    }
  }
}

export interface ProfileDiff { keys: number; macros: number; lighting: boolean; device: boolean }
export function diffProfiles(baseline: KeyboardProfile, staged: KeyboardProfile): ProfileDiff {
  let keys = 0
  for (const system of ['win', 'mac'] as const) for (const layer of ['normal', 'fn'] as const) for (const key of keyIds) {
    const before = baseline.keymaps[system][layer][key]; const after = staged.keymaps[system][layer][key]
    if (before.type !== after.type || before.value !== after.value) keys += 1
  }
  return {
    keys,
    macros: staged.macros.reduce((count, macro, index) => count + (JSON.stringify(macro) === JSON.stringify(baseline.macros[index]) ? 0 : 1), 0),
    lighting: JSON.stringify(baseline.lighting) !== JSON.stringify(staged.lighting),
    device: JSON.stringify(baseline.device) !== JSON.stringify(staged.device),
  }
}
