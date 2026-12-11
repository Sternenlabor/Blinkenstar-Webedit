// Shared helpers for the WebMCP tests: compiles the TypeScript modules with Babel and checks results against JSON Schemas.
const fs = require('node:fs')
const path = require('node:path')
const babel = require('@babel/core')
const { List, Map } = require('immutable')

const SOURCES = [
    'src/Services/webmcp/pixelFrames.ts',
    'src/Services/webmcp/animationInput.ts',
    'src/Services/webmcp/toolHandlers.ts',
    'src/Services/webmcp/toolSchemas.ts',
    'src/Services/webmcp/toolDefinitions.ts',
    'src/Services/webmcp/modelContext.ts',
    'src/Components/menu/menuLibrary.ts',
    'src/Components/app/routeState.ts',
    'src/textSanitizer.ts',
    'src/storageCapacity.ts',
    'src/font.ts',
    'src/variables.ts',
    'src/animationOrder.ts',
    'src/animationNormalization.js'
]

let cachedModules = null

function loadWebMcpModules() {
    if (cachedModules) {
        return cachedModules
    }

    const outDir = fs.mkdtempSync(path.join(__dirname, '.tmp-webmcp-'))

    try {
        for (const source of SOURCES) {
            const { code } = babel.transformFileSync(path.join(__dirname, source), {
                babelrc: false,
                configFile: false,
                presets: [['@babel/preset-env', { targets: { node: 'current' } }], '@babel/preset-typescript']
            })
            const target = path.join(outDir, source.replace(/^src\//, '').replace(/\.ts$/, '.js'))
            fs.mkdirSync(path.dirname(target), { recursive: true })
            fs.writeFileSync(target, code)
        }
        // font.ts reads the character set of the Blinkenstar from this file.
        fs.copyFileSync(path.join(__dirname, 'src', 'font.json'), path.join(outDir, 'font.json'))

        const load = (name) => require(path.join(outDir, 'Services', 'webmcp', name))
        cachedModules = {
            pixelFrames: load('pixelFrames.js'),
            toolHandlers: load('toolHandlers.js'),
            toolDefinitions: load('toolDefinitions.js'),
            modelContext: load('modelContext.js'),
            textSanitizer: require(path.join(outDir, 'textSanitizer.js'))
        }
        return cachedModules
    } finally {
        fs.rmSync(outDir, { recursive: true, force: true })
    }
}

function frame(...bytes) {
    return bytes.length ? bytes : [0, 0, 0, 0, 0, 0, 0, 0]
}

function pixelAnimation(id, frames, extra = {}) {
    const data = frames.flat()
    return {
        id,
        type: 'pixel',
        name: id,
        text: '',
        speed: 13,
        delay: 0,
        repeat: 0,
        direction: 0,
        creationDate: 1,
        animation: { data: List(data), currentFrame: 0, frames: frames.length, length: frames.length },
        ...extra
    }
}

function textAnimation(id, text, extra = {}) {
    return {
        id,
        type: 'text',
        name: id,
        text,
        speed: 13,
        delay: 0,
        repeat: 0,
        direction: 0,
        creationDate: 1,
        animation: { data: List(frame()), currentFrame: 0, frames: 1, length: 1 },
        ...extra
    }
}

/** In-memory stand-in for the store-backed EditorPort. */
function createFakePort({ animations = [], uid = '', pathname = '/' } = {}) {
    let state = {
        uid,
        email: '',
        admin: false,
        animations: Map(animations.map((animation) => [animation.id, animation])),
        gallery: Map(),
        adminGallery: Map()
    }
    let counter = 0
    const calls = { navigate: [], transferOpened: 0, reorders: 0 }
    const setAnimations = (animationsMap) => {
        state = { ...state, animations: animationsMap }
    }

    const port = {
        pathname,
        transferAvailable: true,
        getState: () => state,
        getPathname: () => port.pathname,
        newAnimation: (type) => pixelAnimation(`new-${++counter}`, [frame()], { type, name: '' }),
        addAnimation: async (animation) => {
            setAnimations(state.animations.set(animation.id, animation))
            return animation
        },
        updateAnimation: async (animation) => {
            setAnimations(state.animations.set(animation.id, animation))
            return animation
        },
        removeAnimation: async (animationId) => {
            setAnimations(state.animations.remove(animationId))
        },
        reorderAnimations: (ordered) => {
            calls.reorders += 1
            let next = state.animations
            ordered.forEach((animation, sortOrder) => {
                next = next.set(animation.id, { ...animation, sortOrder })
            })
            setAnimations(next)
        },
        navigate: (target) => {
            calls.navigate.push(target)
            port.pathname = target
        },
        openTransferDialog: () => {
            calls.transferOpened += 1
            return port.transferAvailable
        }
    }

    return { port, calls }
}

function matchesType(type, value) {
    switch (type) {
        case 'integer':
            return Number.isInteger(value)
        case 'number':
            return typeof value === 'number' && Number.isFinite(value)
        case 'null':
            return value === null
        case 'array':
            return Array.isArray(value)
        case 'object':
            return value !== null && typeof value === 'object' && !Array.isArray(value)
        default:
            return typeof value === type
    }
}

/** Small JSON Schema subset; undeclared properties count as errors so schemas stay in step with results. */
function schemaErrors(schema, value, at = '$') {
    const types = schema.type ? [].concat(schema.type) : null
    if (types && !types.some((type) => matchesType(type, value))) {
        return [`${at}: expected ${types.join('|')}, got ${JSON.stringify(value)}`]
    }

    const errors = []
    if (schema.enum && !schema.enum.includes(value)) {
        errors.push(`${at}: ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`)
    }

    if (matchesType('object', value) && schema.properties) {
        for (const key of schema.required || []) {
            if (!(key in value)) {
                errors.push(`${at}.${key}: missing`)
            }
        }
        for (const [key, child] of Object.entries(value)) {
            if (!schema.properties[key]) {
                errors.push(`${at}.${key}: not declared in schema`)
            } else {
                errors.push(...schemaErrors(schema.properties[key], child, `${at}.${key}`))
            }
        }
    }

    if (Array.isArray(value)) {
        if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${at}: fewer than ${schema.minItems} items`)
        if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${at}: more than ${schema.maxItems} items`)
        if (schema.items) value.forEach((item, index) => errors.push(...schemaErrors(schema.items, item, `${at}[${index}]`)))
    }

    if (typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) {
        errors.push(`${at}: does not match ${schema.pattern}`)
    }

    return errors
}

module.exports = {
    createFakePort,
    frame,
    loadWebMcpModules,
    pixelAnimation,
    schemaErrors,
    textAnimation
}
