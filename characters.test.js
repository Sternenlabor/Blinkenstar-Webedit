const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const babel = require('@babel/core')
const { Map } = require('immutable')
const { createTestDatabase, runPhp, seed } = require('./phpApiTestSupport')

// Compiles the modules that deal with characters into a temp dir that keeps the layout of src/.
function loadModules() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-characters-'))
    const sources = [
        'src/font.ts',
        'src/textSanitizer.ts',
        'src/storageCapacity.ts',
        'src/variables.ts',
        'src/animationOrder.ts',
        'src/Services/audioSamples.ts',
        'src/Services/modem.ts',
        'src/Services/modemLegacy.ts',
        'src/Services/modemFast.ts'
    ]

    try {
        for (const source of sources) {
            const { code } = babel.transformFileSync(path.join(__dirname, source), {
                babelrc: false,
                configFile: false,
                presets: [['@babel/preset-env', { targets: { node: 'current' } }], '@babel/preset-typescript']
            })
            const target = path.join(outDir, source.replace(/\.ts$/, '.js'))
            fs.mkdirSync(path.dirname(target), { recursive: true })
            fs.writeFileSync(target, code)
        }
        fs.copyFileSync(path.join(__dirname, 'src', 'font.json'), path.join(outDir, 'src', 'font.json'))

        return {
            font: require(path.join(outDir, 'src', 'font.js')),
            sanitizer: require(path.join(outDir, 'src', 'textSanitizer.js')),
            capacity: require(path.join(outDir, 'src', 'storageCapacity.js')),
            Modem: require(path.join(outDir, 'src', 'Services', 'modem.js')).default,
            ModemLegacy: require(path.join(outDir, 'src', 'Services', 'modemLegacy.js')).default,
            ModemFast: require(path.join(outDir, 'src', 'Services', 'modemFast.js')).default
        }
    } finally {
        fs.rmSync(outDir, { recursive: true, force: true })
    }
}

const { font, sanitizer, capacity, Modem, ModemLegacy, ModemFast } = loadModules()
const table = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'font.json'), 'utf8'))

function text(id, value, extra = {}) {
    return { id, type: 'text', name: '', text: value, speed: 13, delay: 0, repeat: 0, direction: 0, creationDate: 1, ...extra }
}

// The modems log what they send.
function quietly(run) {
    const log = console.log
    console.log = () => {}
    try {
        return run()
    } finally {
        console.log = log
    }
}

function includesBytes(haystack, needle) {
    const bytes = Array.from(haystack)
    return bytes.some((_, start) => needle.every((byte, offset) => bytes[start + offset] === byte))
}

