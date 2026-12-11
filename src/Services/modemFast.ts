/* eslint no-bitwise: 0 */

/*
 * Fast transfer for Blinkenstar firmware 1.1 and later, about seven times faster than the v2 modem and
 * usable at a fifth of its level.
 *
 * The firmware side is in Sternenlabor/Blinkenstar: firmware/lib/Modem/FastDecoder.h (signal),
 * firmware/lib/Modem/FastSession.h (pages and sessions) and docs/transfer-protocol.md (the whole protocol).
 * scripts/lib/fast-transfer.mjs there is the same encoder for the bench; both have a test for the same
 * reference blocks.
 *
 * Signal: a square wave in which only the time between two level changes counts. A short interval is
 * bit 0, a long one bit 1 and a very long one marks the start of a block. Polarity and, within wide
 * limits, level do not matter.
 *
 * Data: the editor sends the EEPROM contents page by page instead of a byte stream. A block carries one
 * 32-byte page with its page number, a session id and a CRC-16. All blocks are played twice; the firmware
 * takes each page once and picks up a damaged block from the second pass. Page 0 holds the number of
 * entries and goes last: the firmware empties the library when a session starts and only accepts page 0
 * once every other page has arrived, so an interrupted transfer leaves an empty library, never a broken one.
 */

import type { Map as ImmutableMap } from 'immutable'
import type { Animation } from 'Reducer'
import { sortAnimationsByOrder } from '../animationOrder'
import { joinSampleChunks } from './audioSamples'
import type { SampleChunk } from './audioSamples'
import Modem from './modem'

// EEPROM geometry, see storageCapacity.ts: 256 pages of 32 bytes, the first eight hold the library index.
export const PAGE_BYTES = 32
export const INDEX_PAGES = 8
export const TOTAL_PAGES = 256
export const DATA_PAGES = TOTAL_PAGES - INDEX_PAGES
// The firmware reads an entry count of 255 as an unprogrammed EEPROM.
export const MAX_ENTRIES = 254
const ENTRY_HEADER_BYTES = 4

// Block: page number, number of pages besides page 0, session id (low, high), page data, CRC-16 (high, low).
export const BLOCK_HEADER_BYTES = 4
export const BLOCK_BYTES = BLOCK_HEADER_BYTES + PAGE_BYTES + 2

// Interval lengths in samples at 48 kHz: 271 us, 542 us and 1083 us. The firmware samples at 19.2 kHz and
// its RC oscillator may be 10 % off; these lengths keep the three classes apart with room to spare.
export const SHORT_SAMPLES = 13
export const LONG_SAMPLES = 26
export const SYNC_SAMPLES = 52

// Short intervals before the first block so the audio output and the receiver can settle (0.5 s).
export const LEAD_IN_INTERVALS = 1846
// Short intervals in front of every block: time for the firmware to hand the previous block to its main loop.
export const GAP_INTERVALS = 12
// Short intervals after the last block, so its final bit is closed by a level change.
export const TAIL_INTERVALS = 24
export const PASSES = 2
// Below full scale, so the overshoot a resampling audio stack adds to the edges is not clipped.
export const AMPLITUDE = 0.8

const SHORT = 0
const LONG = 1
const SYNC = 2

function constantChunk(length: number, value: number): Float32Array {
    return new Float32Array(length).fill(value)
}

// intervalChunks[level][kind]: every interval of the signal points to one of these six arrays.
const intervalChunks: Float32Array[][] = [AMPLITUDE, -AMPLITUDE].map((value) => [
    constantChunk(SHORT_SAMPLES, value),
    constantChunk(LONG_SAMPLES, value),
    constantChunk(SYNC_SAMPLES, value)
])

// The v2 modem owns the entry encoding. Its header helpers do not use instance state, so the prototype
// serves as encoder without building the v2 frame a second time. Called without its `compatible` flag it
// keeps the special characters of a text, which firmware 1.3 draws.
const entryEncoder: Pick<Modem, 'encodeAnimation'> = Modem.prototype

/** CRC-16/CCITT-FALSE: polynomial 0x1021, start value 0xffff, most significant bit first. */
export function crc16(bytes: ArrayLike<number>): number {
    let crc = 0xffff
    for (let index = 0; index < bytes.length; index += 1) {
        crc ^= (bytes[index] & 0xff) << 8
        for (let bit = 0; bit < 8; bit += 1) {
            crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
        }
    }
    return crc
}

/**
 * A new id for every transfer, 1..65535. The firmware ignores blocks of the session it completed last
 * (that is how the second pass costs nothing), so a repeated transfer needs a different id.
 */
export function randomSessionId(): number {
    const values = new Uint16Array(1)
    const source = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
    if (source && typeof source.getRandomValues === 'function') {
        source.getRandomValues(values)
    } else {
        values[0] = Math.floor(Math.random() * 0x10000)
    }
    return values[0] === 0 ? 1 : values[0]
}

