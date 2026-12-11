import { specialCharacters } from '../../font'
import { MAX_EDITOR_TEXT_LENGTH } from '../../textSanitizer'
import { MAX_FRAMES_PER_RESPONSE, MAX_NAME_LENGTH, MAX_PIXEL_FRAMES, SETTING_LIMITS } from './animationInput'

// JSON Schemas for tool input and output. Outputs keep `ok` as the only required field because
// every tool returns `{ ok: false, error }` instead of throwing.

const string = { type: 'string' }
const boolean = { type: 'boolean' }
const integer = { type: 'integer' }
const number = { type: 'number' }
const warnings = { type: 'array', items: string, description: 'Notes about adjusted input, such as removed characters.' }

const animationId = { type: 'string', description: 'Animation id from list_animations.' }

const frameRows = {
    type: 'array',
    minItems: 8,
    maxItems: 8,
    description: 'One 8×8 frame as 8 rows from top to bottom. Each row has 8 characters: "#" = LED on, "." = LED off.',
    items: { type: 'string', pattern: '^[#.10 ]{8}$' }
}

const frames = {
    type: 'array',
    minItems: 1,
    maxItems: MAX_PIXEL_FRAMES,
    items: frameRows,
    description: 'All frames of the pixel animation in playback order.'
}

const settings = {
    speed: {
        type: 'integer',
        minimum: SETTING_LIMITS.speed.min,
        maximum: SETTING_LIMITS.speed.max,
        description: 'Scroll or animation speed from 0 (slowest) to 15 (fastest). New animations use 13.'
    },
    delay: {
        type: 'number',
        minimum: SETTING_LIMITS.delay.min,
        maximum: SETTING_LIMITS.delay.max,
        multipleOf: SETTING_LIMITS.delay.step,
        description: 'Pause in seconds between two runs, in 0.5 steps.'
    },
    repeat: {
        type: 'integer',
        minimum: SETTING_LIMITS.repeat.min,
        maximum: SETTING_LIMITS.repeat.max,
        description: 'Number of runs before the next animation starts; 0 repeats forever.'
    }
}

const direction = { type: 'integer', enum: [0, 1], description: '0 = default scrolling, 1 = right to left.' }
const name = { type: 'string', maxLength: MAX_NAME_LENGTH, description: 'Label shown in the library.' }
const text = {
    type: 'string',
    minLength: 1,
    maxLength: MAX_EDITOR_TEXT_LENGTH,
    description:
        `Text to scroll. Printable ASCII and these special characters are supported: ${specialCharacters.join(' ')}. ` +
        'Other letters with marks lose the mark (č → c), anything else is removed. ' +
        'Special characters need Blinkenstar firmware 1.3; older firmware gets an ASCII spelling (ü → ue).'
}
const open = { type: 'boolean', description: 'Open the new animation in the editor. Defaults to true.' }

const animationSummary = {
    type: 'object',
    properties: {
        id: string,
        name: string,
        type: { type: 'string', enum: ['text', 'pixel'] },
        position: { type: 'integer', description: 'Zero-based position in the library and transfer order.' },
        current: { type: 'boolean', description: 'Whether the editor shows this animation.' },
        speed: number,
        delay: number,
        repeat: number,
        direction: number,
        text: string,
        textTruncated: boolean,
        frameCount: integer
    },
    required: ['id', 'name', 'type', 'speed', 'delay', 'repeat']
}

const animationDetails = {
    ...animationSummary,
    properties: {
        ...animationSummary.properties,
        frames: {
            type: 'array',
            items: {
                type: 'object',
                properties: { index: integer, rows: { type: 'array', items: string, minItems: 8, maxItems: 8 } },
                required: ['index', 'rows']
            }
        },
        hasMoreFrames: boolean
    }
}

function output(properties: Record<string, unknown>) {
    return { type: 'object', properties: { ok: boolean, error: string, warnings, ...properties }, required: ['ok'] }
}

function input(properties: Record<string, unknown> = {}, required: string[] = []) {
    return { type: 'object', properties, ...(required.length ? { required } : {}) }
}

export const inputSchemas = {
    listAnimations: input(),
    getAnimation: input({
        animationId: { ...animationId, description: 'Animation id from list_animations. Defaults to the animation open in the editor.' },
        startFrame: { type: 'integer', minimum: 0, description: 'First frame to return for pixel animations. Defaults to 0.' },
        frameCount: {
            type: 'integer',
            minimum: 1,
            maximum: MAX_FRAMES_PER_RESPONSE,
            description: `Number of frames to return for pixel animations, at most ${MAX_FRAMES_PER_RESPONSE}. Defaults to 16.`
        }
    }),
    openAnimation: input({ animationId }, ['animationId']),
    createTextAnimation: input({ text, name, ...settings, direction, open }, ['text']),
    createPixelAnimation: input({ frames, name, ...settings, open }, ['frames']),
    updateAnimation: input(
        {
            animationId,
            name,
            text: { ...text, description: `${text.description} Text animations only.` },
            frames: { ...frames, description: 'Replaces all frames. Pixel animations only.' },
            ...settings,
            direction: { ...direction, description: `${direction.description} Text animations only.` }
        },
        ['animationId']
    ),
    moveAnimation: input(
        { animationId, position: { type: 'integer', minimum: 0, description: 'New zero-based position in the library.' } },
        ['animationId', 'position']
    ),
    deleteAnimation: input({ animationId }, ['animationId']),
    prepareTransfer: input()
}

export const outputSchemas = {
    listAnimations: output({
        view: { type: 'string', enum: ['webedit', 'gallery', 'admingallery', 'adminusers'] },
        currentAnimationId: { type: ['string', 'null'] },
        loggedIn: boolean,
        count: integer,
        limits: {
            type: 'object',
            properties: { maxAnimations: integer, maxPixelFrames: integer, maxTextLength: integer }
        },
        storage: {
            type: 'object',
            description:
                'Memory of the Blinkenstar in bytes. Every entry takes 4 header bytes plus its text or 8 bytes per frame, in 32-byte pages.',
            properties: { totalBytes: integer, usedBytes: integer, freeBytes: integer }
        },
        animations: { type: 'array', items: animationSummary }
    }),
    getAnimation: output({ animation: animationDetails }),
    openAnimation: output({ animation: animationSummary }),
    createAnimation: output({ animation: animationSummary, opened: boolean }),
    updateAnimation: output({ animation: animationSummary, changed: { type: 'array', items: string } }),
    moveAnimation: output({ animationId: string, position: integer, order: { type: 'array', items: string } }),
    deleteAnimation: output({ deletedAnimationId: string, deletedName: string, remainingCount: integer }),
    prepareTransfer: output({
        dialogOpened: boolean,
        userActionRequired: boolean,
        animationCount: integer,
        instructions: { type: 'array', items: string }
    })
}
