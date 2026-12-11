const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const babel = require('@babel/core')
const { List, Map } = require('immutable')

// Compiles the storage modules with Babel into a temp dir so their relative imports resolve.
function loadStorageModules() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-storage-'))
    const sources = [
        'src/storageCapacity.ts',
        'src/textSanitizer.ts',
        'src/font.ts',
        'src/variables.ts',
        'src/animationOrder.ts',
        'src/Components/storage/storageNoticeText.ts'
    ]

    try {
        for (const source of sources) {
            const { code } = babel.transformFileSync(path.join(__dirname, source), {
                babelrc: false,
                configFile: false,
                presets: [['@babel/preset-env', { targets: { node: 'current' } }], '@babel/preset-typescript']
            })
            const target = path.join(outDir, source.replace(/^src\//, '').replace(/\.ts$/, '.js'))
            fs.mkdirSync(path.dirname(target), { recursive: true })
            fs.writeFileSync(target, code)
        }
        // font.ts reads the character set of the Blinkenstar from this file.
        fs.copyFileSync(path.join(__dirname, 'src', 'font.json'), path.join(outDir, 'font.json'))

        return {
            capacity: require(path.join(outDir, 'storageCapacity.js')),
            noticeText: require(path.join(outDir, 'Components', 'storage', 'storageNoticeText.js'))
        }
    } finally {
        fs.rmSync(outDir, { recursive: true, force: true })
    }
}

const { capacity, noticeText } = loadStorageModules()

function text(id, value, extra = {}) {
    return { id, type: 'text', name: '', text: value, speed: 13, delay: 0, repeat: 0, direction: 0, creationDate: 1, ...extra }
}

function pixel(id, frames, extra = {}) {
    return {
        id,
        type: 'pixel',
        name: '',
        text: '',
        speed: 13,
        delay: 0,
        repeat: 0,
        direction: 0,
        creationDate: 1,
        animation: { data: List(new Array(frames * 8).fill(0)), currentFrame: 0, frames, length: frames },
        ...extra
    }
}

// Fills the library with one-page texts until only `freePages` pages are left.
function libraryWithFreePages(freePages) {
    return Array.from({ length: capacity.STORAGE_DATA_PAGES - freePages }, (_, index) => text(`filler-${index}`, 'x'))
}

test('storage constants follow the firmware EEPROM layout', () => {
    // 8 KiB EEPROM minus the 256-byte metadata area, in 32-byte pages.
    assert.equal(capacity.STORAGE_TOTAL_BYTES, 8192 - 256)
    assert.equal(capacity.STORAGE_DATA_PAGES, 248)
    assert.equal(capacity.MAX_ENTRY_FRAMES, 511)
})

test('each entry takes its 4 header bytes plus payload, rounded up to 32-byte pages', () => {
    assert.equal(capacity.getStorageBytes(text('a', 'x'.repeat(28))), 32)
    assert.equal(capacity.getStorageBytes(text('a', 'x'.repeat(29))), 64)
    // The modem sends a space for an empty text.
    assert.equal(capacity.getPayloadBytes(text('a', '')), 1)
    assert.equal(capacity.getStorageBytes(text('a', '')), 32)

    assert.equal(capacity.getPayloadBytes(pixel('p', 3)), 24)
    assert.equal(capacity.getStorageBytes(pixel('p', 3)), 32)
    assert.equal(capacity.getStorageBytes(pixel('p', 4)), 64)
    // Animations loaded from the gallery may still carry plain arrays.
    assert.equal(capacity.getPayloadBytes({ ...pixel('p', 1), animation: { data: [1, 2, 3, 4, 5, 6, 7, 8] } }), 8)
})

test('the usage sums all entries of an immutable Map or an array', () => {
    const library = Map([
        ['a', text('a', 'Hello')],
        ['b', pixel('b', 10)]
    ])

    assert.deepEqual(capacity.getStorageUsage(library), { totalBytes: 7936, usedBytes: 32 + 96, freeBytes: 7936 - 128 })
    assert.deepEqual(capacity.getStorageUsage([text('a', 'Hello')]).usedBytes, 32)
})

test('a new entry is refused when no page is left', () => {
    const full = libraryWithFreePages(0)
    const { accepted, notice } = capacity.admitNewAnimations(full, [text('new', '')])

    assert.deepEqual(accepted, [])
    assert.equal(notice.kind, 'add')
    assert.deepEqual(notice.names, [])
    assert.equal(notice.freeBytes, 0)
    assert.equal(notice.newTextLength, 0)

    const room = capacity.admitNewAnimations(libraryWithFreePages(1), [text('new', '')])
    assert.equal(room.accepted.length, 1)
    assert.equal(room.notice, null)
})

test('a refused entry reports the free memory and what smaller entries still fit', () => {
    const { accepted, notice } = capacity.admitNewAnimations(libraryWithFreePages(2), [pixel('big', 20, { name: 'Herz' })])

    assert.deepEqual(accepted, [])
    assert.equal(notice.kind, 'add')
    assert.deepEqual(notice.names, ['Herz'])
    assert.equal(notice.requiredBytes, 192)
    assert.equal(notice.freeBytes, 64)
    // Two pages hold 60 payload bytes: 60 characters or 7 frames.
    assert.equal(notice.newTextLength, 60)
    assert.equal(notice.newFrames, 7)
})

test('imports keep what fits in order and still take smaller entries after a refused one', () => {
    const candidates = [pixel('a', 3, { name: 'A' }), pixel('b', 20, { name: 'B' }), text('c', 'Hi', { name: 'C' }), pixel('d', 20)]
    const { accepted, notice } = capacity.admitNewAnimations(libraryWithFreePages(3), candidates)

    assert.deepEqual(
        accepted.map((animation) => animation.id),
        ['a', 'c']
    )
    assert.equal(notice.kind, 'import')
    assert.deepEqual(notice.names, ['B'])
    assert.equal(notice.count, 2)
    assert.equal(notice.freeBytes, 32)
})

test('pixel animations beyond the 12-bit length field are refused even when memory is free', () => {
    const { accepted, notice } = capacity.admitNewAnimations([], [pixel('long', 512, { name: 'Long' })])

    assert.deepEqual(accepted, [])
    assert.equal(notice.kind, 'tooLong')
    assert.equal(capacity.checkStorage([], pixel('ok', 511)).fits, true)
})

test('a text that grows past the free memory is cut to the longest length that fits', () => {
    // The text keeps its own page and may use the one page that is left: 2 pages = 60 characters.
    const library = [...libraryWithFreePages(2), text('t', 'x'.repeat(20))]
    const result = capacity.fitAnimationUpdate(library, text('t', 'y'.repeat(90)))

    assert.equal(result.animation.text, 'y'.repeat(60))
    assert.equal(result.notice.kind, 'text')
    assert.equal(result.notice.maxTextLength, 60)
    assert.equal(result.notice.freeBytes, 0)
    assert.equal(result.notice.newTextLength, 0)
})

test('edits that stay within the free memory or do not grow pass unchanged', () => {
    const library = [...libraryWithFreePages(0), text('t', 'x'.repeat(10))]
    const sameSize = text('t', 'z'.repeat(28), { name: 'Renamed' })

    assert.deepEqual(capacity.fitAnimationUpdate(library, sameSize), { animation: sameSize, notice: null })

    // A library that is already too full can still be edited and shrunk.
    const overfull = [...libraryWithFreePages(0), pixel('p', 8), pixel('q', 8)]
    const shrunk = pixel('q', 4)
    assert.deepEqual(capacity.fitAnimationUpdate(overfull, shrunk), { animation: shrunk, notice: null })
})

test('a frame that needs a new page is refused when the memory is full', () => {
    const library = [...libraryWithFreePages(0).slice(1), pixel('p', 3)]
    const result = capacity.fitAnimationUpdate(library, pixel('p', 4))

    assert.equal(result.animation, null)
    assert.equal(result.notice.kind, 'pixel')
    assert.equal(result.notice.maxFrames, 3)
    assert.equal(result.notice.freeBytes, 0)
})

test('the notice text names the free memory and the hint for smaller entries', () => {
    const t = (key, options = {}) => `${key}${JSON.stringify(options)}`
    const { notice } = capacity.admitNewAnimations(libraryWithFreePages(2), [pixel('big', 20, { name: 'Herz' })])
    const message = noticeText.getStorageNoticeText(notice, t)

    assert.equal(message.title, 'storage_notice.title{}')
    assert.equal(message.message, 'storage_notice.add{"free":64,"total":7936,"required":192,"name":"Herz"}')
    assert.equal(message.hint, 'storage_notice.hint_smaller{"chars":60,"frames":7}')

    const full = capacity.admitNewAnimations(libraryWithFreePages(0), [text('new', '')]).notice
    const fullMessage = noticeText.getStorageNoticeText(full, t)
    assert.equal(fullMessage.message, 'storage_notice.add_new{"free":0,"total":7936,"required":32}')
    assert.equal(fullMessage.hint, 'storage_notice.hint_free_up{}')

    const unnamed = capacity.admitNewAnimations(libraryWithFreePages(1), [pixel('a', 20), pixel('b', 20)]).notice
    assert.match(noticeText.getStorageNoticeText(unnamed, t).message, /^storage_notice\.import_count\{.*"count":2/)
})

test('the transfer check finds the entry at the memory end in transfer order', () => {
    assert.equal(capacity.getTransferOverflow(libraryWithFreePages(0)), null)

    // The transfer order follows sortOrder, not the order in the library: "early" goes first, "late" last.
    const fillers = libraryWithFreePages(1).map((animation, index) => ({ ...animation, sortOrder: index + 2 }))
    const library = [...fillers, pixel('late', 20, { sortOrder: 999 }), text('early', 'Hi', { sortOrder: 0 })]
    const overflow = capacity.getTransferOverflow(library)

    // 1 + 247 pages fill the memory exactly, so "late" (6 pages) at position 249 crosses its end: 192 bytes too many.
    assert.deepEqual(overflow, { usedBytes: 254 * 32, totalBytes: 7936, overBytes: 192, firstDroppedPosition: 249, droppedCount: 1 })
})

test('the transfer warning names the overflow and the bytes to free', () => {
    const t = (key, options = {}) => `${key}${JSON.stringify(options)}`
    const overflow = { usedBytes: 8128, totalBytes: 7936, overBytes: 192, firstDroppedPosition: 240, droppedCount: 10 }
    const text = noticeText.getTransferOverflowText(overflow, t)

    assert.equal(text.title, 'storage_notice.transfer_title{}')
    assert.equal(text.message, 'storage_notice.transfer_overflow{"used":8128,"total":7936,"count":10,"position":240}')
    assert.equal(text.hint, 'storage_notice.transfer_hint{"over":192}')
    assert.equal(
        noticeText.getStorageUsageText({ usedBytes: 64, totalBytes: 7936, freeBytes: 7872 }, t),
        'storage_notice.usage{"used":64,"total":7936}'
    )
})

test('both languages carry every storage notice text', () => {
    const en = require('./src/i18n/en.json').storage_notice
    const de = require('./src/i18n/de.json').storage_notice

    assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort())
    const keys = ['title', 'add', 'add_new', 'import', 'import_count', 'text', 'pixel', 'too_long', 'hint_smaller', 'hint_free_up']
    for (const key of [...keys, 'usage', 'transfer_title', 'transfer_overflow_one', 'transfer_overflow_other', 'transfer_hint']) {
        assert.ok(en[key], `en.storage_notice.${key} is missing`)
    }
})
