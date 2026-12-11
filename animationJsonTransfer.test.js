const test = require('node:test')
const assert = require('node:assert/strict')
const { List } = require('immutable')

const {
    buildAnimationJsonFileName,
    importAnimationFiles,
    parseAnimationJson,
    serializeAnimationToJson
} = require('./src/animationJsonTransfer')

test('serializes animations as readable JSON with frame data arrays', () => {
    const json = serializeAnimationToJson({
        id: 'animation-1',
        name: 'Demo',
        type: 'pixel',
        text: '',
        creationDate: 100,
        animation: {
            data: List([1, 2, 3]),
            currentFrame: 0,
            frames: 1,
            length: 1
        }
    })

    assert.match(json, /\n {4}"id": "animation-1"/)
    assert.deepEqual(JSON.parse(json).animation.data, [1, 2, 3])
})

test('imports JSON animations as normalized copies with fresh ids', () => {
    const imported = parseAnimationJson(
        JSON.stringify({
            id: 'source-id',
            name: 'Imported',
            type: 'pixel',
            text: '',
            speed: '12',
            delay: '0.5',
            repeat: '2',
            direction: '1',
            creationDate: 100,
            author: 'someone',
            reviewedAt: 200,
            modifiedAt: 300,
            animation: {
                data: [1, 0, 1, 0],
                currentFrame: 0,
                frames: 1,
                length: 1
            }
        }),
        () => 'new-id',
        400
    )

    assert.equal(imported.id, 'new-id')
    assert.equal(imported.originalId, 'source-id')
    assert.equal(imported.creationDate, 400)
    assert.equal(imported.author, undefined)
    assert.equal(imported.reviewedAt, undefined)
    assert.equal(imported.modifiedAt, undefined)
    assert.equal(imported.speed, 12)
    assert.equal(imported.delay, 0.5)
    assert.equal(imported.repeat, 2)
    assert.equal(imported.direction, 1)
    assert.equal(List.isList(imported.animation.data), true)
    assert.deepEqual(imported.animation.data.toArray(), [1, 0, 1, 0])
})

test('rejects JSON that is not a single animation', () => {
    assert.throws(() => parseAnimationJson('{"type":"unknown"}', () => 'new-id', 400), /valid Blinkenstar animation/)
    assert.throws(() => parseAnimationJson('[]', () => 'new-id', 400), /valid Blinkenstar animation/)
})

test('builds safe JSON filenames from animation labels', () => {
    assert.equal(buildAnimationJsonFileName({ name: 'Demo/One:Final*', id: 'source-id' }), 'Demo-One-Final.json')
    assert.equal(buildAnimationJsonFileName({ name: '   ', text: '', id: '' }), 'animation.json')
})

function jsonFile(name, payload) {
    return {
        name,
        text: async () => (typeof payload === 'string' ? payload : JSON.stringify(payload))
    }
}

function pixelAnimation(id, extra = {}) {
    return {
        id,
        name: id,
        type: 'pixel',
        text: '',
        creationDate: 100,
        animation: { data: [1, 0, 1, 0], currentFrame: 0, frames: 1, length: 1 },
        ...extra
    }
}

test('imports several JSON files in selection order and reports invalid files by name', async () => {
    let nextId = 0
    const { animations, failedFileNames } = await importAnimationFiles(
        [
            jsonFile('first.json', pixelAnimation('first')),
            jsonFile('broken.json', '{ not json'),
            jsonFile('second.json', pixelAnimation('second')),
            jsonFile('unknown.json', { type: 'unknown' })
        ],
        () => `new-${++nextId}`,
        400
    )

    assert.deepEqual(
        animations.map((animation) => animation.originalId),
        ['first', 'second']
    )
    assert.equal(new Set(animations.map((animation) => animation.id)).size, 2)
    assert.deepEqual(failedFileNames, ['broken.json', 'unknown.json'])
})

test('returns no animations for an empty file selection', async () => {
    assert.deepEqual(await importAnimationFiles([], () => 'new-id', 400), { animations: [], failedFileNames: [] })
    assert.deepEqual(await importAnimationFiles(null, () => 'new-id', 400), { animations: [], failedFileNames: [] })
})

test('drops the library position of the exporting editor so imports append to the list', () => {
    const imported = parseAnimationJson(JSON.stringify(pixelAnimation('source-id', { sortOrder: 0 })), () => 'new-id', 400)

    assert.equal(imported.sortOrder, undefined)
})

test('menu upload accepts several JSON files and lists the files that failed', () => {
    const fs = require('node:fs')
    const path = require('node:path')
    const menuSource = fs.readFileSync(path.join(__dirname, 'src', 'Components', 'Menu.tsx'), 'utf8')
    const en = require('./src/i18n/en.json')
    const de = require('./src/i18n/de.json')

    assert.match(menuSource, /<input[^>]*type="file"[^>]*multiple/)
    assert.match(menuSource, /importAnimationFiles\(/)
    assert.match(menuSource, /addAnimations\(/)
    assert.match(menuSource, /reorderAnimations\(\[\.\.\.displayAnimations, \.\.\.importedAnimations\]\)/)
    assert.match(menuSource, /t\('animation_file\.upload_error_files', \{ files: failedFileNames\.join\(', '\) \}\)/)
    assert.match(en.animation_file.upload_error_files, /\{\{files\}\}/)
    assert.match(de.animation_file.upload_error_files, /\{\{files\}\}/)
})
