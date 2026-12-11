const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { Map, List } = require('immutable')

function compile(source, outFile) {
    execFileSync('npx', ['babel', source, '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'], {
        cwd: __dirname
    })
}

function loadTransferModules() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-modem-fast-'))
    const serviceDir = path.join(outDir, 'src', 'Services')
    fs.mkdirSync(serviceDir, { recursive: true })

    for (const name of ['modem', 'modemLegacy', 'modemFast', 'audioSamples', 'transferSignal']) {
        compile(`src/Services/${name}.ts`, path.join(serviceDir, `${name}.js`))
    }
    compile('src/animationOrder.ts', path.join(outDir, 'src', 'animationOrder.js'))
    // The modems turn text into bytes with the character set in font.ts and font.json.
    compile('src/font.ts', path.join(outDir, 'src', 'font.js'))
    fs.copyFileSync(path.join(__dirname, 'src', 'font.json'), path.join(outDir, 'src', 'font.json'))
    fs.copyFileSync(path.join(__dirname, 'src', 'Services', 'transferProgress.js'), path.join(serviceDir, 'transferProgress.js'))

    const modules = {
        Modem: require(path.join(serviceDir, 'modem.js')).default,
        ModemLegacy: require(path.join(serviceDir, 'modemLegacy.js')).default,
        fast: require(path.join(serviceDir, 'modemFast.js')),
        signal: require(path.join(serviceDir, 'transferSignal.js'))
    }
    fs.rmSync(outDir, { recursive: true, force: true })

    return modules
}

function pixel(id, sortOrder, frames, seed) {
    return {
        id,
        name: id,
        type: 'pixel',
        sortOrder,
        speed: 12,
        delay: 1,
        repeat: 2,
        direction: 0,
        animation: {
            data: List(Array.from({ length: frames * 8 }, (_, index) => (index * 37 + seed * 11) & 0xff)),
            frames,
            currentFrame: 0,
            length: frames
        }
    }
}

function text(id, sortOrder, value, settings = {}) {
    return {
        id,
        name: id,
        type: 'text',
        text: value,
        sortOrder,
        speed: 13,
        delay: 2,
        repeat: 1,
        direction: 1,
        ...settings,
        animation: { data: List([0, 0, 0, 0, 0, 0, 0, 0]), frames: 1, currentFrame: 0, length: 1 }
    }
}

function mixedLibrary() {
    return Map([
        ['t1', text('t1', 0, 'Hallo Sternenlabor!')],
        ['p1', pixel('p1', 1, 5, 3)],
        ['t2', text('t2', 2, 'abc')],
        ['p2', pixel('p2', 3, 2, 7)]
    ])
}

// 14 animations with 17 pages each and one with 10 pages: exactly the 248 data pages of the Blinkenstar.
function fullLibrary() {
    const entries = Array.from({ length: 14 }, (_, index) => [`p${index}`, pixel(`p${index}`, index, 64, index)])
    return Map([...entries, ['last', pixel('last', 14, 39, 5)]])
}

function quietly(callback) {
    const originalLog = console.log
    console.log = () => {}
    try {
        return callback()
    } finally {
        console.log = originalLog
    }
}

function hex(bytes) {
    return Buffer.from(bytes).toString('hex')
}

// What the firmware stores when it receives the v2 byte stream (firmware/lib/Modem/Receiver.cpp and
// firmware/lib/Storage/Storage.cpp): every entry on its own pages behind the eight index pages, page 0
// with the entry count and the start page of every entry.
function pagesStoredFromV2Stream(stream) {
    const pages = new global.Map()
    const index = new Uint8Array(8 * 32)
    let offset = 4
    let nextPage = 0
    let count = 0

    while (stream[offset] === 0x0f && stream[offset + 1] === 0xf0) {
        const length = ((stream[offset + 2] & 0x0f) << 8) | stream[offset + 3]
        const entry = stream.slice(offset + 2, offset + 6 + length)
        index[1 + count] = nextPage
        for (let start = 0; start < entry.length; start += 32) {
            const page = new Uint8Array(32)
            page.set(entry.slice(start, start + 32))
            pages.set(8 + nextPage, page)
            nextPage += 1
        }
        count += 1
        offset += 6 + length
    }
    assert.deepEqual(stream.slice(offset), [0x84, 0x84, 0x84])

    index[0] = count
    for (let page = 0; page * 32 < 1 + count; page += 1) {
        pages.set(page, index.slice(page * 32, (page + 1) * 32))
    }
    return pages
}

