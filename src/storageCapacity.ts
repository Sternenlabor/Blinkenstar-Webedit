import type { Animation } from 'Reducer'
import { encodeText, toFallbackText } from './font'
import { MAX_EDITOR_TEXT_LENGTH } from './textSanitizer'
import { MAX_ANIMATION_FRAMES } from './variables'
import { sortAnimationsByOrder } from './animationOrder'

/*
 * Mirrors the EEPROM layout of the Blinkenstar firmware (firmware/lib/Storage/Storage.cpp and
 * firmware/lib/Modem/Receiver.cpp in Sternenlabor/Blinkenstar):
 * - the board has an 8 KiB I2C EEPROM (M24C64); bytes 0..255 hold the pattern count and page pointers,
 * - every text or animation starts on its own 32-byte page behind them, so 248 pages (7936 bytes) hold data,
 * - an entry is stored as its 4 header bytes followed by its payload, and the last page is used up completely.
 * When the pages run out the firmware silently drops the rest, so the editor has to keep the library within them.
 */
export const STORAGE_PAGE_BYTES = 32
export const STORAGE_DATA_PAGES = 248
export const STORAGE_TOTAL_BYTES = STORAGE_PAGE_BYTES * STORAGE_DATA_PAGES
export const ENTRY_HEADER_BYTES = 4
// The header stores the payload length in 12 bits.
export const MAX_ENTRY_PAYLOAD_BYTES = 0x0fff
const FRAME_BYTES = 8
// The pixel editor stops adding frames one below MAX_ANIMATION_FRAMES.
export const MAX_ENTRY_FRAMES = Math.min(MAX_ANIMATION_FRAMES - 1, Math.floor(MAX_ENTRY_PAYLOAD_BYTES / FRAME_BYTES))

type Library = { values: () => Iterable<Animation> } | Animation[]

export type StorageUsage = {
    totalBytes: number
    usedBytes: number
    freeBytes: number
}

export type StorageCheck = {
    fits: boolean
    // The payload is longer than the 12-bit length field of one entry allows.
    tooLong: boolean
    requiredBytes: number
    // Free bytes in the library as it is now (before the candidate is added or changed).
    freeBytes: number
    totalBytes: number
    // Longest text and most frames the candidate may have in the space it can use.
    maxTextLength: number
    maxFrames: number
    // Payload bytes of the space the candidate can use.
    maxPayloadBytes: number
}

export type TransferOverflow = {
    usedBytes: number
    totalBytes: number
    // Bytes that have to be freed before the library fits.
    overBytes: number
    // 1-based position in the transfer order of the first entry that would not arrive complete.
    firstDroppedPosition: number
    droppedCount: number
}

export type StorageNoticeKind = 'add' | 'import' | 'text' | 'pixel' | 'tooLong'

export type StorageNotice = {
    kind: StorageNoticeKind
    // Labels of the refused entries; unnamed entries are only counted.
    names: string[]
    count: number
    requiredBytes: number
    // Free bytes after the editor handled the change, i.e. what the user's library uses now.
    freeBytes: number
    totalBytes: number
    // For 'text' the length the text was cut to, for 'pixel' the most frames the animation may have.
    maxTextLength: number
    maxFrames: number
    // Size limits for a new, smaller text or animation in the space that is still free.
    newTextLength: number
    newFrames: number
}

function toArray(library: Library): Animation[] {
    return Array.isArray(library) ? library : Array.from(library.values())
}

function pagesFor(payloadBytes: number): number {
    // The receiver stores nothing for an empty payload.
    return payloadBytes > 0 ? Math.ceil((ENTRY_HEADER_BYTES + payloadBytes) / STORAGE_PAGE_BYTES) : 0
}

/**
 * Bytes a text takes on the Blinkenstar. The fast transfer stores one byte per character. The older
 * signals spell special characters in ASCII ("ü" as "ue", see font.ts), which can take more bytes, and
 * the editor cannot know which of the two a board will store. So the longer spelling counts.
 */
