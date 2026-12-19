import { isValidReport } from "../src/bytes.ts";
import { buildReadFlashCommands, buildWriteFlashCommands } from "../src/commands.ts";
import { isSafeConfigurationRange } from "../src/constants.ts";
import { decodeKeyAssignment, encodeKeyAssignment, keymapEntryAddress } from "../src/keymap.ts";
import {
  decodeCustomLight, encodeCustomLight, decodeLightEffect, encodeLightEffect,
  decodeLightingState, encodeLightingState,
} from "../src/lighting.ts";

let valid = true;

export function key(system: "win" | "mac" | "iOS" | "android", layer: "normal" | "fn" | "fn2", index: 0 | 127, value: 0 | 4660 | 65535) {
  const address = keymapEntryAddress(system, layer, index);
  const writable = (system === "win" || system === "mac") && layer !== "fn2";
  const result = decodeKeyAssignment(encodeKeyAssignment({ type: 130, value }));
  valid = isSafeConfigurationRange(address, 4) === writable && result.type === 130 && result.value === value;
}

export function light(speed: 0 | 1 | 15, brightness: 0 | 7 | 15) {
  const bytes = encodeCustomLight({ type: 1, streamIndex: 2, streamListIndex: 3, runningIndex: 4,
    runningListIndex: 5, speed, brightness, color: { red: 255, green: 0, blue: 1 } });
  const result = decodeCustomLight(bytes);
  valid = result.speed === speed && result.brightness === brightness && result.runningIndex === 4;
}

export function lighting(mode: 0 | 6 | 85, enabled: boolean) {
  const state = decodeLightingState(encodeLightingState({ mode, enabled, offTime: 30 }));
  const effect = decodeLightEffect(encodeLightEffect({ colorIndex: 0, speed: 3, brightness: 4,
    colors: [{ red: 255, green: 17, blue: 0 }] }));
  valid = state.mode === mode && state.enabled === enabled && state.offTime === 30 &&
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
