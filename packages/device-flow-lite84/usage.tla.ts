import { keyboardAction } from "./src/actions.ts";

// Keep non-finite values out of the state encoding. Each name selects a real JS number.
const invalid = { negative: -1, fraction: 4.5, overflow: 65536, nan: NaN, infinity: Infinity, negativeInfinity: -Infinity };
type Sample = "valid" | keyof typeof invalid;
let sample: Sample = "valid";

export function choose(input: Sample) {
  sample = input;
}

export function usageRoundTripsOrRejects() {
  if (sample !== "valid") {
    try {
      keyboardAction(invalid[sample], "Key");
      return false;
    } catch (error) {
      return error instanceof RangeError;
    }
  }

  // This factory is stateless. Check the entire usage page in one state instead
  // of exploring every pair of consecutive calls as separate transitions.
  for (const label of ["Key", "", "⌘"]) {
    for (let usage = 0; usage <= 65535; usage++) {
      const action = keyboardAction(usage, label);
      if (action.type !== 2 || action.category !== "keyboard" || action.value !== usage || action.label !== label
        || action.evidence !== "official-shared-driver" || !/^keyboard-([0-9a-f]{2}|[1-9a-f][0-9a-f]{2,3})$/.test(action.id)
        || parseInt(action.id.slice(9), 16) !== usage) return false;
    }
  }
  return true;
}
