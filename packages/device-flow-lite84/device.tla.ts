import {
  actions, capabilities, defaults, flashIndexByKeyId, keyboardAction, lightingModes,
  physicalLayout, pollingRates, sharedDriverPollingRates, webLightSleepTimes, windowsSleepTimes,
} from "./src/index.ts";
import device from "./device.json" with { type: "json" };

const unique = (items: readonly unknown[]) => new Set(items).size === items.length;
const keys = physicalLayout.map(key => key.id);
const usages = physicalLayout.flatMap(key => key.hidUsage === undefined ? [] : [key.hidUsage]);
const catalog = actions.map(action => action.id);
const generated = usages.map(usage => keyboardAction(usage, "Key").id);

export function layoutIsAddressable() {
  const slots = Object.values(flashIndexByKeyId);
  return keys.length === 84 && keys.length === device.physicalKeyCount && keys.length === capabilities.physicalKeyCount
    && unique(keys) && usages.length === 83 && unique(usages) && unique(slots) && slots.length === keys.length
    && keys.every(id => Object.hasOwn(flashIndexByKeyId, id))
    && slots.every(slot => Number.isInteger(slot) && slot >= 0 && slot < 128)
    && physicalLayout.every(a => a.width > 0 && (a.height ?? 1) > 0 && physicalLayout.every(b =>
      a === b || a.x + a.width <= b.x || b.x + b.width <= a.x ||
      a.y + (a.height ?? 1) <= b.y || b.y + (b.height ?? 1) <= a.y));
}

export function catalogIsUnambiguous() {
  const unknown = ["multi-screen", "menu", "voice-assistant", "lock"];
  return unique([...catalog, ...generated]) && unique(actions.filter(a => a.type !== null).map(a => `${a.type}:${a.value}`))
    && actions.every(a => unknown.includes(a.id) ? a.type === null && a.value === null
      : Number.isInteger(a.type) && Number.isInteger(a.value));
}

export function settingsAgree() {
  return !device.firmwareUpdateEnabled && device.macroSlotsConfirmed === capabilities.macro.maximumSlots
    && device.systems.join() === capabilities.systems.join() && device.layers.join() === capabilities.layers.join()
    && capabilities.lighting.singleColor && lightingModes.length === 12 && unique(lightingModes.map(m => m.id))
    && lightingModes.every(m => !m.capabilities.includes("color"))
    && unique(capabilities.lighting.speedValues) && unique(capabilities.lighting.brightnessValues)
    && [pollingRates, sharedDriverPollingRates, webLightSleepTimes, windowsSleepTimes].every(options =>
      unique(options.map(o => o.value)) && unique(options.map(o => o.label)))
    && pollingRates.map(o => parseInt(o.label)).join() === capabilities.settings.pollingRatesHzConfirmed.join()
    && pollingRates.every(o => o.value * parseInt(o.label) === 1000);
}

let host = "win" as "win" | "mac";
let layer = "normal" as "normal" | "fn";

export function select(system: "win" | "mac", mode: "normal" | "fn") {
  host = system;
  layer = mode;
}

export function bindingsResolve() {
  const bindings = defaults[host][layer];
  return bindings.length === (layer === "normal" ? 84 : host === "win" ? 16 : 12)
    && unique(bindings.map(b => b.keyId)) && bindings.every(b => keys.includes(b.keyId)
      && (catalog.includes(b.actionId) || generated.includes(b.actionId)));
}

// Interpret Alt/⌘ as the Windows/Mac semantic legend, not a firmware capture.
export function rightModifierMatchesLegend() {
  return layer !== "normal" || defaults[host].normal.find(b => b.keyId === "alt-right")?.actionId ===
    (host === "mac" ? "modifier-meta-right" : "modifier-alt-right");
}
