import { expect, test } from "bun:test";
import { defaults, keyboardAction } from "./src/index.ts";

test("Alt/⌘ follows the host on the normal layer", () => {
  const right = binding => binding.keyId === "alt-right";
  expect(defaults.win.normal.find(right).actionId).toBe("modifier-alt-right");
  expect(defaults.mac.normal.find(right)).toMatchObject({ actionId: "modifier-meta-right", evidence: "inferred" });
  expect(defaults.win.fn.find(right).actionId).toBe("menu");
  expect(defaults.mac.fn.find(right)).toBeUndefined();
});

for (const usage of [-1, 4.5, 65536, NaN, Infinity, -Infinity]) {
  test(`reject invalid usage ${usage}`, () => {
    expect(() => keyboardAction(usage, "Key")).toThrow(RangeError);
  });
}

test("every unsigned 16-bit usage keeps its value and canonical ID", () => {
  for (let usage = 0; usage <= 65535; usage++) {
    const action = keyboardAction(usage, "Key");
    expect(action.value).toBe(usage);
    expect(action.id).toBe(`keyboard-${usage < 16 ? "0" : ""}${usage.toString(16)}`);
  }
});
