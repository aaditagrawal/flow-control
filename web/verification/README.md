# What the web checker covers

TLA-ts reported **22 counterexamples to nine safety properties** across eight models. The same models report none after the fixes. Several traces reach the same bug with different settings or retry counts.

The models import the app's [boundary checks](../src/guards.ts) and [session decisions](../src/session.ts). They model the actions around those decisions. TLA-ts does not execute React, the browser event loop, WebHID or firmware. The tests exercise the actual profile validator and client with synthetic reports.

## Reproduce both runs locally

Run from the repository root on this branch with Bun 1.3.14 and Node 26.15.1. The lockfile pins `tla` 0.0.22. No keyboard, JVM or online checker is needed. The first commit extracts the old decisions from `d10a176` without fixing them. That gives TLA-ts synchronous code to import, since it skips exported async actions. The second commit changes the app, not the models.

```sh
git worktree add --detach ../flow-before eba7c439521577093a361a33d38e477c63165438
(cd ../flow-before/web && bun install --frozen-lockfile && bun run verify) # exit 12
(cd ../flow-before/web && bun test)                                     # 7 pass, 9 fail
(cd web && bun install --frozen-lockfile && bun run verify)               # exit 0
(cd web && bun run check)                                                # 18 pass, lint and build
git diff --exit-code eba7c43 HEAD -- 'web/verification/*.tla.ts'
git worktree remove ../flow-before
```

`bun run verify` runs `tla -noTE -continue -frame 'verification/*.tla.ts'`. For a single model, run `bun run tla verification/ownership.tla.ts -noTE -continue -frame` in `web`. `-continue` reports additional violating states after the first failure. Check the displayed action domains and invariant lists: no exports were skipped in these runs. The frames describe the search; `ProgramCode` line numbers in the traces are generated locations. The links below map the action names back to TypeScript.

## Each model finished with an empty queue

Numbers are **generated / distinct / maximum depth**. Each row is a separate breadth-first search. A distinct state may represent many inputs with the same outcome. Totals across graphs are 1,835 / 82 before and 1,464 / 63 after.

| Model | Bounds | Before | After | Failing traces before |
| --- | --- | ---: | ---: | ---: |
| [Apply](apply.tla.ts) | One setting, 125/500/1000 Hz, one in-flight snapshot, success/failure | 142 / 33 / 8 | 124 / 27 / 7 | 6 |
| [Events](events.tla.ts) | Type −1/0/15/16; value and delay each −1/0/65535/65536 | 513 / 8 / 2 | 513 / 8 / 2 | 3 |
| [Flash](flash.tla.ts) | Expected address 256, actual 256/257, request 1–10 bytes, reply 0–10 | 661 / 3 / 2 | 441 / 2 / 2 | 1 |
| [Lighting](lighting.tla.ts) | Brightness −1/0/4/5, speed 0/4/5; switch `"false"`, 0, true, false | 145 / 3 / 2 | 97 / 2 / 2 | 1 |
| [Names](names.tla.ts) | 0/1/29/30/31 ASCII letters plus 0/1/15/16 `é`; 0/70/71 events | 301 / 5 / 2 | 241 / 4 / 2 | 2 |
| [Ownership](ownership.tla.ts) | One client, one pending slot, two request roles, same/different commands | 21 / 11 / 7 | 19 / 10 / 7 | 2 |
| [Retry](retry.tla.ts) | Four attempts; usable connection and timeout independently true/false | 29 / 7 / 4 | 17 / 4 / 4 | 3 |
| [Session](session.tla.ts) | One connected editor, eligible dirty draft, Connect/Apply/disconnect/finish with success or failure | 23 / 12 / 4 | 12 / 6 / 4 | 4 |

## All 22 baseline counterexamples

Arrows give the calls in checker order after the initial state. Each numbered trace starts fresh. These are representatives of distinct violating states, not every possible failing input.

### A successful Apply erased a later edit

