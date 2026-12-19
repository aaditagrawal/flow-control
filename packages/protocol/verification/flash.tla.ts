import { parseFlashReadResponse } from "../src/commands.ts";

let address = 0;
let length = 0;
let accepted = false;
let intact = true;

export function receive(start: 0 | 255 | 16374 | 16383 | 16384, size: 0 | 1 | 2 | 10 | 11) {
  address = start;
  length = size;
  accepted = false;
  intact = true;
  try {
    const response = parseFlashReadResponse([8, 0, start >> 8, start & 255, 128 + size, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0]);
    accepted = true;
    intact = response.address === start && response.data.length === size;
    for (let i = 0; i < size; i++) intact = intact && response.data[i] === i + 1;
  } catch (error) {
    if (accepted || !(error instanceof Error)) throw error;
  }
}

export const validChunk = () => accepted === (length >= 1 && length <= 10 && address + length <= 16384);
export const dataPreserved = () => intact;
