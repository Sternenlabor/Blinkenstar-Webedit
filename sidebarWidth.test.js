const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function loadSidebarWidthModule() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-sidebar-width-'))
    const outFile = path.join(outDir, 'sidebarWidth.cjs')

    execFileSync(
        'npx',
        ['babel', 'src/Components/app/sidebarWidth.ts', '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'],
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

const sidebarWidth = loadSidebarWidthModule()

test('clampSidebarWidth keeps the sidebar between its limits and leaves room for the editor', () => {
    const { clampSidebarWidth, SIDEBAR_MIN_WIDTH, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_MAIN_WIDTH } = sidebarWidth

    assert.equal(clampSidebarWidth(300.4, 1400), 300)
    assert.equal(clampSidebarWidth(50, 1400), SIDEBAR_MIN_WIDTH)
    assert.equal(clampSidebarWidth(5000, 1400), SIDEBAR_MAX_WIDTH)
    assert.equal(clampSidebarWidth(5000, 500), 500 - SIDEBAR_MIN_MAIN_WIDTH)
    // On a tiny screen the minimum wins over the editor's share.
    assert.equal(clampSidebarWidth(5000, 300), SIDEBAR_MIN_WIDTH)
    assert.equal(clampSidebarWidth(NaN, 1400), sidebarWidth.SIDEBAR_DEFAULT_WIDTH)
})

test('loadSidebarWidth falls back to the default for missing, invalid or unreadable values', () => {
    const { loadSidebarWidth, SIDEBAR_DEFAULT_WIDTH, SIDEBAR_WIDTH_STORAGE_KEY } = sidebarWidth

    assert.equal(loadSidebarWidth(memoryStorage()), SIDEBAR_DEFAULT_WIDTH)
    assert.equal(loadSidebarWidth(memoryStorage({ [SIDEBAR_WIDTH_STORAGE_KEY]: 'wide' })), SIDEBAR_DEFAULT_WIDTH)
    assert.equal(loadSidebarWidth(memoryStorage({ [SIDEBAR_WIDTH_STORAGE_KEY]: '' })), SIDEBAR_DEFAULT_WIDTH)
    assert.equal(loadSidebarWidth(memoryStorage({ [SIDEBAR_WIDTH_STORAGE_KEY]: '360' })), 360)
    assert.equal(
        loadSidebarWidth({
            getItem: () => {
                throw new Error('denied')
            }
        }),
        SIDEBAR_DEFAULT_WIDTH
    )
    assert.equal(loadSidebarWidth(null), SIDEBAR_DEFAULT_WIDTH)
})

test('saveSidebarWidth stores a rounded width outside the animation key prefix', () => {
    const { saveSidebarWidth, SIDEBAR_WIDTH_STORAGE_KEY } = sidebarWidth
    const storage = memoryStorage()

    saveSidebarWidth(storage, 333.6)

    assert.equal(storage.values[SIDEBAR_WIDTH_STORAGE_KEY], '334')
    // The reducer loads every `animation:` key as an animation, so the width must not use that prefix.
    assert.equal(SIDEBAR_WIDTH_STORAGE_KEY.startsWith('animation:'), false)
    assert.doesNotThrow(() =>
        saveSidebarWidth(
            {
                setItem: () => {
                    throw new Error('quota')
                }
            },
            300
        )
    )
})

test('sidebar resize handle is a labelled, keyboard-operable separator wired into the drawer', () => {
    const handleSource = fs.readFileSync(path.join(__dirname, 'src', 'Components', 'app', 'SidebarResizeHandle.tsx'), 'utf8')
    const appSource = fs.readFileSync(path.join(__dirname, 'src', 'Components', 'App.tsx'), 'utf8')
    const en = require('./src/i18n/en.json')
    const de = require('./src/i18n/de.json')

    assert.match(handleSource, /role="separator"/)
    assert.match(handleSource, /aria-orientation="vertical"/)
    assert.match(handleSource, /aria-label=\{t\('menu\.resize_sidebar'\)\}/)
    assert.match(handleSource, /onKeyDown=\{handleKeyDown\}/)
    assert.match(handleSource, /cursor: 'col-resize'/)
    assert.match(appSource, /<SidebarResizeHandle/)
    assert.match(appSource, /const drawerWidth = sidebar\.width/)
    assert.ok(en.menu.resize_sidebar && en.menu.resize_sidebar_hint)
    assert.ok(de.menu.resize_sidebar && de.menu.resize_sidebar_hint)
})