`keepLaterEdit` starts with 1000 Hz saved and staged. [Edit](../src/App.tsx#L369) changes the draft, [Apply](../src/App.tsx#L498-L516) captures it, and `finish(true)` returns that snapshot. Previously the last completion overwrote the newer choice. [afterApply](../src/session.ts#L19-L21) now keeps the changed draft while advancing the saved baseline.

1. `edit(125) → apply → edit(500) → finish(true)`
2. `edit(125) → apply → edit(1000) → finish(true)`
3. `edit(500) → apply → edit(125) → finish(true)`
4. `edit(500) → apply → edit(1000) → finish(true)`
5. `edit(125) → apply → finish(true) → edit(1000) → apply → edit(125) → finish(true)`
6. `edit(125) → apply → finish(true) → edit(1000) → apply → edit(500) → finish(true)`

### Imports passed checks that the device format could not satisfy

`stage` supplies a field of an otherwise valid profile. [validateProfile and validateMacros](../src/profile.ts#L31-L48) now enforce the [lighting and macro limits](../src/guards.ts#L14-L28). The client [checks edited macros before its first write](../src/hid.ts#L302-L304), so a later encoding error cannot leave earlier settings written for these cases.

7. `encodableEvent: stage(-1,-1,0)` accepted both an invalid type and an invalid value.
8. `encodableEvent: stage(0,-1,0)` accepted a negative 16-bit value.
9. `encodableEvent: stage(-1,0,0)` accepted a negative four-bit type. The third argument is delay.
10. `exactReadback: receive(256,1,0)` requested one byte and received none. [readFlash](../src/hid.ts#L198-L220) accepted the address, leaving an invented zero in the buffer that could pass write verification. It now requires the exact chunk size too.
11. `booleanSwitch: stage(0,0,0)` supplied brightness 0, speed 0 and switch tag 0, the string `"false"`. This truthy value [would turn lighting on](../src/hid.ts#L331-L333).
12. `readableMacro: stage(0,0,0)` accepted an empty name, which [readMacro](../src/hid.ts#L237-L245) treats as an unused slot.
13. `readableMacro: stage(29,1,0)` accepted 29 ASCII letters plus `é`: 30 UTF-16 units but 31 UTF-8 bytes. The [encoder](../../packages/protocol/src/macros.ts#L22-L38) allows 30 bytes.

### A late failure could cancel another request or cause a resend

`sendFirst` and `sendSecond` enter [transactOnce](../src/hid.ts#L163-L184). An [input report](../src/hid.ts#L153-L161) can free the slot before the first send promise settles. `rejectFirst` then cleared a different waiter with the same command. [Cleanup](../src/hid.ts#L147-L151) now checks object identity. [Retries](../src/hid.ts#L186-L196) require the client's own timeout and a usable connection, as required by the [safety policy](../../docs/safety.md).

14. `preserveWaiter: sendFirst → report → sendSecond(true) → rejectFirst` lost the second read and its timer.
15. `preserveWaiter: sendFirst → report → sendSecond(true) → rejectFirst → sendFirst` reused that slot while the second caller still waited.
16. `retryOnlyTimeouts: fail(true,false)` retried a non-timeout on an open device, starting attempt 2.
17. `fail(true,false) → fail(true,false)` started attempt 3.
18. `fail(true,false) → fail(true,false) → fail(true,false)` started attempt 4.

### Connect could overlap Apply and leave controls stuck

The [connected device button](../src/App.tsx#L528) could [start another connection](../src/App.tsx#L414-L430). [Apply](../src/App.tsx#L498-L516) or [disconnect](../src/App.tsx#L404-L412) invalidated the previous operation token, so its `finally` could not clear the busy flags. The [session reducer and button guard](../src/session.ts#L5-L17) now reset on release and block opening an already connected client.

19. `oneOperation: connect → apply` set both busy flags.
20. `canReconnect: connect → disconnect` left Connecting set.
21. `canReconnect: apply → disconnect` left Applying set.
22. `canReconnect: connect → apply → disconnect` left both set.

## What the checks assume and omit

- These are finite safety checks, with no fairness, temporal progress claim, random sampling or depth cutoff. The reported depths are results. The models are independent; they do not search their Cartesian product.
- The session model treats a stale completion as a no-op, matching the token guard. The Apply model uses rates as snapshot values, assumes immutable edits and successful readback equal to the submission, and omits metadata. [Session tests](../src/session.test.ts) also use distinct object references. In Chromium with delayed mock reads/writes, 125 Hz verified while the later 500 Hz edit stayed pending; disconnect enabled reconnect and a stale completion did not replace the new session.
- Input models check the imported decisions, not whole JSON documents or arbitrary Unicode. [Profile tests](../src/config.test.ts) supply full profiles. Keymap semantics, unsupported labels, macro recording, lighting-selection races and unrelated UI flows are outside these checks.
- Report shapes assume the protocol parser has accepted the status, opcode and outer report length. The ownership model permits an early matching report followed by send rejection; this was reproduced with a fake device, not observed on hardware. [WebHID tests](../src/hid.test.ts) cover the event handler, real timer, send failures, close and short readback. No proof covers browser scheduling, a send promise that never settles, delayed duplicate packets, physical flash durability, rollback after disconnect or firmware behavior.
