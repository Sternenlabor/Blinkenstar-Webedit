const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function loadDbModule() {
    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-blinken-db-'))
    const outFile = path.join(outDir, 'db.cjs')
    const helperFile = path.join(outDir, 'animationNormalization.js')

    execFileSync('npx', ['babel', 'src/db.ts', '--out-file', outFile, '--presets', '@babel/preset-env,@babel/preset-typescript'], {
        cwd: __dirname
    })
    fs.copyFileSync(path.join(__dirname, 'src/animationNormalization.js'), helperFile)

    const moduleExports = require(outFile)
    fs.rmSync(outDir, { recursive: true, force: true })

    return moduleExports
}

test('fetchPublicGallery returns an empty array when the gallery API is unreachable', async () => {
    const originalFetch = global.fetch
    const originalApiUrl = process.env.API_URL
    const originalConsoleError = console.error

    process.env.API_URL = 'http://localhost:8000'
    global.fetch = async () => {
        throw new TypeError('Failed to fetch')
    }
    console.error = () => {}

    try {
        const { fetchPublicGallery } = loadDbModule()
        const result = await fetchPublicGallery().catch((error) => error)

        assert.deepEqual(result, [])
    } finally {
        global.fetch = originalFetch

        if (originalApiUrl === undefined) {
            delete process.env.API_URL
        } else {
            process.env.API_URL = originalApiUrl
        }

        console.error = originalConsoleError
    }
})

function withFetch(handler, callback) {
    const originalFetch = global.fetch
    const requests = []
    global.fetch = async (url, options = {}) => {
        requests.push({ url, options })
        return handler(url, options)
    }

    return Promise.resolve(callback(requests)).finally(() => {
        global.fetch = originalFetch
    })
}

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

test('publishToGallery sends the animation id and maps the new gallery entry', async () => {
    const { publishToGallery } = loadDbModule()

    await withFetch(
        () =>
            jsonResponse(201, {
                id: 'pub-1',
                originalId: 'anim-1',
                name: 'Heart',
                type: 'pixel',
                text: '',
                columns: [1, 2, 3, 4, 5, 6, 7, 8],
                creationDate: 1765400000
            }),
        async (requests) => {
            const entry = await publishToGallery('anim-1')

            assert.equal(requests[0].options.method, 'POST')
            assert.deepEqual(JSON.parse(requests[0].options.body), { animationId: 'anim-1' })
            assert.equal(entry.id, 'pub-1')
            assert.equal(entry.originalId, 'anim-1')
            assert.equal(entry.animation.frames, 1)
            assert.equal(entry.creationDate, 1765400000)
        }
    )
})

test('publishToGallery reports the API error message', async () => {
    const { publishToGallery } = loadDbModule()

    await withFetch(
        () => jsonResponse(403, { error: 'Admin privileges required' }),
        async () => {
            await assert.rejects(publishToGallery('anim-1'), /Admin privileges required/)
        }
    )
})

test('unpublishFromGallery deletes by gallery id and accepts an entry that is already gone', async () => {
    const { unpublishFromGallery } = loadDbModule()

    await withFetch(
        () => jsonResponse(404, { error: 'Gallery entry not found' }),
        async (requests) => {
            await unpublishFromGallery('pub 1')

            assert.equal(requests[0].options.method, 'DELETE')
            assert.match(requests[0].url, /\/gallery\.php\?id=pub%201$/)
        }
    )
})

test('setUserAdminRemote posts the role change and returns the updated users', async () => {
    const { setUserAdminRemote } = loadDbModule()
    const users = [{ id: 2, email: 'user@example.com', admin: true, createdAt: null, animationCount: 0, isSelf: false }]

    await withFetch(
        () => jsonResponse(200, users),
        async (requests) => {
            assert.deepEqual(await setUserAdminRemote(2, true), users)
            assert.deepEqual(JSON.parse(requests[0].options.body), { userId: 2, admin: true })
            assert.match(requests[0].url, /\/admin-users\.php$/)
        }
    )
})

test('setUserAdminRemote reports a refused change', async () => {
    const { setUserAdminRemote } = loadDbModule()

    await withFetch(
        () => jsonResponse(400, { error: 'You cannot remove your own admin role' }),
        async () => {
            await assert.rejects(setUserAdminRemote(1, false), /cannot remove your own admin role/)
        }
    )
})

test('deleteUserRemote deletes by user id and returns the remaining users', async () => {
    const { deleteUserRemote } = loadDbModule()
    const users = [{ id: 1, email: 'admin@example.com', admin: true, createdAt: null, animationCount: 0, isSelf: true }]

    await withFetch(
        () => jsonResponse(200, users),
        async (requests) => {
            assert.deepEqual(await deleteUserRemote(3), users)
            assert.equal(requests[0].options.method, 'DELETE')
            assert.match(requests[0].url, /\/admin-users\.php\?id=3$/)
        }
    )
})

test('deleteUserRemote reports a refused deletion', async () => {
    const { deleteUserRemote } = loadDbModule()

    await withFetch(
        () => jsonResponse(400, { error: 'You cannot delete yourself' }),
        async () => {
            await assert.rejects(deleteUserRemote(1), /cannot delete yourself/)
        }
    )
})
