const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function loadModule(source) {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-menu-drag-'))
    const outFile = path.join(outDir, `${path.basename(source, '.ts')}.cjs`)

    execFileSync('npx', ['babel', source, '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'], {
        cwd: __dirname
    })

    const moduleExports = require(outFile)
    fs.rmSync(outDir, { recursive: true, force: true })

    return moduleExports
}

const { getDragSlotIndex, getAutoScrollDelta, hasOrderChanged } = loadModule('src/Components/menu/dragSorting.ts')
const { moveAnimation } = loadModule('src/animationOrder.ts')

// Five 74px rows separated by 1px dividers, like the sidebar library.
const ROW = 74
const slots = Array.from({ length: 5 }, (_, index) => ({ top: index * (ROW + 1), bottom: index * (ROW + 1) + ROW }))

function dragAlong(order, id, pointerYs) {
    const indexes = []
    let current = order

    for (const pointerY of pointerYs) {
        const fromIndex = current.findIndex((item) => item.id === id)
        current = moveAnimation(current, fromIndex, getDragSlotIndex(pointerY, slots))
        indexes.push(current.findIndex((item) => item.id === id))
    }

    return { order: current, indexes }
}

const library = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))

test('getDragSlotIndex picks the row under the pointer and clamps above and below the list', () => {
    assert.equal(getDragSlotIndex(-200, slots), 0)
    assert.equal(getDragSlotIndex(10, slots), 0)
    assert.equal(getDragSlotIndex(ROW + 1, slots), 1)
    assert.equal(getDragSlotIndex(3 * (ROW + 1) + 40, slots), 3)
    assert.equal(getDragSlotIndex(5000, slots), 4)
    // The divider between two rows still belongs to the row above it.
    assert.equal(getDragSlotIndex(ROW + 0.5, slots), 0)
})

test('dragging one row down moves the animation by exactly one place', () => {
    // From the middle of row b to just past the middle of row c: b belongs behind c, not behind d.
    const start = ROW + 1 + ROW / 2
    const pointerYs = Array.from({ length: ROW + 6 }, (_, step) => start + step)
    const { order } = dragAlong(library, 'b', pointerYs)

    assert.deepEqual(order.map((item) => item.id), ['a', 'c', 'b', 'd', 'e'])
})

test('a slow drag down and back up never makes the animation jump back and forth', () => {
    const start = ROW / 2
    const down = Array.from({ length: 4 * (ROW + 1) }, (_, step) => start + step)
    const up = down.slice().reverse()

    const downward = dragAlong(library, 'a', down)
    assert.deepEqual(downward.order.map((item) => item.id), ['b', 'c', 'd', 'e', 'a'])
    assert.ok(downward.indexes.every((index, step) => step === 0 || index >= downward.indexes[step - 1]))

    const upward = dragAlong(downward.order, 'a', up)
    assert.deepEqual(upward.order.map((item) => item.id), ['a', 'b', 'c', 'd', 'e'])
    assert.ok(upward.indexes.every((index, step) => step === 0 || index <= upward.indexes[step - 1]))
})

test('getAutoScrollDelta scrolls only near the edges and faster the closer the pointer is', () => {
    assert.equal(getAutoScrollDelta(400, 64, 800), 0)
    assert.ok(getAutoScrollDelta(100, 64, 800) < 0)
    assert.ok(getAutoScrollDelta(70, 64, 800) < getAutoScrollDelta(100, 64, 800))
    assert.equal(getAutoScrollDelta(0, 64, 800), -16)
    assert.ok(getAutoScrollDelta(770, 64, 800) > 0)
    assert.equal(getAutoScrollDelta(900, 64, 800), 16)
    // In a very short sidebar the edge zones shrink so its middle does not scroll.
    assert.equal(getAutoScrollDelta(105, 64, 154), 0)
    assert.equal(getAutoScrollDelta(100, 100, 100), 0)
})

test('hasOrderChanged compares the animation ids in order', () => {
    assert.equal(hasOrderChanged(library, library.slice()), false)
    assert.equal(hasOrderChanged(library, moveAnimation(library, 0, 1)), true)
    assert.equal(hasOrderChanged(library, library.slice(1)), true)
})

test('the menu follows the drag on the window instead of on the moving drag handle', () => {
    const menuSource = fs.readFileSync(path.join(__dirname, 'src', 'Components', 'Menu.tsx'), 'utf8')
    const rowSource = fs.readFileSync(path.join(__dirname, 'src', 'Components', 'AnimationInMenu.tsx'), 'utf8')
    const hookSource = fs.readFileSync(path.join(__dirname, 'src', 'Components', 'menu', 'useAnimationDrag.ts'), 'utf8')

    assert.match(menuSource, /useAnimationDrag\(displayAnimations, handleReorder\)/)
    assert.match(menuSource, /<List ref=\{listRef\}/)
    assert.doesNotMatch(rowSource, /onPointerMove|onPointerUp|setPointerCapture/)
    assert.match(hookSource, /window\.addEventListener\('pointermove', onMove\)/)
    assert.match(hookSource, /window\.removeEventListener\('pointermove', drag\.onMove\)/)
})