// Reads the signal like the firmware: only the lengths between level changes count.
function decodeAudio(samples, fast) {
    const intervals = []
    let run = 1
    for (let index = 1; index < samples.length; index += 1) {
        if (samples[index] > 0 === samples[index - 1] > 0) {
            run += 1
        } else {
            intervals.push(run)
            run = 1
        }
    }
    intervals.push(run)

    const blocks = []
    let bits = null
    for (const interval of intervals) {
        if (interval === fast.SYNC_SAMPLES) {
            bits = []
        } else if (bits) {
            bits.push(interval === fast.LONG_SAMPLES ? 1 : 0)
            if (bits.length === fast.BLOCK_BYTES * 8) {
                const block = new Uint8Array(fast.BLOCK_BYTES)
                bits.forEach((bit, position) => {
                    block[position >> 3] |= bit << (position & 7)
                })
                blocks.push(block)
                bits = null
            }
        }
    }

    return { intervals, blocks }
}

const { Modem, ModemLegacy, fast, signal } = loadTransferModules()
const { default: ModemFast } = fast

test('CRC matches the CRC-16/CCITT-FALSE check value', () => {
    assert.equal(fast.crc16(Buffer.from('123456789', 'ascii')), 0x29b1)
})

// The firmware repository (Sternenlabor/Blinkenstar, test/fast-transfer.test.mjs) pins the same blocks for
// its bench encoder, which was validated against the firmware decoder and on a Blinkenstar.
test('blocks of the reference transfer match the vector shared with the firmware repository', () => {
    const library = Map([['t', text('t', 0, 'TEST ABC', { speed: 14, delay: 0, direction: 0, repeat: 0 })]])
    const modem = quietly(() => new ModemFast(library, 0x1234))

    assert.deepEqual(
        modem.blocks.map((block) => hex(block)),
        [
            '080134121008e0005445535420414243000000000000000000000000000000000000000005ad',
            '0001341201000000000000000000000000000000000000000000000000000000000000004d4a'
        ]
    )
})

test('fast transfer sends the pages the firmware stores from the v2 transfer', () => {
    for (const library of [mixedLibrary(), fullLibrary()]) {
        const expected = quietly(() => pagesStoredFromV2Stream(new Modem(library).data))
        const modem = quietly(() => new ModemFast(library, 0x0102))

        assert.deepEqual(
            [...modem.image.keys()].sort((a, b) => a - b),
            [...expected.keys()].sort((a, b) => a - b)
        )
        for (const [page, data] of expected) {
            assert.equal(hex(modem.image.get(page)), hex(data), `page ${page}`)
        }
    }
})

test('every page travels in its own block with a valid checksum, page 0 last', () => {
    const modem = quietly(() => new ModemFast(mixedLibrary(), 0xbeef))
    const pages = modem.blocks.map((block) => block[0])

    assert.equal(pages[pages.length - 1], 0)
    assert.deepEqual(pages.slice(0, -1), [...pages.slice(0, -1)].sort((a, b) => a - b))
    assert.equal(new Set(pages).size, pages.length)

    for (const block of modem.blocks) {
        assert.equal(block.length, fast.BLOCK_BYTES)
        assert.equal(block[1], modem.blocks.length - 1)
        assert.equal(block[2] | (block[3] << 8), 0xbeef)
        assert.equal(hex(block.subarray(4, 36)), hex(modem.image.get(block[0])))
        // A CRC over the data and its checksum is zero.
        assert.equal(fast.crc16(block), 0)
    }
})

