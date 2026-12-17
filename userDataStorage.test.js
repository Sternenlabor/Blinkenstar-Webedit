const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function loadUserDataStorageModule() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-user-data-storage-'))
    const outFile = path.join(outDir, 'userDataStorage.cjs')

    execFileSync('npx', ['babel', 'src/userDataStorage.ts', '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'], {
        cwd: __dirname
    })

    const moduleExports = require(outFile)
    fs.rmSync(outDir, { recursive: true, force: true })

    return moduleExports
}

function memoryStorage(initial = {}) {
    let values = { ...initial }
    return {
        get values() {
            return values
        },
        getItem: (key) => (key in values ? values[key] : null),
        setItem: (key, value) => {
            values[key] = String(value)
        },
        clear: () => {
            values = {}
        }
    }
}

const { clearUserData } = loadUserDataStorageModule()
const read = (...parts) => fs.readFileSync(path.join(__dirname, 'src', ...parts), 'utf8')

const PREFERENCES = ['webedit:sidebarWidth', 'webedit:galleryHoverOnly']

test('clearing the user data keeps the UI preferences and removes everything else', () => {
    const storage = memoryStorage({
        'animation:1': '{"id":"1"}',
        'animation:2': '{"id":"2"}',
        animations: '{}',
        'something:else': 'x',
        'webedit:sidebarWidth': '360',
        'webedit:galleryHoverOnly': '1'
    })

    clearUserData(storage, PREFERENCES)

    assert.deepEqual(storage.values, { 'webedit:sidebarWidth': '360', 'webedit:galleryHoverOnly': '1' })
})

test('clearing the user data does not invent preferences that were never set', () => {
    const storage = memoryStorage({ 'animation:1': '{"id":"1"}', 'webedit:galleryHoverOnly': '0' })

    clearUserData(storage, PREFERENCES)

    assert.deepEqual(storage.values, { 'webedit:galleryHoverOnly': '0' })

    const empty = memoryStorage()
    clearUserData(empty, PREFERENCES)
    assert.deepEqual(empty.values, {})
})

test('logout and "Delete All" keep the sidebar width and the gallery playback choice', () => {
    const reducer = read('Reducer', 'index.ts')

    assert.match(reducer, /const PREFERENCE_STORAGE_KEYS = \[SIDEBAR_WIDTH_STORAGE_KEY, GALLERY_HOVER_ONLY_STORAGE_KEY\]/)
    assert.match(reducer, /LOGOUT: \(\) => \{\s+clearUserData\(localStorage, PREFERENCE_STORAGE_KEYS\)/)
    assert.match(reducer, /RESET: \(\) => \{\s+clearUserData\(localStorage, PREFERENCE_STORAGE_KEYS\)/)
    assert.doesNotMatch(reducer, /localStorage\.clear\(\)/)

    // The keys the reducer keeps are the ones the preferences are stored under.
    assert.match(read('Components', 'app', 'sidebarWidth.ts'), /SIDEBAR_WIDTH_STORAGE_KEY = 'webedit:sidebarWidth'/)
    assert.match(read('Components', 'gallery', 'galleryPlayback.ts'), /GALLERY_HOVER_ONLY_STORAGE_KEY = 'webedit:galleryHoverOnly'/)
})
