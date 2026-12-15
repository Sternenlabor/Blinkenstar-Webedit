const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function loadGalleryPlaybackModule() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-gallery-playback-'))
    const outFile = path.join(outDir, 'galleryPlayback.cjs')

    execFileSync(
        'npx',
        ['babel', 'src/Components/gallery/galleryPlayback.ts', '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'],
        { cwd: __dirname }
    )

    const moduleExports = require(outFile)
    fs.rmSync(outDir, { recursive: true, force: true })

    return moduleExports
}

function memoryStorage(initial = {}) {
    const values = { ...initial }
    return {
        values,
        getItem: (key) => (key in values ? values[key] : null),
        setItem: (key, value) => {
            values[key] = String(value)
        }
    }
}

const brokenStorage = {
    getItem: () => {
        throw new Error('storage unavailable')
    },
    setItem: () => {
        throw new Error('storage unavailable')
    }
}

const { GALLERY_HOVER_ONLY_STORAGE_KEY, loadGalleryHoverOnly, saveGalleryHoverOnly, shouldPlayGalleryEntry } = loadGalleryPlaybackModule()
const read = (...parts) => fs.readFileSync(path.join(__dirname, 'src', ...parts), 'utf8')

test('gallery entries play on their own unless hover-only was switched on', () => {
    assert.equal(loadGalleryHoverOnly(memoryStorage()), false)
    assert.equal(loadGalleryHoverOnly(memoryStorage({ [GALLERY_HOVER_ONLY_STORAGE_KEY]: '0' })), false)
    assert.equal(loadGalleryHoverOnly(memoryStorage({ [GALLERY_HOVER_ONLY_STORAGE_KEY]: 'yes' })), false)
    assert.equal(loadGalleryHoverOnly(memoryStorage({ [GALLERY_HOVER_ONLY_STORAGE_KEY]: '1' })), true)
    assert.equal(loadGalleryHoverOnly(null), false)
    assert.equal(loadGalleryHoverOnly(brokenStorage), false)
})

test('the hover-only choice is remembered in the browser', () => {
    const storage = memoryStorage()

    saveGalleryHoverOnly(storage, true)
    assert.equal(storage.values[GALLERY_HOVER_ONLY_STORAGE_KEY], '1')
    assert.equal(loadGalleryHoverOnly(storage), true)

    saveGalleryHoverOnly(storage, false)
    assert.equal(storage.values[GALLERY_HOVER_ONLY_STORAGE_KEY], '0')
    assert.equal(loadGalleryHoverOnly(storage), false)

    assert.doesNotThrow(() => saveGalleryHoverOnly(brokenStorage, true))
    assert.doesNotThrow(() => saveGalleryHoverOnly(null, true))
})

test('entries play while on screen by default and only under the pointer in hover-only mode', () => {
    // Default: every entry on screen plays, hovered or not.
    assert.equal(shouldPlayGalleryEntry(false, false, true), true)
    assert.equal(shouldPlayGalleryEntry(false, true, true), true)
    assert.equal(shouldPlayGalleryEntry(false, false, false), false)
    assert.equal(shouldPlayGalleryEntry(false, true, false), false)
    // Hover only: just the entry under the pointer plays.
    assert.equal(shouldPlayGalleryEntry(true, false, true), false)
    assert.equal(shouldPlayGalleryEntry(true, true, true), true)
})

test('the public gallery offers the hover-only switch and passes it to its entries', () => {
    const page = read('Components', 'PublicGallery.tsx')
    assert.match(page, /const \[hoverOnly, setHoverOnly\] = useGalleryHoverOnly\(\)/)
    assert.match(page, /<Switch checked=\{hoverOnly\} onChange=\{\(event\) => setHoverOnly\(event\.target\.checked\)\} \/>/)
    assert.match(page, /label=\{t\('gallery\.hover_only', 'Play only on hover'\)\}/)
    assert.match(page, /<Gallery\s[^>]*hoverOnly=\{hoverOnly\}/)

    assert.match(read('Components', 'Gallery.tsx'), /<GalleryItem\s[^>]*hoverOnly=\{hoverOnly\}/)

    const item = read('Components', 'GalleryItem.tsx')
    assert.match(item, /const \[previewRef, onScreen\] = useOnScreen<HTMLDivElement>\(\)/)
    assert.match(item, /const playing = shouldPlayGalleryEntry\(hoverOnly, hovered, onScreen\)/)
    assert.match(item, /<Box ref=\{previewRef\} onMouseEnter=\{enter\} onMouseLeave=\{leave\}>\s+\{playing \? \(\s+<AnimationPreview animation=\{animation\}/)

    const hook = read('Components', 'gallery', 'useGalleryHoverOnly.ts')
    assert.match(hook, /loadGalleryHoverOnly\(window\.localStorage\)/)
    assert.match(hook, /saveGalleryHoverOnly\(window\.localStorage, next\)/)

    assert.equal(typeof JSON.parse(read('i18n', 'en.json')).gallery.hover_only, 'string')
    assert.equal(typeof JSON.parse(read('i18n', 'de.json')).gallery.hover_only, 'string')
})

test('gallery entries only animate while they are on screen', () => {
    const hook = read('Components', 'gallery', 'useOnScreen.ts')
    assert.match(hook, /new IntersectionObserver\(/)
    assert.match(hook, /setOnScreen\(latest\.isIntersecting\)/)
    // Without IntersectionObserver every entry simply plays.
    assert.match(hook, /typeof IntersectionObserver === 'undefined'\) \{\s+setOnScreen\(true\)/)
})