/**
 * Lays the entries out like the firmware's storage: pages 0..7 hold the entry count and one start page
 * per entry, every entry begins on its own page behind them. Returns the pages that have to be sent;
 * page 0 is always among them.
 */
export function buildStorageImage(entries: ArrayLike<number>[]): Map<number, Uint8Array> {
    if (entries.length > MAX_ENTRIES) {
        throw new RangeError(`The Blinkenstar holds at most ${MAX_ENTRIES} entries`)
    }

    const index = new Uint8Array(INDEX_PAGES * PAGE_BYTES)
    const pages = new Map<number, Uint8Array>()
    let nextPage = 0

    index[0] = entries.length
    entries.forEach((entry, entryIndex) => {
        const pageCount = Math.ceil(entry.length / PAGE_BYTES)
        if (nextPage + pageCount > DATA_PAGES) {
            throw new RangeError(`The library needs more than the ${DATA_PAGES} data pages of the Blinkenstar`)
        }

        // The index stores the start page relative to the first data page.
        index[1 + entryIndex] = nextPage
        for (let page = 0; page < pageCount; page += 1) {
            const data = new Uint8Array(PAGE_BYTES)
            for (let offset = 0; offset < PAGE_BYTES && page * PAGE_BYTES + offset < entry.length; offset += 1) {
                data[offset] = entry[page * PAGE_BYTES + offset]
            }
            pages.set(INDEX_PAGES + nextPage + page, data)
        }
        nextPage += pageCount
    })

    // Only index pages that hold start pages have to travel; page 0 carries the entry count.
    const usedIndexPages = Math.max(1, Math.ceil((1 + entries.length) / PAGE_BYTES))
    for (let page = 0; page < usedIndexPages; page += 1) {
        pages.set(page, index.slice(page * PAGE_BYTES, (page + 1) * PAGE_BYTES))
    }

    return pages
}

/** The blocks of one pass: all pages in ascending order, page 0 (the commit record) last. */
export function encodeBlocks(image: Map<number, Uint8Array>, sessionId: number): Uint8Array[] {
    if (!Number.isInteger(sessionId) || sessionId < 1 || sessionId > 0xffff) {
        throw new RangeError('sessionId must be an integer between 1 and 65535')
    }

    const otherPages = Array.from(image.keys())
        .filter((page) => page !== 0)
        .sort((a, b) => a - b)

    return [...otherPages, 0].map((page) => {
        const block = new Uint8Array(BLOCK_BYTES)
        block[0] = page
        block[1] = otherPages.length
        block[2] = sessionId & 0xff
        block[3] = sessionId >> 8
        block.set(image.get(page), BLOCK_HEADER_BYTES)
        const crc = crc16(block.subarray(0, BLOCK_BYTES - 2))
        block[BLOCK_BYTES - 2] = crc >> 8
        block[BLOCK_BYTES - 1] = crc & 0xff
        return block
    })
}

export default class ModemFast {
    sessionId: number
    image: Map<number, Uint8Array>
    blocks: Uint8Array[]

    constructor(animations: ImmutableMap<string, Animation>, sessionId: number = randomSessionId()) {
        this.sessionId = sessionId
        this.setData(animations)
    }

    setData(animations: ImmutableMap<string, Animation>) {
        const entries = sortAnimationsByOrder(animations.toList().toArray())
            .map((animation) => entryEncoder.encodeAnimation(animation))
            // Like the v2 receiver, which stores nothing for an entry without payload.
            .filter((entry) => entry.length > ENTRY_HEADER_BYTES)

        this.image = buildStorageImage(entries)
        this.blocks = encodeBlocks(this.image, this.sessionId)
    }

    generateAudio(): Float32Array {
        const chunks: SampleChunk[] = []
        let level = 0
        // Every interval ends with a level change; the firmware measures the time between the changes.
        const push = (kind: number) => {
            chunks.push(intervalChunks[level][kind])
            level ^= 1
        }
        const pushShort = (count: number) => {
            for (let index = 0; index < count; index += 1) {
                push(SHORT)
            }
        }

        pushShort(LEAD_IN_INTERVALS)
        for (let pass = 0; pass < PASSES; pass += 1) {
            this.blocks.forEach((block) => {
                pushShort(GAP_INTERVALS)
                push(SYNC)
                block.forEach((byte) => {
                    // Least significant bit first, like the v2 modem.
                    for (let bit = 0; bit < 8; bit += 1) {
                        push((byte >> bit) & 1 ? LONG : SHORT)
                    }
                })
            })
        }
        pushShort(TAIL_INTERVALS)

        return joinSampleChunks(chunks)
    }
}
