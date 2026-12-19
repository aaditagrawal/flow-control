import { isValidReport } from "../src/bytes.ts";
import {
  buildBatteryCommand, buildCurrentProfileCommand, buildDeviceVersionCommand, buildIdentityCommand, buildOnlineCommand,
  parseBatteryResponse, parseCurrentProfileResponse, parseIdentityResponse, parseOnlineResponse, parseVersionResponse,
} from "../src/commands.ts";

let valid = true;

export function commands(nonce: 0 | 255) {
  const identity = buildIdentityCommand([nonce, 1, 2, 3, 4, 5, 6, 7]);
  const reads = [buildOnlineCommand(), buildBatteryCommand(), buildCurrentProfileCommand(), buildDeviceVersionCommand()];
  const opcodes = [3, 4, 14, 18];
  valid = identity[0] === 1 && identity[4] === 136 && identity[5] === nonce && identity[12] === 7 && isValidReport(identity);
  for (let i = 0; i < reads.length; i++) {
    const report = reads[i]!;
    valid = valid && report[0] === opcodes[i] && report[4] === 128 && isValidReport(report);
    report[5] = 1;
    valid = valid && !isValidReport(report);
  }
}

export function identity(transport: 0 | 1 | 2 | 3 | 4 | 5) {
  const id = parseIdentityResponse([1, 0, 0, 0, 0, 0, 0, 0, 0, 19, 37, transport, 0, 0, 0, 0]);
  const limits = [1000, 4000, 1000, 8000, 2000, 8000];
  valid = id.cid === 19 && id.mid === 37 && id.transportType === transport &&
    id.wired === (transport === 2 || transport === 3) && id.maxPollingRate === limits[transport];
}

export function responses(flag: 0 | 1, value: 0 | 1 | 255) {
  const online = parseOnlineResponse([3, 0, 0, 0, 0, flag, 1, 2, 3, 0, 0, 0, 0, 0, 0, 0]);
  const battery = parseBatteryResponse([4, 0, 0, 0, 0, value, flag, 15, 160, 0, 0, 0, 0, 0, 0, 0]);
  const version = parseVersionResponse([18, 0, 0, 0, 0, 1, value, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const profile = parseCurrentProfileResponse([14, 0, 0, 0, 0, value, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  valid = online.online === (flag === 1) && online.address[0] === 3 && online.address[2] === 1 &&
    battery.charging === (flag === 1) && battery.level === value && battery.voltageMillivolts === 4000 &&
    version === (value === 255 ? "v1.ff" : value === 1 ? "v1.01" : "v1.00") && profile === value;
}

export function status(opcode: 3 | 4, status: 0 | 1 | 255) {
  let accepted = false;
  try {
    parseBatteryResponse([opcode, status, 0, 0, 0, 74, 0, 15, 160, 0, 0, 0, 0, 0, 0, 0]);
    accepted = true;
  } catch (error) {
    if (!(error instanceof Error)) throw error;
  }
  valid = accepted === (opcode === 4 && status === 0);
}

export const reportsIntact = () => valid;