test('audio carries every block twice between lead-in and tail', () => {
    const modem = quietly(() => new ModemFast(mixedLibrary(), 0x4321))
    const samples = modem.generateAudio()
    const { intervals, blocks } = decodeAudio(samples, fast)

    assert.ok(samples instanceof Float32Array)
    assert.ok(samples.every((sample) => Math.abs(sample) === Math.fround(fast.AMPLITUDE)))
    assert.ok(intervals.every((interval) => [fast.SHORT_SAMPLES, fast.LONG_SAMPLES, fast.SYNC_SAMPLES].includes(interval)))
    assert.ok(intervals.slice(0, fast.LEAD_IN_INTERVALS + fast.GAP_INTERVALS).every((interval) => interval === fast.SHORT_SAMPLES))
    assert.equal(intervals[fast.LEAD_IN_INTERVALS + fast.GAP_INTERVALS], fast.SYNC_SAMPLES)
    assert.ok(intervals.slice(-fast.TAIL_INTERVALS).every((interval) => interval === fast.SHORT_SAMPLES))

    assert.equal(blocks.length, modem.blocks.length * fast.PASSES)
    blocks.forEach((block, index) => {
        assert.equal(hex(block), hex(modem.blocks[index % modem.blocks.length]))
    })
})

test('every transfer gets its own session id', () => {
    const ids = new Set(Array.from({ length: 50 }, () => fast.randomSessionId()))

    assert.ok(ids.size > 40)
    assert.ok([...ids].every((id) => Number.isInteger(id) && id >= 1 && id <= 0xffff))

    const first = quietly(() => new ModemFast(mixedLibrary(), 1))
    const second = quietly(() => new ModemFast(mixedLibrary(), 2))
    assert.notEqual(hex(first.blocks[0]), hex(second.blocks[0]))
    assert.equal(hex(first.blocks[0].subarray(4, 36)), hex(second.blocks[0].subarray(4, 36)))
})

test('a library beyond the Blinkenstar memory is refused', () => {
    const tooBig = fullLibrary().set('extra', text('extra', 99, 'x'))

    assert.throws(() => quietly(() => new ModemFast(tooBig, 1)), /data pages/)
    assert.throws(() => fast.encodeBlocks(fast.buildStorageImage([]), 0), /sessionId/)
})

test('an empty library is sent as an empty index page', () => {
    const modem = quietly(() => new ModemFast(Map(), 7))

    assert.equal(modem.blocks.length, 1)
    assert.equal(hex(modem.blocks[0].subarray(0, 36)), `00000700${'00'.repeat(32)}`)
})

// A full library takes 3.5 minutes with the v2 signal alone.
test('a full library takes about a minute and is generated quickly', () => {
    const startedAt = Date.now()
    const modem = quietly(() => new ModemFast(fullLibrary(), 0x1111))
    const samples = modem.generateAudio()
    const elapsedMs = Date.now() - startedAt

    assert.ok(elapsedMs < 1000, `generating took ${elapsedMs} ms`)
    assert.equal(modem.blocks.length, 249)
    assert.ok(samples.length / 48000 > 55 && samples.length / 48000 < 70, `${samples.length / 48000} s`)
})

test('transfer signal plays the fast signal first, then a pause and the signals for older firmware', () => {
    const { samples, fastSamples } = quietly(() => signal.createTransferSignal(mixedLibrary()))
    const v2 = quietly(() => new Modem(mixedLibrary()).generateAudio())
    const legacy = quietly(() => new ModemLegacy(mixedLibrary()).generateAudio())
    const pause = signal.FALLBACK_PAUSE_SECONDS * 48000

    assert.equal(samples.length, fastSamples + pause + v2.length + legacy.length)

    // The session id is random and changes the bits, and with them the length, of the fast part. So it is
    // compared block by block instead of sample by sample.
    const expected = quietly(() => new ModemFast(mixedLibrary(), 1))
    const { blocks } = decodeAudio(samples.subarray(0, fastSamples), fast)
    assert.equal(blocks.length, expected.blocks.length * fast.PASSES)
    blocks.forEach((block, index) => {
        assert.equal(fast.crc16(block), 0)
        assert.equal(hex(block.subarray(4, 36)), hex(expected.blocks[index % expected.blocks.length].subarray(4, 36)))
    })

    assert.ok(samples.subarray(fastSamples, fastSamples + pause).every((sample) => sample === 0))
    assert.deepEqual(samples.subarray(fastSamples + pause, fastSamples + pause + v2.length), v2)
    assert.deepEqual(samples.subarray(fastSamples + pause + v2.length), legacy)
})

// Firmware 1.1 lets the v2 protocol take over 0.4 s after the last valid fast block.
test('pause before the older signals outlasts the firmware hold after a fast block', () => {
    assert.ok(signal.FALLBACK_PAUSE_SECONDS >= 0.5)
})
