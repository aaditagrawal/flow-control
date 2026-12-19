import { keyboardAction } from "./src/actions.ts";

// A usage ID within a HID usage page is an unsigned 16-bit integer.
const samples = { negative: -1, fraction: 4.5, overflow: 65536, nan: NaN, infinity: Infinity,
  zero: 0, letter: 4, byte: 255, high: 256, last: 65535 };
let sample = "letter" as keyof typeof samples;

export function choose(input: "negative" | "fraction" | "overflow" | "nan" | "infinity" | "zero" | "letter" | "byte" | "high" | "last") {
  sample = input;
}

export function usageRoundTripsOrRejects() {
  const usage = samples[sample];
  const valid = sample === "zero" || sample === "letter" || sample === "byte" || sample === "high" || sample === "last";
  try {
    const action = keyboardAction(usage, "Key");
    return valid && action.type === 2 && action.value === usage && action.label === "Key"
      && /^keyboard-[0-9a-f]{2,4}$/.test(action.id) && parseInt(action.id.slice(9), 16) === usage;
  } catch (error) {
    return !valid && error instanceof RangeError;
  }
}
