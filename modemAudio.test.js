const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { Map, List } = require('immutable')

function compile(source, outFile) {
    execFileSync('npx', ['babel', source, '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'], {
        cwd: __dirname
    })
}

function loadModems() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-modem-audio-'))
    const serviceDir = path.join(outDir, 'src', 'Services')
    fs.mkdirSync(serviceDir, { recursive: true })

    compile('src/Services/modem.ts', path.join(serviceDir, 'modem.js'))
    compile('src/Services/modemLegacy.ts', path.join(serviceDir, 'modemLegacy.js'))
    compile('src/Services/audioSamples.ts', path.join(serviceDir, 'audioSamples.js'))
    compile('src/animationOrder.ts', path.join(outDir, 'src', 'animationOrder.js'))
    // The modems turn text into bytes with the character set in font.ts and font.json.
    compile('src/font.ts', path.join(outDir, 'src', 'font.js'))
    fs.copyFileSync(path.join(__dirname, 'src', 'font.json'), path.join(outDir, 'src', 'font.json'))

    const Modem = require(path.join(serviceDir, 'modem.js')).default
    const ModemLegacy = require(path.join(serviceDir, 'modemLegacy.js')).default
    fs.rmSync(outDir, { recursive: true, force: true })

    return { Modem, ModemLegacy }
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

function text(id, sortOrder, value) {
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

// 15 animations with 64 frames each: 7680 payload bytes, close to the 7936 bytes the Blinkenstar can hold.
function fullLibrary() {
    return Map(Array.from({ length: 15 }, (_, index) => [`p${index}`, pixel(`p${index}`, index, 64, index)]))
}

function sha256(samples) {
    return crypto
        .createHash('sha256')
        .update(Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength))
        .digest('hex')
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

const { Modem, ModemLegacy } = loadModems()

// The checksums were taken from the audio the editor produced before the generation was made linear (1.3.2),
// so the Blinkenstar receives exactly the same signal as before.
test('v2 modem audio is unchanged', () => {
    const samples = quietly(() => new Modem(mixedLibrary()).generateAudio())

    assert.ok(samples instanceof Float32Array)
    assert.equal(samples.length, 210168)
    assert.equal(sha256(samples), 'd2f2b54b66fd961a4df410624ad3924a183baff73f7f6b6b60b3eb16c7860a90')
})

test('legacy modem audio is unchanged', () => {
    const samples = quietly(() => new ModemLegacy(mixedLibrary()).generateAudio())

    assert.ok(samples instanceof Float32Array)
    assert.equal(samples.length, 23182)
    assert.equal(sha256(samples), 'dc52232eeb5c845d9f637e6bc6b63b784390d6a2fa5c81fd758bc9badb9607b8')
})

// The transfer starts synchronously in the click handler. A full library took close to a minute here before
// and made Chrome show "Page unresponsive".
test('audio for a full library is generated quickly and unchanged', () => {
    const startedAt = Date.now()
    const { legacy, v2 } = quietly(() => ({
        legacy: new ModemLegacy(fullLibrary()).generateAudio(),
        v2: new Modem(fullLibrary()).generateAudio()
    }))
    const elapsedMs = Date.now() - startedAt

    assert.ok(elapsedMs < 3000, `generating took ${elapsedMs} ms`)
    assert.equal(legacy.length, 477848)
    assert.equal(sha256(legacy), '97921807b1c6217c07bf71bafe9fe2a77d90e72ab49e9ac2e27edbff4e3295af')
    assert.equal(v2.length, 10139400)
    assert.equal(sha256(v2), '333786fbb8a084008c31c6b30767a6881616e9b75953a4ada75085e6d0fe19ea')
})
