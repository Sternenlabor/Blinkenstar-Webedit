/*
 * The audio the editor plays for one transfer.
 *
 * The Blinkenstar cannot answer, so the editor cannot ask which firmware it runs. Every transfer therefore
 * plays the signals for all firmware versions one after the other, the fastest first:
 *
 * 1. the fast signal (modemFast.ts) for firmware 1.1 and later,
 * 2. a pause,
 * 3. the v2 signal (modem.ts) and the v1 signal (modemLegacy.ts) for older firmware.
 *
 * Firmware 1.1 stores the fast signal and skips what follows. Older firmware hears noise during the fast
 * signal and then receives its own as before. If the fast signal arrives damaged beyond what its repeated
 * pass repairs, firmware 1.1 falls back to the v2 signal as well. So nobody has to choose a protocol; the
 * dialog only tells the user that a Blinkenstar which already shows the new content is done.
 *
 * The parts also differ in how they spell a text (font.ts). The fast signal carries the special characters
 * that firmware 1.3 draws. The older signals carry the ASCII spelling, "Gruesse" for "Grüße": the firmware
 * that needs them, 1.0 and before, would show a blank or random dots for every special character.
 */

import type { Map } from 'immutable'
import type { Animation } from 'Reducer'
import { joinSampleChunks } from './audioSamples'
import Modem from './modem'
import ModemFast from './modemFast'
import ModemLegacy from './modemLegacy'

const { DEFAULT_SAMPLE_RATE } = require('./transferProgress')

// Silence between the fast signal and the older ones. Firmware 1.1 lets the v2 protocol take over an
// unfinished fast transfer 0.4 s after the last valid block (BLOCK_HOLD_MS in the firmware's Receiver.h);
// one second is the value this sequence was tested with on a Blinkenstar, with old and new firmware.
export const FALLBACK_PAUSE_SECONDS = 1

export type TransferSignal = {
    samples: Float32Array
    // Length of the fast signal at the start. A Blinkenstar with firmware 1.1 or later is done after it.
    fastSamples: number
}

export function createTransferSignal(animations: Map<string, Animation>): TransferSignal {
    const fast = new ModemFast(animations).generateAudio()
    const v2 = new Modem(animations).generateAudio()
    const legacy = new ModemLegacy(animations).generateAudio()
    const pause = new Float32Array(Math.round(FALLBACK_PAUSE_SECONDS * DEFAULT_SAMPLE_RATE))

    return {
        samples: joinSampleChunks([fast, pause, v2, legacy]),
        fastSamples: fast.length
    }
}
