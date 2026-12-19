import { pollingRateFromFlash, pollingRateToFlash } from "../src/settings.ts";

let requested = 1000;
let code = 1;
let decoded = 1000;

export function setRate(rate: 125 | 250 | 500 | 1000 | 2000 | 4000 | 8000) {
  requested = rate;
  code = pollingRateToFlash(rate);
  decoded = pollingRateFromFlash(code);
}

// These rates would alias the other side of the divisor/multiplier split.
export function ambiguous(rate: 50 | 1500) {
  try {
    const encoded = pollingRateToFlash(rate);
    requested = rate;
    code = encoded;
    decoded = pollingRateFromFlash(code);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
}

export const fitsComplement = () => code > 0 && code <= 85;
export const roundTrip = () => decoded === requested;
