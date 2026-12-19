# LoFree protocol core

Pure TypeScript codecs for the LoFree report-8 keyboard configuration protocol. This package performs no HID I/O; web and desktop transports send the returned 16-byte payload with WebHID report ID `0x08`.

The public API covers:

- identity/CID/MID/transport, online state, battery, firmware version, and current-profile reads;
- bounded flash reads and writes, split into the protocol's 10-byte chunks;
- 128-entry Win/Mac/iOS/Android keymap layers;
- 15 macro slots;
- lighting state, effect, and custom-light records;
- polling rate and keyboard setting records.

Intentionally excluded: firmware/bootloader, pairing, factory reset/clear-setting, and receiver mutation commands.

## Safety and known uncertainties

- The byte framing, checksum, addresses, and codecs reproduce LoFree's official web client. Golden vectors lock these down.
- The Flow Lite 84 configuration advertises only Win/Mac and normal/Fn maps. The generic firmware reserves iOS/Android and Fn2 storage, but UI consumers should not expose those without a CID/MID capability match.
- Generic lighting storage supports RGB and custom maps. Flow Lite hardware is white-backlight only, so consumers must capability-gate RGB/custom-light controls.
- The official client's single-custom-light setter appears to overwrite byte 3 with a checksum; its full-profile encoder correctly writes the checksum to byte 9. This package uses the internally consistent full-profile layout (checksum at byte 9).
- The generic polling-rate encoder inverts the reader (2000/4000/8000 Hz use codes 16/32/64). This differs from the official full-profile helper. Flow Lite advertises only 1000 Hz; keep higher rates capability-gated until verified on another model.
- Macro names occupy 1–30 UTF-8 bytes. A zero length marks an unused slot. Decoding a populated record rejects malformed UTF-8 and invalid event checksums.
- Command responses from the official client are not report-checksum validated, so parsers validate opcode/status/shape only.

## Local verification

Run from `packages/protocol` with Bun and Node.js:

```sh
bun install --frozen-lockfile
bun run typecheck
bun test
npx --yes tla@0.0.22 'verification/*.tla.ts' -strictThrows -continue -noTE
```

The [TLA-ts models](verification/) import the codecs directly. Each action is a synchronous call or round trip. The parameter unions define the finite inputs. Run a single file with `-frame` to see the actions and invariants. `-continue` asks for more counterexamples after a failure.

| Model | What it checks |
| --- | --- |
| `flash` | Accepted read replies have 1–10 bytes inside the 16 KiB flash. Addresses and data survive parsing. |
| `rates` | Rates survive settings writes, unrepresentable rates fail, and reading then rewriting a code preserves it. |
| `macros` | Empty names cannot produce occupied records. Event layout, one-byte corruption detection and erased-slot handling match the format. |
| `records` | Keymap and lighting fields, storage boundaries, write permissions and 11-byte transfer splitting match the protocol. |
| `reports` | Command framing, outgoing checksums, identity, status, battery, online, profile and version fields match selected vectors. |

These are bounded safety checks on dense byte inputs. They do not cover HID transactions, matching a reply to a particular request, or hardware support. `records` and `reports` keep only a pass/fail bit, so successful calls all reach the same state. TLA-ts 0.0.22 cannot evaluate `TextDecoder`; Bun tests cover populated macro decoding, including UTF-8 and checksum rejection.
