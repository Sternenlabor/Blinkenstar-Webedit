const test = require('node:test')
const assert = require('node:assert/strict')
const { createFakePort, frame, loadWebMcpModules, pixelAnimation, schemaErrors, textAnimation } = require('./webmcpTestSupport')

const { pixelFrames, toolHandlers, toolDefinitions, textSanitizer } = loadWebMcpModules()

const SMILEY_ROWS = ['..####..', '.#....#.', '#.#..#.#', '#......#', '#.#..#.#', '#..##..#', '.#....#.', '..####..']

function setup(options) {
    const { port, calls } = createFakePort(options)
    const tools = toolDefinitions.buildToolDefinitions(toolHandlers.createToolHandlers(port))
    const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]))

    // Runs a tool and checks its result against the advertised outputSchema, as agent harnesses do.
    const run = async (name, input = {}) => {
        const result = await byName[name].execute(input)
        assert.deepEqual(schemaErrors(byName[name].outputSchema, result), [], `${name} result must match its outputSchema`)
        return result
    }

    return { port, calls, tools, run }
}

test('pixel frames use one byte per column with the top row as the most significant bit', () => {
    const columns = pixelFrames.rowsToColumnBytes(
        ['#.......', '........', '........', '........', '........', '........', '........', '.......#'],
        0
    )

    assert.deepEqual(columns, [0x80, 0, 0, 0, 0, 0, 0, 0x01])
    assert.deepEqual(pixelFrames.frameDataToRows(pixelFrames.framesToColumnData([SMILEY_ROWS], 511), 0), SMILEY_ROWS)
    assert.throws(() => pixelFrames.rowsToColumnBytes(['#######'], 3), /frames\[3\] must be an array of 8 row strings/)
    assert.throws(() => pixelFrames.rowsToColumnBytes([...SMILEY_ROWS.slice(0, 7), '..xx....'], 0), /contains "x"/)
})

test('the text sanitizer keeps the editor rules for special characters, unsupported glyphs and length', () => {
    assert.equal(textSanitizer.sanitizeAnimationText('Grüße 🚀 😀!'), 'Grüße  ☺!')
    assert.equal(textSanitizer.sanitizeAnimationText('x'.repeat(250)).length, 200)
})

test('tool definitions follow the current WebMCP annotations', () => {
    const { tools } = setup()
    const annotations = Object.fromEntries(tools.map((tool) => [tool.name, tool.annotations]))

    assert.deepEqual(
        tools.map((tool) => tool.name),
        [
            'list_animations',
            'get_animation',
            'open_animation',
            'create_text_animation',
            'create_pixel_animation',
            'update_animation',
            'move_animation',
            'delete_animation',
            'prepare_transfer'
        ]
    )
    tools.forEach((tool) => {
        assert.ok(tool.title && tool.description, `${tool.name} needs a title and description`)
        assert.equal(tool.inputSchema.type, 'object')
        assert.equal(tool.outputSchema.type, 'object')
        assert.equal(tool.annotations.untrustedContentHint, true)
    })
    assert.equal(annotations.list_animations.readOnlyHint, true)
    assert.equal(annotations.get_animation.readOnlyHint, true)
    assert.equal(annotations.delete_animation.consequentialHint, true)
    assert.equal(annotations.prepare_transfer.readOnlyHint, false)
    assert.notEqual(annotations.prepare_transfer.consequentialHint, true)
})

test('list_animations returns the library in transfer order and marks the open animation', async () => {
    const longText = 'A'.repeat(80)
    const { run } = setup({
        animations: [
            textAnimation('late', longText, { sortOrder: 2 }),
            pixelAnimation('first', [frame()], { sortOrder: 0 }),
            textAnimation('second', 'Hi', { sortOrder: 1 })
        ],
        pathname: '/second'
    })

    const result = await run('list_animations')

    assert.equal(result.ok, true)
    assert.equal(result.currentAnimationId, 'second')
    assert.deepEqual(
        result.animations.map((animation) => animation.id),
        ['first', 'second', 'late']
    )
    assert.deepEqual(
        result.animations.map((animation) => animation.position),
        [0, 1, 2]
    )
    assert.equal(result.animations[1].current, true)
    assert.equal(result.animations[2].textTruncated, true)
    assert.equal(result.animations[2].text.length, 61)
    assert.equal(result.limits.maxAnimations, 248)
    // The 80-character text needs 3 pages of 32 bytes (4 header bytes + 80), the other two entries one page each.
    assert.deepEqual(result.storage, { totalBytes: 7936, usedBytes: 160, freeBytes: 7776 })
})

