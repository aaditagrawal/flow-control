import { decodeMacro, encodeMacro, isValidMacroChecksum } from "../src/macros.ts";

let requested = "";
let nameLength = 0;
let accepted = false;
let integrity = true;

export function store(name: "" | "A" | "\uFEFFA" | "鍵", status: 0 | 1) {
  requested = name;
  accepted = false;
  nameLength = 0;
  integrity = true;
  try {
    const bytes = encodeMacro({ name, events: [{ status, type: 2, value: 4660, delay: 258 }] });
    accepted = true;
    nameLength = bytes[0]!;
    integrity = bytes[31] === 1 && bytes[32] === (status === 0 ? 130 : 66) &&
      bytes[33] === 52 && bytes[34] === 18 && bytes[35] === 1 && bytes[36] === 2 && isValidMacroChecksum(bytes);
    bytes[33] = 0;
    integrity = integrity && !isValidMacroChecksum(bytes);
  } catch (error) {
    if (accepted || name !== "" || !(error instanceof RangeError)) throw error;
  }
}

// TextDecoder is a host API. Only empty slots return before reaching it.
export function unused(fill: 0 | 255) {
  integrity = decodeMacro(new Uint8Array(384).fill(fill)) === null;
}

export const retained = () => requested === "" ? !accepted : accepted && nameLength > 0 && nameLength <= 30;
export const detectsDamage = () => integrity;
