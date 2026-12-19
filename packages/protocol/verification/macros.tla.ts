import { encodeMacro, isValidMacroChecksum } from "../src/macros.ts";

let requested = "";
let nameLength = 0;
let accepted = false;
let integrity = true;

export function store(name: "" | "A" | "\uFEFFA" | "鍵", status: 0 | 1) {
  requested = name;
  accepted = false;
  nameLength = 0;
  try {
    const bytes = encodeMacro({ name, events: [{ status, type: 2, value: 4660, delay: 258 }] });
    accepted = true;
    nameLength = bytes[0]!;
    integrity = isValidMacroChecksum(bytes);
    bytes[33] = 0;
    integrity = integrity && !isValidMacroChecksum(bytes);
  } catch (error) {
    if (accepted || name !== "") throw error;
  }
}

// decodeMacro treats a zero length as an unused slot. TextDecoder is not modeled by TLA-ts.
export const retained = () => accepted ? nameLength > 0 && nameLength <= 30 : requested === "";
export const detectsDamage = () => integrity;
