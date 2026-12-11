const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

// Transpiles the action module together with its relative imports so `../db` etc. resolve inside the temp dir.
function loadAnimationActions() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-actions-'))
    const babel = (source, target) =>
        execFileSync(
            'npx',
            ['babel', source, '--out-file', path.join(outDir, target), '--presets', '@babel/preset-env,@babel/preset-typescript'],
            { cwd: __dirname }
        )

    fs.mkdirSync(path.join(outDir, 'Actions'))
    babel('src/Actions/animations.ts', 'Actions/animations.js')
    babel('src/db.ts', 'db.js')
    babel('src/animationOrder.ts', 'animationOrder.js')
    fs.copyFileSync(path.join(__dirname, 'src/animationNormalization.js'), path.join(outDir, 'animationNormalization.js'))

    const moduleExports = require(path.join(outDir, 'Actions', 'animations.js'))
    fs.rmSync(outDir, { recursive: true, force: true })

    return moduleExports
}

const { updateAnimation, newAnimation } = loadAnimationActions()

function withBrowserGlobals(fetchImpl, callback) {
    const originals = { fetch: global.fetch, localStorage: global.localStorage, warn: console.warn }
    const stored = new Map()
    const requests = []
    const warnings = []

    global.localStorage = { setItem: (key, value) => stored.set(key, value) }
    global.fetch = (url, options) => {
        requests.push({ url, options })
        return fetchImpl(url, options)
    }
    console.warn = (...args) => warnings.push(args)

    return Promise.resolve(callback({ stored, requests, warnings })).finally(() => {
        global.fetch = originals.fetch
        global.localStorage = originals.localStorage
        console.warn = originals.warn
    })
}

test('updateAnimation hands the edited animation to the store immediately while the remote save is still pending', () =>
    withBrowserGlobals(
        () => new Promise(() => {}),
        ({ stored, requests }) => {
            const animation = { ...newAnimation('pixel'), name: 'SunFoun Mas' }
            const action = updateAnimation(animation, 'user-1')

            // A promise payload would reach the reducer only after the save, so a controlled input re-renders
            // with the old value first and the caret jumps to the end.
            assert.equal(typeof action.payload.then, 'undefined')
            assert.equal(action.payload.name, 'SunFoun Mas')
            assert.equal(typeof action.payload.modifiedAt, 'number')
            assert.equal(JSON.parse(stored.get(`animation:${animation.id}`)).name, 'SunFoun Mas')
            assert.equal(requests.length, 1)
            assert.match(requests[0].url, /animations\.php$/)
        }
    ))

test('updateAnimation logs a failed background save instead of rejecting', () =>
    withBrowserGlobals(
        () => Promise.reject(new TypeError('Failed to fetch')),
        async ({ warnings }) => {
            const action = updateAnimation(newAnimation('text', 'Hallo'), 'user-1')
            await new Promise((resolve) => setImmediate(resolve))

            assert.equal(action.payload.text, 'Hallo')
            assert.equal(warnings.length, 1)
        }
    ))

test('updateAnimation without a signed-in user only stores locally', () =>
    withBrowserGlobals(
        () => Promise.resolve(),
        ({ stored, requests }) => {
            const animation = newAnimation('text', 'Lokal')
            updateAnimation(animation, '')

            assert.equal(requests.length, 0)
            assert.equal(stored.size, 1)
        }
    ))