test('create and update tools refuse animations that no longer fit into the Blinkenstar memory', async () => {
    // 247 one-page texts leave a single free page of 32 bytes.
    const fillers = Array.from({ length: 247 }, (_, index) => textAnimation(`fill-${index}`, 'x'))
    const { run, port } = setup({ animations: fillers })
    const fourFrames = [SMILEY_ROWS, SMILEY_ROWS, SMILEY_ROWS, SMILEY_ROWS]

    const tooBig = await run('create_pixel_animation', { frames: fourFrames })
    assert.equal(tooBig.ok, false)
    assert.match(tooBig.error, /Not enough memory on the Blinkenstar: this animation needs 64 bytes, but only 32 of 7936 bytes are free/)
    assert.match(tooBig.error, /up to 28 characters or 3 frames/)
    assert.equal(port.getState().animations.size, 247)

    const small = await run('create_pixel_animation', { frames: [SMILEY_ROWS], open: false })
    assert.equal(small.ok, true)

    const grow = await run('update_animation', { animationId: small.animation.id, frames: fourFrames })
    assert.equal(grow.ok, false)
    assert.match(grow.error, /Not enough memory/)
    assert.equal(port.getState().animations.get(small.animation.id).animation.frames, 1)
})

test('get_animation pages pixel frames and defaults to the open animation', async () => {
    const frames = Array.from({ length: 20 }, (_, index) => frame(index, 0, 0, 0, 0, 0, 0, 0))
    const { run } = setup({ animations: [pixelAnimation('anim', frames)], pathname: '/anim' })

    const firstPage = await run('get_animation', { frameCount: 4 })
    assert.equal(firstPage.animation.id, 'anim')
    assert.deepEqual(
        firstPage.animation.frames.map((item) => item.index),
        [0, 1, 2, 3]
    )
    assert.equal(firstPage.animation.frames[1].rows[7], '#.......')
    assert.equal(firstPage.animation.hasMoreFrames, true)

    const lastPage = await run('get_animation', { animationId: 'anim', startFrame: 18 })
    assert.deepEqual(
        lastPage.animation.frames.map((item) => item.index),
        [18, 19]
    )
    assert.equal(lastPage.animation.hasMoreFrames, false)

    const missing = await run('get_animation', { animationId: 'nope' })
    assert.equal(missing.ok, false)
    assert.match(missing.error, /No animation with id "nope"/)
})

test('create_text_animation applies the editor text rules, reports changes and opens the text', async () => {
    const { run, port, calls } = setup()

    const result = await run('create_text_animation', {
        text: 'Hallo Größe 🚀 Čau',
        name: 'Gruß',
        speed: 10,
        delay: 1.2,
        repeat: 2,
        direction: 1
    })

    assert.equal(result.ok, true)
    // Special characters of the font stay, a letter with another mark loses it, the rest is removed.
    assert.equal(result.animation.text, 'Hallo Größe  Cau')
    assert.equal(result.animation.name, 'Gruß')
    assert.equal(result.animation.delay, 1)
    assert.equal(result.animation.direction, 1)
    assert.ok(result.warnings.some((warning) => /nearest ones it has \(Č → C\)/.test(warning)))
    assert.ok(result.warnings.some((warning) => /removed characters/.test(warning)))
    assert.ok(result.warnings.some((warning) => /delay was rounded to 1/.test(warning)))
    assert.deepEqual(calls.navigate, [`/${result.animation.id}`])
    assert.equal(port.getState().animations.size, 1)
})

test('create tools reject invalid input without touching the library', async () => {
    const { run, port } = setup()

    const badSpeed = await run('create_text_animation', { text: 'Hi', speed: 16 })
    const badFrames = await run('create_pixel_animation', { frames: [['########']] })
    const noGlyphs = await run('create_text_animation', { text: '🚀🚀' })

    assert.equal(badSpeed.ok, false)
    assert.match(badSpeed.error, /speed must be a number from 0 to 15/)
    assert.equal(badFrames.ok, false)
    assert.equal(noGlyphs.ok, false)
    assert.equal(port.getState().animations.size, 0)
})

