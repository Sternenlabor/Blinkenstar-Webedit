const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function loadPlaybackModule() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-playback-'))
    const outFile = path.join(outDir, 'playback.cjs')

    execFileSync(
        'npx',
        ['babel', 'src/Components/preview/playback.ts', '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'],
        { cwd: __dirname }
    )

    const moduleExports = require(outFile)
    fs.rmSync(outDir, { recursive: true, force: true })

    return moduleExports
}

const { startPlayback, tickPlayback, getDisplayedFrame, shouldAutoPlay, AUTO_PLAY_STATE } = loadPlaybackModule()
const read = (...parts) => fs.readFileSync(path.join(__dirname, 'src', 'Components', ...parts), 'utf8')

const timing = { framesCount: 3, lastFrame: 2, step: 1, msPerFrame: 100, delay: 0 }

test('playback shows the first frame for a full frame duration', () => {
    const clock = startPlayback(1000, timing)
    assert.deepEqual(clock, { frame: 0, nextTime: 1100 })
    assert.equal(tickPlayback(clock, 1000, timing), clock)
    assert.equal(tickPlayback(clock, 1099, timing), clock)
    assert.deepEqual(tickPlayback(clock, 1100, timing), { frame: 1, nextTime: 1200 })
})

test('playback holds the last frame for the delay and then starts over', () => {
    const delayed = { ...timing, delay: 1.5 }
    const onLast = tickPlayback({ frame: 1, nextTime: 0 }, 500, delayed)
    assert.deepEqual(onLast, { frame: 2, nextTime: 2000 })
    assert.deepEqual(tickPlayback(onLast, 2000, delayed), { frame: 0, nextTime: 2100 })
})

test('frame counter follows the played frame only while playing', () => {
    assert.equal(getDisplayedFrame(true, 5, 0), 5)
    assert.equal(getDisplayedFrame(false, 5, 0), 0)
})

test('only sidebar navigation state asks for auto play', () => {
    assert.equal(shouldAutoPlay(AUTO_PLAY_STATE), true)
    assert.equal(shouldAutoPlay(null), false)
    assert.equal(shouldAutoPlay(undefined), false)
    assert.equal(shouldAutoPlay({ autoPlay: 'yes' }), false)
})

test('public gallery entries play on their own while on screen, without hovering', () => {
    const item = read('GalleryItem.tsx')
    assert.doesNotMatch(item, /onMouseEnter|onMouseLeave|setPlaying/)
    assert.match(item, /const \[previewRef, onScreen\] = useOnScreen<HTMLDivElement>\(\)/)
    assert.match(item, /<Box ref=\{previewRef\}>\s+\{onScreen \? \(\s+<AnimationPreview animation=\{animation\}/)

    const hook = read('gallery', 'useOnScreen.ts')
    assert.match(hook, /new IntersectionObserver\(/)
    assert.match(hook, /setOnScreen\(latest\.isIntersecting\)/)
    // Without IntersectionObserver every entry simply plays.
    assert.match(hook, /typeof IntersectionObserver === 'undefined'\) \{\s+setOnScreen\(true\)/)
})

test('sidebar selection opens the pixel editor playing and reports played frames', () => {
    assert.match(read('Menu.tsx'), /onClick=\{\(\) => navigate\(`\/\$\{animation\.id\}`, \{ state: AUTO_PLAY_STATE \}\)\}/)
    // New animations and uploads still open paused, ready to draw.
    // The storage check may refuse the new entry before it is added.
    assert.match(
        read('Menu.tsx'),
        /const animation = newAnimation\(type\)\s+if \(admitNew\(\[animation\]\)\.length === 0\) \{\s+return\s+\}\s+dispatch\(addAnimation\(animation, uid\)\)\s+navigate\(`\/\$\{animation\.id\}`\)/
    )

    const webedit = read('Webedit.tsx')
    assert.match(webedit, /key=\{location\.key\}/)
    assert.match(webedit, /autoPlay=\{shouldAutoPlay\(location\.state\)\}/)

    assert.match(read('PixelEditor.tsx'), /useState<boolean>\(autoPlay\)/)
    assert.match(read('pixelEditor', 'PixelEditorCanvas.tsx'), /<AnimationPreview animation=\{animation\} onFrameChange=\{onFrameChange\} \/>/)
    assert.match(read('pixelEditor', 'PixelEditorFrameControls.tsx'), /`Frame \$\{displayedFrame \+ 1\} \/ \$\{frameCount\}`/)
})
