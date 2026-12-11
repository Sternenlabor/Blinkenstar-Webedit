const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createFakePort, loadWebMcpModules, textAnimation } = require('./webmcpTestSupport')

const { modelContext, toolHandlers, toolDefinitions } = loadWebMcpModules()

function buildTools(animations = [textAnimation('a', 'Hello')]) {
    const { port } = createFakePort({ animations })
    return toolDefinitions.buildToolDefinitions(toolHandlers.createToolHandlers(port))
}

function createContext({ failFor = [], returnsUndefined = false, withWait = true } = {}) {
    const registered = []
    const events = []
    const context = {
        registerTool: (tool, options) => {
            registered.push({ tool, options })
            events.push(`register:${tool.name}`)
            if (failFor.includes(tool.name)) {
                return Promise.reject(new Error(`duplicate ${tool.name}`))
            }
            return returnsUndefined ? undefined : Promise.resolve()
        }
    }

    if (withWait) {
        context.waitForToolsUntil = (promise) => {
            events.push('waitForToolsUntil')
            context.waitedFor = promise
        }
    }

    return { context, registered, events }
}

test('registers every tool on document.modelContext and makes agents wait for all registrations', async () => {
    const tools = buildTools()
    const { context, registered, events } = createContext({ failFor: ['open_animation'] })
    const controller = new AbortController()

    const pending = modelContext.startModelContextTools(tools, { document: { modelContext: context } }, { signal: controller.signal })

    // waitForToolsUntil must be called synchronously, before the page reaches DOMContentLoaded.
    assert.equal(events.at(-1), 'waitForToolsUntil')
    assert.equal(registered.length, tools.length)
    assert.equal(registered[0].options.signal, controller.signal)

    const result = await pending
    assert.equal(result.registered.length, tools.length - 1)
    assert.deepEqual(result.failed, [{ name: 'open_animation', error: 'duplicate open_animation' }])

    // allSettled: the promise handed to the browser resolves even though one registration failed.
    const settled = await context.waitedFor
    assert.equal(settled.length, tools.length)
})

test('document.modelContext tools return structured results and publish outputSchema', async () => {
    const { context, registered } = createContext()

    await modelContext.startModelContextTools(buildTools(), { document: { modelContext: context } })
    const listTool = registered.find(({ tool }) => tool.name === 'list_animations').tool

    assert.equal(typeof listTool.outputSchema, 'object')
    const result = await listTool.execute({}, { signal: new AbortController().signal })
    assert.equal(result.ok, true)
    assert.equal(result.animations[0].text, 'Hello')

    // Older preview builds may hand over stringified input.
    const fromString = await registered.find(({ tool }) => tool.name === 'get_animation').tool.execute('{"animationId":"a"}')
    assert.equal(fromString.animation.text, 'Hello')
})

test('an aborted execution rejects instead of running the tool', async () => {
    const { context, registered } = createContext()
    await modelContext.startModelContextTools(buildTools(), { document: { modelContext: context } })
    const controller = new AbortController()
    controller.abort()

    const deleteTool = registered.find(({ tool }) => tool.name === 'delete_animation').tool
    await assert.rejects(deleteTool.execute({ animationId: 'a' }, { signal: controller.signal }), { name: 'AbortError' })
})

test('the legacy navigator.modelContext gets MCP text content and no outputSchema', async () => {
    const { context, registered } = createContext({ returnsUndefined: true, withWait: false })

    const result = await modelContext.startModelContextTools(buildTools(), { navigator: { modelContext: context }, document: {} })
    const listTool = registered.find(({ tool }) => tool.name === 'list_animations').tool
    const response = await listTool.execute({})

    assert.equal(result.failed.length, 0)
    assert.equal(listTool.outputSchema, undefined)
    assert.equal(response.content[0].type, 'text')
    assert.equal(JSON.parse(response.content[0].text).ok, true)
})

test('the polyfill is only loaded on secure localhost pages without native support', async () => {
    let imports = 0
    const importPolyfill = async () => {
        imports += 1
        return {
            installWebMCP: () => {
                runtime.document.modelContext = createContext().context
            }
        }
    }

    const production = { document: { location: { hostname: 'example.org' } }, isSecureContext: true }
    assert.equal(await modelContext.startModelContextTools(buildTools(), production, { importPolyfill }), null)
    assert.equal(imports, 0)

    const runtime = { document: { location: { hostname: '127.0.0.1' } }, isSecureContext: true }
    const result = await modelContext.startModelContextTools(buildTools(), runtime, { importPolyfill })
    assert.equal(imports, 1)
    assert.equal(result.registered.length, 9)
})

test('Apache and the dev server send the WebMCP permission headers', () => {
    const htaccess = fs.readFileSync(path.join(__dirname, 'src', '.htaccess'), 'utf8')
    const config = require('./webpack.config.js')

    assert.match(htaccess, /Header always set Permissions-Policy "tools=\(self\)"/)
    assert.match(htaccess, /Header always set Origin-Agent-Cluster "\?1"/)
    assert.equal(config.devServer.headers['Permissions-Policy'], 'tools=(self)')
    assert.equal(config.devServer.headers['Origin-Agent-Cluster'], '?1')
})

test('Apache sends a WebMCP origin trial token for the deployed origin', () => {
    const htaccess = fs.readFileSync(path.join(__dirname, 'src', '.htaccess'), 'utf8')
    const match = htaccess.match(/^\s*Header always add Origin-Trial "([A-Za-z0-9+/=]+)"$/m)
    assert.ok(match, 'Origin-Trial header line is missing')

    // Token layout: version byte, 64-byte signature, 4-byte big-endian payload length, JSON payload.
    const bytes = Buffer.from(match[1], 'base64')
    assert.equal(bytes[0], 2)
    const payload = JSON.parse(bytes.subarray(69, 69 + bytes.readUInt32BE(65)).toString('utf8'))
    assert.equal(payload.feature, 'WebMCP')
    assert.equal(payload.origin, 'https://blinkenstar.sternenlabor.de:443')
    assert.equal(payload.expiry, Date.UTC(2027, 2, 30) / 1000)
})