export function getTextPayloadBytes(text: string): number {
    // The modem sends a single space for a text without a sendable character.
    return Math.max(1, encodeText(text).length, encodeText(toFallbackText(text)).length)
}

/** The longest beginning of a text that takes at most the given number of bytes on the Blinkenstar. */
export function cutTextToPayload(text: string, maxBytes: number): string {
    let cut = text.slice(0, Math.max(0, maxBytes))
    while (cut.length > 0 && getTextPayloadBytes(cut) > maxBytes) {
        cut = cut.slice(0, -1)
    }
    return cut
}

/** Payload bytes the modem sends for an entry: the bytes of its text or eight column bytes per frame. */
export function getPayloadBytes(animation: Animation): number {
    if (animation.type === 'text') {
        return getTextPayloadBytes(animation.text || '')
    }

    if (animation.type === 'pixel') {
        const data: any = animation.animation && animation.animation.data
        if (Array.isArray(data)) {
            return data.length
        }
        return data && typeof data.size === 'number' ? data.size : 0
    }

    return 0
}

export function getStoragePages(animation: Animation): number {
    return pagesFor(getPayloadBytes(animation))
}

/** Bytes the entry occupies on the Blinkenstar, rounded up to whole pages. */
export function getStorageBytes(animation: Animation): number {
    return getStoragePages(animation) * STORAGE_PAGE_BYTES
}

function usedPages(animations: Animation[]): number {
    return animations.reduce((pages, animation) => pages + getStoragePages(animation), 0)
}

export function getStorageUsage(library: Library): StorageUsage {
    const usedBytes = usedPages(toArray(library)) * STORAGE_PAGE_BYTES
    return { totalBytes: STORAGE_TOTAL_BYTES, usedBytes, freeBytes: Math.max(0, STORAGE_TOTAL_BYTES - usedBytes) }
}

/** Longest text and most frames that fit into the given number of pages. */
export function getEntryLimits(pages: number): { maxTextLength: number; maxFrames: number; maxPayloadBytes: number } {
    const payload = Math.min(MAX_ENTRY_PAYLOAD_BYTES, Math.max(0, pages * STORAGE_PAGE_BYTES - ENTRY_HEADER_BYTES))
    return {
        // In characters without an ASCII spelling of their own; a text with special characters fits fewer.
        maxTextLength: Math.min(MAX_EDITOR_TEXT_LENGTH, payload),
        maxFrames: Math.min(MAX_ENTRY_FRAMES, Math.floor(payload / FRAME_BYTES)),
        maxPayloadBytes: payload
    }
}

/**
 * Checks whether a new entry, or a changed version of an existing one (same id), still fits into the
 * Blinkenstar's memory. A change that does not need more pages than before is always accepted, so a
 * library that is already too full can still be edited and shrunk.
 */
export function checkStorage(library: Library, candidate: Animation): StorageCheck {
    const animations = toArray(library)
    const existing = animations.find((animation) => animation.id === candidate.id)
    const ownPages = existing ? getStoragePages(existing) : 0
    // Free pages never drop below zero, so an entry may always keep the pages it already has.
    const freePages = Math.max(0, STORAGE_DATA_PAGES - usedPages(animations))
    const availablePages = ownPages + freePages
    const payload = getPayloadBytes(candidate)
    const requiredPages = pagesFor(payload)
    const tooLong = payload > MAX_ENTRY_PAYLOAD_BYTES

    return {
        fits: !tooLong && requiredPages <= availablePages,
        tooLong,
        requiredBytes: requiredPages * STORAGE_PAGE_BYTES,
        freeBytes: freePages * STORAGE_PAGE_BYTES,
        totalBytes: STORAGE_TOTAL_BYTES,
        ...getEntryLimits(availablePages)
    }
}

/**
 * Checks the whole library in transfer order. The firmware writes entries one after the other: the one that
 * crosses the end of the memory is stored only partly and every later one is dropped. Returns null if all fit.
 */