test('create_pixel_animation stores frames as column bytes and can stay in the background', async () => {
    const { run, port, calls } = setup()

    const result = await run('create_pixel_animation', {
        frames: [SMILEY_ROWS, SMILEY_ROWS.slice().reverse()],
        name: 'Smiley',
        open: false
    })
    const stored = port.getState().animations.get(result.animation.id)

    assert.equal(result.ok, true)
    assert.equal(result.opened, false)
    assert.equal(result.animation.frameCount, 2)
    assert.equal(stored.animation.data.size, 16)
    assert.deepEqual(pixelFrames.frameDataToRows(stored.animation.data, 0), SMILEY_ROWS)
    assert.deepEqual(calls.navigate, [])
})

test('update_animation changes only the given fields and checks the animation type', async () => {
    const smiley = pixelFrames.rowsToColumnBytes(SMILEY_ROWS, 0)
    const pixel = pixelAnimation('pix', [smiley, smiley, smiley])
    pixel.animation.currentFrame = 2
    const { run, port } = setup({ animations: [pixel, textAnimation('txt', 'Hello')] })

    const wrongType = await run('update_animation', { animationId: 'pix', text: 'Nope' })
    assert.equal(wrongType.ok, false)
    assert.match(wrongType.error, /text only applies to text animations/)

    const nothing = await run('update_animation', { animationId: 'txt' })
    assert.equal(nothing.ok, false)

    const updated = await run('update_animation', { animationId: 'pix', frames: [SMILEY_ROWS], repeat: 3 })
    const stored = port.getState().animations.get('pix')
    assert.equal(updated.ok, true)
    assert.deepEqual(updated.changed, ['frames', 'repeat'])
    assert.equal(stored.animation.frames, 1)
    assert.equal(stored.animation.currentFrame, 0)
    assert.equal(stored.repeat, 3)
    assert.equal(stored.speed, 13)

    const text = await run('update_animation', { animationId: 'txt', text: 'Bye', direction: 1 })
    assert.equal(text.animation.text, 'Bye')
    assert.equal(port.getState().animations.get('txt').direction, 1)
})

test('move_animation reorders the library like dragging in the menu', async () => {
    const { run, calls } = setup({ animations: [textAnimation('a', 'A'), textAnimation('b', 'B'), textAnimation('c', 'C')] })

    const moved = await run('move_animation', { animationId: 'c', position: 0 })
    const list = await run('list_animations')
    const outOfRange = await run('move_animation', { animationId: 'a', position: 3 })

    assert.deepEqual(moved.order, ['c', 'a', 'b'])
    assert.deepEqual(
        list.animations.map((animation) => animation.id),
        ['c', 'a', 'b']
    )
    assert.equal(calls.reorders, 1)
    assert.equal(outOfRange.ok, false)
})

test('delete_animation removes the animation and leaves its editor page', async () => {
    const { run, port, calls } = setup({ animations: [textAnimation('a', 'A'), textAnimation('b', 'B')], pathname: '/a' })

    const result = await run('delete_animation', { animationId: 'a' })

    assert.equal(result.ok, true)
    assert.equal(result.remainingCount, 1)
    assert.equal(port.getState().animations.has('a'), false)
    assert.deepEqual(calls.navigate, ['/'])
})

test('prepare_transfer only opens the dialog and asks the user to start the transfer', async () => {
    const { run, port, calls } = setup({ animations: [textAnimation('a', 'A')] })

    const opened = await run('prepare_transfer')
    assert.equal(opened.ok, true)
    assert.equal(opened.userActionRequired, true)
    assert.equal(opened.animationCount, 1)
    assert.equal(calls.transferOpened, 1)

    port.transferAvailable = false
    const unavailable = await run('prepare_transfer')
    assert.equal(unavailable.ok, false)
    assert.match(unavailable.error, /transfer dialog is not available/)

    const empty = setup()
    const nothingToSend = await empty.run('prepare_transfer')
    assert.equal(nothingToSend.ok, false)
    assert.equal(empty.calls.transferOpened, 0)
})

test('prepare_transfer refuses a library that is too big for the Blinkenstar memory', async () => {
    // 249 one-page texts are one page more than the 248 pages of the Blinkenstar.
    const texts = Array.from({ length: 249 }, (_, index) => textAnimation(`t-${index}`, 'x', { sortOrder: index }))
    const { run, calls } = setup({ animations: texts })

    const result = await run('prepare_transfer')
    assert.equal(result.ok, false)
    assert.match(result.error, /needs 7968 bytes, but the Blinkenstar holds only 7936/)
    assert.match(result.error, /from position 248 \(0-based\)/)
    assert.match(result.error, /Free at least 32 bytes/)
    assert.equal(calls.transferOpened, 0)
})
