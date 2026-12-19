import {
  decodeKeyboardSettings, encodeKeyboardSettings, pollingRateFromFlash, pollingRateToFlash,
} from "../src/settings.ts";

let action = "set";
let rate = 1000;
let code = 1;
let result = 1000;
let recordMatches = true;

export function setRate(requested: 125 | 250 | 500 | 1000 | 2000 | 4000 | 8000) {
  action = "set";
  rate = requested;
  code = pollingRateToFlash(rate);
  result = pollingRateFromFlash(code);
  try {
    const record = encodeKeyboardSettings({
      pollingRate: rate, bootAnimation: 2, bootAnimationEnabled: true, forbidKeyFunction: 0,
      currentSystem: "mac", fnLock: 1, fullKeyLock: 0, musicMode: 0, scanKeyTime: 3, multikeyType: 1, wasdSwap: 0,
    });
    recordMatches = record[0] === code && record[1] === 85 - code && decodeKeyboardSettings(record).pollingRate === result;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    recordMatches = false;
  }
}

// These rates would alias the other side of the divisor/multiplier split.
export function ambiguous(requested: 50 | 1500) {
  action = "ambiguous";
  rate = requested;
  recordMatches = true;
  try {
    code = pollingRateToFlash(rate);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    code = -1;
    result = -1;
    return;
  }
  result = pollingRateFromFlash(code);
}

// A read followed by a write must also preserve fractional divisor rates.
export function rewrite(original: 1 | 3 | 7 | 15 | 16 | 64 | 85) {
  action = "rewrite";
  rate = pollingRateFromFlash(original);
  code = original;
  recordMatches = true;
  try {
    result = pollingRateToFlash(rate);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    result = -1;
  }
}

export const fitsComplement = () => action !== "set" || (code > 0 && code <= 85 && recordMatches);
export const roundTrip = () => action !== "set" || result === rate;
export const noAlias = () => action !== "ambiguous" || code === -1;
export const preservesCode = () => action !== "rewrite" || result === code;