test('the character set keeps ASCII at its codes and adds the special characters around it', () => {
    table.glyphs.forEach((glyph, index) => assert.equal(glyph.code, index))
    for (let code = 0x20; code <= 0x7e; code += 1) {
        assert.equal(font.getGlyph(String.fromCharCode(code)).code, code)
    }
    for (const character of 'ÄÖÜäöüßàáâåæçèéêëìíîïñòóôøùúûÉÅÆØ¿¡€°♥☺☹') {
        assert.ok(font.isSupportedCharacter(character), `${character} is missing`)
        assert.ok(font.specialCharacters.includes(character), `${character} is not offered by the picker`)
    }
    assert.equal(font.specialCharacters.length, table.glyphs.filter((glyph) => glyph.fallback !== undefined).length)
    assert.equal(font.isSupportedCharacter('č'), false)
    assert.equal(font.isSupportedCharacter('🚀'), false)
    // Bytes on the board, shared with the firmware: they never move.
    assert.deepEqual(font.encodeText('☺☹♥ÄÖÜäöüß'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    assert.deepEqual(font.getGlyph('ü').columns, [0x1e, 0x41, 0x01, 0x41, 0x1e])
})

test('the character set is the one of the firmware repository', (t) => {
    const firmwareDir = process.env.BLINKENSTAR_FIRMWARE_DIR || path.join(__dirname, '..', 'Blinkenstar')
    const firmwareTable = path.join(firmwareDir, 'firmware', 'lib', 'Display', 'font.json')
    if (!fs.existsSync(firmwareTable)) {
        t.skip(`no firmware checkout with a font table at ${firmwareDir}`)
        return
    }
    assert.equal(
        fs.readFileSync(path.join(__dirname, 'src', 'font.json'), 'utf8'),
        fs.readFileSync(firmwareTable, 'utf8'),
        'copy firmware/lib/Display/font.json from Sternenlabor/Blinkenstar to src/font.json'
    )
})

test('texts are turned into the bytes of the font and into an ASCII spelling for older firmware', () => {
    assert.deepEqual(font.encodeText('Grüße'), [0x47, 0x72, 9, 10, 0x65])
    assert.equal(font.toFallbackText('Grüße aus Plauen ♥'), 'Gruesse aus Plauen <3')
    assert.equal(font.toFallbackText('ÄÖÜ André ¿Qué? 5 € 20 °C ☺'), 'AeOeUe Andre ?Que? 5 EUR 20 C :)')
    assert.equal(font.toFallbackText('Hello'), 'Hello')
    assert.equal(font.hasSpecialCharacters('Hello!'), false)
    assert.equal(font.hasSpecialCharacters('Café'), true)
    // Characters without a glyph are left out, whatever a stored text holds.
    assert.deepEqual(font.encodeText('a🚀b'), [0x61, 0x62])
    for (const glyph of font.glyphs.filter((entry) => entry.fallback !== undefined)) {
        assert.match(glyph.fallback, /^[\x20-\x7e]*$/)
    }
})

test('the smileys and the heart keep their spelling from before version 1.5', () => {
    assert.deepEqual(font.encodeText('\u0001\u0002\u0003'), [1, 2, 3])
    assert.equal(font.toFallbackText('\u0003'), '<3')
    assert.equal(sanitizer.sanitizeAnimationText('I \u0003 U \u0001\u0002'), 'I ♥ U ☺☹')
})

test('the text rules keep special characters and write everything else with the nearest characters', () => {
    const clean = sanitizer.sanitizeAnimationText

    assert.equal(clean('Grüße aus Plauen ♥ André'), 'Grüße aus Plauen ♥ André')
    assert.equal(clean('ÄÖÜäöüß àáâåæç èéêë ìíîï ñ òóôø ùúû ÉÅÆØ ¿¡ € °'), 'ÄÖÜäöüß àáâåæç èéêë ìíîï ñ òóôø ùúû ÉÅÆØ ¿¡ € °')
    // What phones and word processors put in place of plain punctuation.
    assert.equal(clean('„Hallo“ – Welt… it’s'), '"Hallo" - Welt... it\'s')
    assert.equal(clean('a b'), 'a b')
    // Letters with marks the font lacks.
    assert.equal(clean('Čeština, Łódź, Ñandú, Œuvre'), 'Cestina, Lódz, Nandú, OEuvre')
    assert.equal(clean('ǘ ẞ'), 'ü ß')
    // The same character in decomposed form, as some systems deliver it.
    assert.equal(clean('Café ü'), 'Café ü')
    // Emoji for the symbols of the font, with and without a variation selector.
    assert.equal(clean('❤️ 💙 😀 🙁'), '♥ ♥ ☺ ☹')
    assert.equal(clean('東京 🚀!'), ' !')
    assert.equal(clean('ä'.repeat(250)), 'ä'.repeat(200))
    assert.equal(clean('…'.repeat(100)).length, 200)
})

test('the text analysis reports what was rewritten and what was removed', () => {
    const analysis = sanitizer.analyzeAnimationText('Čau ❤️ 東 ü')

    assert.equal(analysis.text, 'Cau ♥  ü')
    assert.deepEqual(analysis.replaced, [
        ['Č', 'C'],
        ['❤', '♥']
    ])
    assert.deepEqual(analysis.removed, ['東'])
})

test('the fast signal carries special characters, the older signals their ASCII spelling', () => {
    const animations = Map([['a', text('a', 'Süß ♥')]])
    const fontBytes = [0x10, 0x05, 0xd0, 0x00, 0x53, 9, 10, 0x20, 3]
    const asciiBytes = [0x10, 0x08, 0xd0, 0x00, ...Buffer.from('Suess <3', 'ascii')]

    assert.deepEqual(Modem.prototype.encodeAnimation(text('a', 'Süß ♥')), fontBytes)
    assert.deepEqual(Modem.prototype.encodeAnimation(text('a', 'Süß ♥'), true), asciiBytes)

    const fast = quietly(() => new ModemFast(animations, 0x1234))
    assert.deepEqual(Array.from(fast.image.get(8)).slice(0, fontBytes.length), fontBytes)

    const v2 = quietly(() => new Modem(animations))
    assert.ok(includesBytes(v2.data, asciiBytes))
    assert.equal(includesBytes(v2.data, [0x53, 9, 10]), false)

    const v1 = quietly(() => new ModemLegacy(animations))
    assert.ok(includesBytes(v1.data, [...Buffer.from('Suess <3', 'ascii')]))
    assert.equal(includesBytes(v1.data, [0x53, 9, 10]), false)
})

test('a text that has no ASCII spelling is still an entry in the older signal', () => {
    // The degree sign is dropped for older firmware; the entry must not vanish with it.
    assert.deepEqual(Modem.prototype.encodeAnimation(text('a', '°'), true), [0x10, 0x01, 0xd0, 0x00, 0x20])
    assert.deepEqual(Modem.prototype.encodeAnimation(text('a', '°')), [0x10, 0x01, 0xd0, 0x00, 135])
})

test('the memory check counts the longer of the two spellings', () => {
    assert.equal(capacity.getTextPayloadBytes('Hello'), 5)
    assert.equal(capacity.getTextPayloadBytes('Grüße'), 7)
    assert.equal(capacity.getTextPayloadBytes('€'), 3)
    // The degree sign takes a byte in the fast signal and none in the older ones.
    assert.equal(capacity.getTextPayloadBytes('°'), 1)
    assert.equal(capacity.getTextPayloadBytes(''), 1)

    // 28 bytes fill the first page; 14 umlauts are 28 bytes in ASCII, the 15th needs a second page.
    assert.equal(capacity.getStorageBytes(text('a', 'ü'.repeat(14))), 32)
    assert.equal(capacity.getStorageBytes(text('a', 'ü'.repeat(15))), 64)

    assert.equal(capacity.cutTextToPayload('Grüße', 7), 'Grüße')
    assert.equal(capacity.cutTextToPayload('Grüße', 6), 'Grüß')
    assert.equal(capacity.cutTextToPayload('Grüße', 4), 'Grü')
    assert.equal(capacity.cutTextToPayload('abc', 0), '')
})

test('a text with special characters that grows past the free memory is cut to what fits', () => {
    // One page of its own, no free page: 28 payload bytes.
    const fillers = Array.from({ length: capacity.STORAGE_DATA_PAGES - 1 }, (_, index) => text(`filler-${index}`, 'x'))
    const library = [...fillers, text('t', 'x')]
    const result = capacity.fitAnimationUpdate(library, text('t', 'ö'.repeat(20)))

    assert.equal(result.animation.text, 'ö'.repeat(14))
    assert.equal(result.notice.kind, 'text')
    assert.equal(result.notice.maxTextLength, 14)
})

test('both languages explain what older firmware shows for special characters', () => {
    for (const language of ['en', 'de']) {
        const texts = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'i18n', `${language}.json`), 'utf8'))
        assert.ok(texts.textEditor.specialCharacters, language)
        assert.match(texts.textEditor.specialCharactersHint, /1\.3.*\{\{fallback\}\}/, language)
    }
})

test('the server API returns a text with special characters as it was saved', () => {
    const { dbPath, cleanup } = createTestDatabase()
    const saved = 'Grüße ♥ André, 5 € ☺'

    try {
        seed(dbPath, {
            users: [{ email: 'user@example.com', is_admin: 0, created_at: '2026-01-01 10:00:00' }],
            animations: [{ id: 'anim-text', user_id: 1, type: 'text', name: 'Größe', text: saved, frames_data: '[]' }]
        })
        runPhp(dbPath, "echo json_encode(Gallery::publish($pdo, 'anim-text'));")

        const [mine] = runPhp(dbPath, 'echo json_encode(Gallery::allUserAnimations($pdo));')
        const [published] = runPhp(dbPath, 'echo json_encode(Gallery::all($pdo));')

        assert.equal(mine.text, saved)
        assert.equal(mine.name, 'Größe')
        assert.equal(published.text, saved)
        assert.equal(sanitizer.sanitizeAnimationText(published.text), saved)
    } finally {
        cleanup()
    }
})
