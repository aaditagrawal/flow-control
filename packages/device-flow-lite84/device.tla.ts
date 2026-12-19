import {
  actions, capabilities, defaults, flashIndexByKeyId, keyboardAction, lightingModes,
  physicalLayout, pollingRates, sharedDriverPollingRates, webLightSleepTimes, windowsSleepTimes,
  type HostSystem, type Layer,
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
  return unknown.every(id => catalog.includes(id)) && unique([...catalog, ...generated])
    && unique(actions.filter(a => a.type !== null).map(a => `${a.type}:${a.value}`))
    && actions.every(a => unknown.includes(a.id) ? a.type === null && a.value === null
      : Number.isInteger(a.type) && Number.isInteger(a.value));
}

export function settingsAgree() {
  const rates = capabilities.settings.pollingRatesHzConfirmed;
  return !device.firmwareUpdateEnabled && device.macroSlotsConfirmed === capabilities.macro.maximumSlots
    && device.systems.join() === capabilities.systems.join() && device.layers.join() === capabilities.layers.join()
    && capabilities.lighting.singleColor && lightingModes.length === 12 && unique(lightingModes.map(m => m.id))
    && lightingModes.every(m => !m.capabilities.includes("color"))
    && [capabilities.lighting.speedValues, capabilities.lighting.brightnessValues].every(values => values.length === 5 && unique(values))
    && [pollingRates, sharedDriverPollingRates, webLightSleepTimes, windowsSleepTimes].every(options =>
      unique(options.map(o => o.value)) && unique(options.map(o => o.label)))
    && pollingRates.length === rates.length && pollingRates.every((o, i) =>
      rates[i] <= 1000 && o.label === `${rates[i]} Hz` && o.value * rates[i] === 1000);
}

export function sleepLabelsMatchUnits() {
  const duration = (seconds: number) => seconds < 60 ? `${seconds} seconds`
    : seconds === 60 ? "1 minute" : `${seconds / 60} minutes`;
  return webLightSleepTimes.every(o => o.label === duration(o.value * 10))
    && windowsSleepTimes.every(o => o.label === duration(o.value));
}

let host: HostSystem = "win";
let layer: Layer = "normal";

export function select(system: HostSystem, mode: Layer) {
  host = system;
  layer = mode;
}

export function bindingsResolve() {
  const bindings = defaults[host][layer];
  return bindings.length === (layer === "normal" ? 84 : host === "win" ? 16 : 12)
    && unique(bindings.map(b => b.keyId)) && bindings.every(b => keys.includes(b.keyId)
      && (catalog.includes(b.actionId) || generated.includes(b.actionId)));
}

export function normalBindingsMatchLayout() {
  if (layer !== "normal") return true;
  return physicalLayout.every(key => {
    const binding = defaults[host].normal.find(b => b.keyId === key.id);
    if (key.id === "fn") return key.hidUsage === undefined && binding?.actionId === "fn";
    if (key.hidUsage === undefined || !binding) return false;
    if (key.hidUsage < 0xe0 || key.hidUsage > 0xe7) {
      return binding.actionId === keyboardAction(key.hidUsage, key.label).id;
    }

    // HID modifier usages 0xe0–0xe7 correspond to mask bits 0–7. The Mac
    // legend on Alt/⌘ implies Right Command, not a confirmed device read.
    const command = host === "mac" && key.label === "Alt/⌘";
    const action = actions.find(a => a.id === binding.actionId);
    if (action?.type !== 1) return false;
    if (command) return action.id === "modifier-meta-right" && action.value === 0x80 && binding.evidence === "inferred";
    return action.id === `modifier-${key.id}` && action.value === 1 << (key.hidUsage - 0xe0);
  });
}

export function fnOverridesMatchHost() {
  if (layer !== "fn") return true;
  const other = defaults[host === "win" ? "mac" : "win"].fn;
  return defaults[host].fn.every(({ keyId, actionId }) => {
    if (/^f([1-9]|1[0-2])$/.test(keyId)) {
      return catalog.includes(actionId) && other.some(b => b.keyId === keyId && b.actionId === actionId);
    }
    return host === "win" && ["alt-right", "print-screen", "insert", "delete"].includes(keyId);
  });
}
