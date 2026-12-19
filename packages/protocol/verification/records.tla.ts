import { isValidReport } from "../src/bytes.ts";
import { buildReadFlashCommands, buildWriteFlashCommands } from "../src/commands.ts";
import { isSafeConfigurationRange } from "../src/constants.ts";
import { decodeKeyAssignment, decodeKeymap, encodeKeyAssignment, encodeKeymap, keymapEntryAddress } from "../src/keymap.ts";
import {
  customLightAddress, decodeCustomLight, encodeCustomLight, decodeLightEffect, encodeLightEffect,
  decodeLightingState, encodeLightingSelection, encodeLightingState, lightEffectAddress,
} from "../src/lighting.ts";
import { macroAddress } from "../src/macros.ts";

let valid = true;

export function key(
  system: "win" | "mac" | "iOS" | "android", layer: "normal" | "fn" | "fn2",
  index: 0 | 127, value: 0 | 4660 | 65535,
) {
  const address = keymapEntryAddress(system, layer, index);
  const writable = (system === "win" || system === "mac") && layer !== "fn2";
  const result = decodeKeyAssignment(encodeKeyAssignment({ type: 130, value }));
  valid = isSafeConfigurationRange(address, 4) === writable && result.type === 130 && result.value === value;
}

export function layer() {
  const assignments = [];
  for (let i = 0; i < 128; i++) assignments.push({ type: 2, value: 256 + i });
  const bytes = encodeKeymap(assignments);
  const decoded = decodeKeymap(bytes);
  valid = bytes.length === 512 && decoded.length === 128;
  for (let i = 0; i < 128; i++) valid = valid && decoded[i]!.value === 256 + i && decoded[i]!.type === 2;
}

export function storage(slot: 0 | 14, effect: 0 | 15, index: 0 | 127) {
  const macro = macroAddress(slot);
  const light = lightEffectAddress(effect);
  const custom = customLightAddress(index);
  valid = macro === 10064 + 384 * slot && isSafeConfigurationRange(macro, 384) &&
    light === 8544 + 32 * effect && isSafeConfigurationRange(light, 32) &&
    custom === 6176 + 10 * index && !isSafeConfigurationRange(custom, 10);
}

export function range(start: 0 | 1536 | 8496 | 8544 | 9408 | 9416 | 9418 | 9420 | 10064) {
  const length = start === 0 || start === 1536 ? 1024 : start === 8496 ? 6 :
    start === 8544 ? 512 : start === 10064 ? 5760 : 2;
  valid = isSafeConfigurationRange(start, length) && !isSafeConfigurationRange(start, 0) &&
    !isSafeConfigurationRange(start - 1, length + 1) && !isSafeConfigurationRange(start, length + 1);
}

export function light(speed: 0 | 1 | 15, brightness: 0 | 7 | 15) {
  const bytes = encodeCustomLight({ type: 1, streamIndex: 2, streamListIndex: 3, runningIndex: 4,
    runningListIndex: 5, speed, brightness, color: { red: 255, green: 0, blue: 1 } });
  const result = decodeCustomLight(bytes);
  valid = result.speed === speed && result.brightness === brightness && result.runningIndex === 4;
}

export function lighting(mode: 0 | 6 | 85, enabled: boolean) {
  const state = decodeLightingState(encodeLightingState({ mode, enabled, offTime: 30 }));
  const selection = encodeLightingSelection(mode, enabled);
  const effect = decodeLightEffect(encodeLightEffect({ colorIndex: 0, speed: 3, brightness: 4,
    colors: [{ red: 255, green: 17, blue: 0 }] }));
  valid = state.mode === mode && state.enabled === enabled && state.offTime === 30 &&
    selection.length === 4 && selection[0] === mode && selection[2] === (enabled ? 1 : 0) &&
    effect.colors.length === 7 && effect.colors[0]!.green === 17 && effect.colors[6]!.red === 0;
}

export function split(start: 0 | 250 | 16373) {
  const reads = buildReadFlashCommands(start, 11);
  const writes = buildWriteFlashCommands(start, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  valid = reads.length === 2 && writes.length === 2 && writes[1]![5] === 11;
  for (const reports of [reads, writes]) {
    for (let i = 0; i < 2; i++) {
      const report = reports[i]!;
      const address = report[2]! * 256 + report[3]!;
      valid = valid && isValidReport(report) && address === start + 10 * i && report[4] === (i === 0 ? 138 : 129);
    }
  }
}

export const recordsIntact = () => valid;