export function getTransferOverflow(library: Library): TransferOverflow | null {
    const ordered = sortAnimationsByOrder(toArray(library))
    let pages = 0
    const firstDropped = ordered.findIndex((animation) => {
        pages += getStoragePages(animation)
        return pages > STORAGE_DATA_PAGES
    })

    if (firstDropped === -1) {
        return null
    }

    const usedBytes = usedPages(ordered) * STORAGE_PAGE_BYTES
    return {
        usedBytes,
        totalBytes: STORAGE_TOTAL_BYTES,
        overBytes: usedBytes - STORAGE_TOTAL_BYTES,
        firstDroppedPosition: firstDropped + 1,
        droppedCount: ordered.length - firstDropped
    }
}

/** A label for messages: the name, else the text, else nothing (the message then speaks of a new entry). */
export function getStorageLabel(animation: Animation): string {
    const label = `${animation.name || (animation.type === 'text' ? animation.text : '') || ''}`.trim()
    return label.length > 40 ? `${label.slice(0, 39)}…` : label
}

function createNotice(kind: StorageNoticeKind, library: Animation[], fields: Partial<StorageNotice>): StorageNotice {
    const { freeBytes, totalBytes } = getStorageUsage(library)
    const newEntry = getEntryLimits(freeBytes / STORAGE_PAGE_BYTES)

    return {
        kind,
        names: [],
        count: 1,
        requiredBytes: 0,
        maxTextLength: 0,
        maxFrames: 0,
        ...fields,
        freeBytes,
        totalBytes,
        newTextLength: newEntry.maxTextLength,
        newFrames: newEntry.maxFrames
    }
}

/**
 * Splits new entries into those that still fit (in their order) and those that do not. Later, smaller
 * entries are still taken when a bigger one before them is refused.
 */
export function admitNewAnimations(library: Library, candidates: Animation[]): { accepted: Animation[]; notice: StorageNotice | null } {
    let current = toArray(library)
    const accepted: Animation[] = []
    const rejected: Array<{ animation: Animation; check: StorageCheck }> = []

    candidates.forEach((animation) => {
        const check = checkStorage(current, animation)
        if (check.fits) {
            accepted.push(animation)
            current = [...current, animation]
        } else {
            rejected.push({ animation, check })
        }
    })

    if (rejected.length === 0) {
        return { accepted, notice: null }
    }

    const names = rejected.map(({ animation }) => getStorageLabel(animation)).filter(Boolean)
    const first = rejected[0]

    if (rejected.length > 1) {
        return {
            accepted,
            notice: createNotice('import', current, { names, count: rejected.length, requiredBytes: first.check.requiredBytes })
        }
    }

    return {
        accepted,
        notice: createNotice(first.check.tooLong ? 'tooLong' : 'add', current, { names, requiredBytes: first.check.requiredBytes })
    }
}

/**
 * Applies an edit if it still fits. A text that grew too long is cut to the longest length that fits;
 * any other change that does not fit is dropped. Either way the notice tells the user why.
 */
export function fitAnimationUpdate(library: Library, animation: Animation): { animation: Animation | null; notice: StorageNotice | null } {
    const animations = toArray(library)
    const check = checkStorage(animations, animation)

    if (check.fits) {
        return { animation, notice: null }
    }

    if (animation.type === 'text' && !check.tooLong) {
        const shortened = { ...animation, text: cutTextToPayload(animation.text || '', check.maxPayloadBytes) }
        const others = animations.filter((item) => item.id !== animation.id)
        return {
            animation: shortened,
            notice: createNotice('text', [...others, shortened], {
                names: [getStorageLabel(animation)],
                maxTextLength: shortened.text.length
            })
        }
    }

    // The change is dropped, so the library keeps its current size.
    return {
        animation: null,
        notice: createNotice(check.tooLong ? 'tooLong' : 'pixel', animations, {
            names: [getStorageLabel(animation)],
            requiredBytes: check.requiredBytes,
            maxFrames: check.maxFrames
        })
    }
}
