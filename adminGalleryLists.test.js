const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function loadModule(source) {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-admin-'))
    const outFile = path.join(outDir, 'module.cjs')

    execFileSync('npx', ['babel', source, '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'], {
        cwd: __dirname
    })

    const moduleExports = require(outFile)
    fs.rmSync(outDir, { recursive: true, force: true })

    return moduleExports
}

test('filterUserAnimations searches name, text and author address, newest change first', () => {
    const { filterUserAnimations } = loadModule('src/Components/admin/adminGalleryLists.ts')
    const animations = [
        { id: 'old', name: 'Heart', text: '', authorEmail: 'anna@example.com', modifiedAt: 1000 },
        { id: 'new', name: '', text: 'Hello Star', authorEmail: 'ben@example.com', modifiedAt: 3000 },
        { id: 'created', name: 'Rocket', text: '', authorEmail: 'anna@example.com', creationDate: 2 }
    ]

    assert.deepEqual(
        filterUserAnimations(animations, '').map((a) => a.id),
        ['new', 'created', 'old']
    )
    assert.deepEqual(
        filterUserAnimations(animations, ' ANNA ').map((a) => a.id),
        ['created', 'old']
    )
    assert.deepEqual(
        filterUserAnimations(animations, 'star').map((a) => a.id),
        ['new']
    )
})

test('galleryEntriesByOriginal finds the gallery copy of an animation, sortGallery puts new entries first', () => {
    const { galleryEntriesByOriginal, sortGallery } = loadModule('src/Components/admin/adminGalleryLists.ts')
    const gallery = [
        { id: '1', originalId: 'anim-a', creationDate: 10 },
        { id: '2', originalId: 'anim-b', creationDate: 30 },
        { id: '3', creationDate: 20 }
    ]

    assert.deepEqual(Object.keys(galleryEntriesByOriginal(gallery)), ['anim-a', 'anim-b'])
    assert.equal(galleryEntriesByOriginal(gallery)['anim-b'].id, '2')
    assert.deepEqual(
        sortGallery(gallery).map((entry) => entry.id),
        ['2', '3', '1']
    )
})

test('the user management route has its own view and opens no animation', () => {
    const { getActiveView, getCurrentAnimationId } = loadModule('src/Components/app/routeState.ts')

    assert.equal(getActiveView('/admin/users'), 'adminusers')
    assert.equal(getCurrentAnimationId('/admin/users', 'adminusers'), '')
    assert.equal(getActiveView('/gallery/admin'), 'admingallery')
    assert.equal(getActiveView('/1910125e-8e5b-4240-b6ab-a3ea8e43ee63'), 'webedit')
})
