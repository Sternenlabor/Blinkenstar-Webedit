# Transfer to the Blinkenstar

The editor sends the whole library to the Blinkenstar as sound through an audio cable. The Blinkenstar cannot answer, so the editor cannot ask which firmware it is talking to. Since version 1.4.0 every transfer therefore plays the signals for all firmware versions one after the other, the fastest first. Nobody has to choose a protocol.

## What is played

| Part | For | Length |
| --- | --- | --- |
| Fast signal, every block twice | firmware 1.1 and later | about 0.25 s per 32 bytes, plus 0.5 s |
| Silence | | 1 s |
| v2 signal | firmware before 1.1 | about 0.9 s per 32 bytes, plus 2 s |
| v1 signal | the first Blinkenrocket firmware | about 0.04 s per 32 bytes |

- Firmware 1.1 stores the fast signal, shows the new content and ignores the rest of the playback.
- Older firmware does not react to the fast signal and receives the v2 signal as before.
- If the fast signal arrives damaged beyond what its second pass repairs, firmware 1.1 uses the v2 signal as well.

A full library of 7,936 bytes reaches firmware 1.1 in about half a minute; the v2 signal needs more than three minutes for it. The fast signal also works at about a fifth of the volume the v2 signal needs. Turning the volume up to maximum is still the right advice, because the editor cannot know which firmware is listening.

Since version 1.5.0 the parts differ in how they spell a text with special characters: the fast signal carries them as typed, the v2 and v1 signals an ASCII spelling (`Gruesse` for `Grüße`), because the firmware that depends on them has no glyphs for anything else. Firmware 1.3 shows the special characters; firmware 1.1 and 1.2 need that update for them. See [Characters in texts](characters.md).

The firmware version is the start of the text an empty Blinkenstar scrolls after power-up, for example `v1.1`.

## The dialog

While the fast signal plays, the transfer dialog shows the progress of that part only, so a current Blinkenstar is done when the bar is full.

![Transfer dialog during the fast part](images/transfer-fast-part.jpg)

For the rest of the playback the dialog says that it is transferring for older Blinkenstars, starts the bar again and adds a hint with a `Done` button. `Done` stops the playback and closes the dialog. During the fast part the playback cannot be cancelled, as before.

![Transfer dialog during the part for older firmware, with the hint and the Done button](images/transfer-older-firmware-part.jpg)

![The same dialog on a phone-sized screen](images/transfer-older-firmware-part-mobile.jpg)

*Screenshots of the local dev server (`npm run dev`), 11 December 2026: a library of two texts and one animation during transfers to a Blinkenstar on the bench. The last screenshot uses a 375 × 812 viewport. The editor UI is currently fixed to English.*

## How the fast signal works

The byte-level reference is [`docs/transfer-protocol.md`](https://github.com/Sternenlabor/Blinkenstar/blob/main/docs/transfer-protocol.md) in the firmware repository. In short:

- The editor does not send a stream of entries but the contents of the Blinkenstar's memory, page by page. One block carries one 32-byte page with its page number, a session id and a CRC-16.
- The signal is a square wave in which only the time between two level changes counts: short is bit 0, long is bit 1, very long starts a block. Polarity and, within wide limits, volume do not matter.
- All blocks are played twice. The firmware takes every page once and picks up a damaged block from the second pass.
- The page with the number of entries goes last. The firmware empties the library when a transfer starts and accepts that page only when all others have arrived. An interrupted transfer leaves an empty Blinkenstar, never half of the old library and half of the new one.

## Code

| File | Role |
| --- | --- |
| [`src/Services/modemFast.ts`](../src/Services/modemFast.ts) | memory image, blocks and samples of the fast signal |
| [`src/Services/transferSignal.ts`](../src/Services/transferSignal.ts) | the sequence fast signal, silence, v2 signal, v1 signal |
| [`src/Services/flash.ts`](../src/Services/flash.ts) | playback, the two phases, `stopTransfer()` |
| [`src/Services/transferProgress.js`](../src/Services/transferProgress.js) | progress per phase |
| [`src/Components/rightMenu/useTransferDialog.ts`](../src/Components/rightMenu/useTransferDialog.ts), [`TransferDialog.tsx`](../src/Components/rightMenu/TransferDialog.tsx) | dialog state, hint and `Done` button |
| [`modemFast.test.js`](../modemFast.test.js), [`src/Services/transferProgress.test.js`](../src/Services/transferProgress.test.js) | unit tests |

`modem.ts` and `modemLegacy.ts` produce the v2 and v1 signals. `Modem.encodeAnimation()` builds the bytes of one entry for all three signals; with `compatible` it spells a text in ASCII, which is what the v2 and v1 signals send.

## Checking a change

1. `npm test`. `modemFast.test.js` compares the blocks with the reference vector the firmware repository tests against as well.
2. In a checkout of the firmware repository, with a Blinkenstar, a programmer and an audio cable connected: `npm run transfer:verify -- --editor <path to this checkout>`. It plays the signal this code produces and reads back through the programmer what the Blinkenstar stored. Repeat it with `--firmware firmware/bench/reference/firmware_v1.0_en.hex` for older firmware. See `docs/transfer-bench.md` there.
3. For a change to the dialog or the playback: transfer from the dev server in a browser and list the result with `npm run library:read -- --full` in the firmware repository.

All three were done for version 1.4.0 on 11 December 2026, with firmware 1.1 and 1.0, including a transfer that was ended with `Done` during the part for older firmware.
