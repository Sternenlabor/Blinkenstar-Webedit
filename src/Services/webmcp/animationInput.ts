import type { Animation } from '../../Reducer'
import { MAX_ANIMATION_FRAMES } from '../../variables'
import { MAX_EDITOR_TEXT_LENGTH, isSupportedCharacter, sanitizeAnimationText, transliterateUmlauts } from '../../textSanitizer'
import { frameDataToRows, framesToColumnData } from './pixelFrames'

// The pixel editor stops adding frames one below MAX_ANIMATION_FRAMES.
export const MAX_PIXEL_FRAMES = MAX_ANIMATION_FRAMES - 1
export const MAX_NAME_LENGTH = 200
export const LIST_TEXT_PREVIEW_LENGTH = 60
export const MAX_FRAMES_PER_RESPONSE = 32

type SettingName = 'speed' | 'delay' | 'repeat'

// Same ranges as the editor sliders; the modem packs each value into 4 bits.
export const SETTING_LIMITS: Record<SettingName, { min: number; max: number; step: number }> = {
    speed: { min: 0, max: 15, step: 1 },
    delay: { min: 0, max: 7.5, step: 0.5 },
    repeat: { min: 0, max: 15, step: 1 }
}

export type AnimationDescription = {
    id: string
    name: string
    type: Animation['type']
    position?: number
    current?: boolean
    speed: number
    delay: number
    repeat: number
    direction?: number
    text?: string
    textTruncated?: boolean
    frameCount?: number
}

function readNumber(value: unknown): number {
    if (typeof value === 'number') {
        return value
    }

    if (typeof value === 'string' && value.trim() !== '') {
        return Number(value)
    }

    return Number.NaN
}

function readSetting(input: Record<string, unknown>, name: SettingName, warnings: string[]): number | undefined {
    if (input[name] === undefined || input[name] === null) {
        return undefined
    }

    const { min, max, step } = SETTING_LIMITS[name]
    const value = readNumber(input[name])

    if (!Number.isFinite(value) || value < min || value > max) {
        throw new Error(`${name} must be a number from ${min} to ${max}.`)
    }

    const rounded = Math.round(value / step) * step
    if (rounded !== value) {
        warnings.push(`${name} was rounded to ${rounded}.`)
    }

    return rounded
}

function readDirection(animation: Animation, value: unknown): 0 | 1 | undefined {
    if (value === undefined || value === null) {
        return undefined
    }

    if (animation.type !== 'text') {
        throw new Error('direction only applies to text animations.')
    }

    if (value !== 0 && value !== 1) {
        throw new Error('direction must be 0 (default scrolling) or 1 (right to left).')
    }

    return value
}

/** Applies speed, delay, repeat and (for texts) direction from tool input. */
export function applySettings(animation: Animation, input: Record<string, unknown>, warnings: string[]): Animation {
    const speed = readSetting(input, 'speed', warnings)
    const delay = readSetting(input, 'delay', warnings)
    const repeat = readSetting(input, 'repeat', warnings)
    const direction = readDirection(animation, input.direction)

    return {
        ...animation,
        ...(speed === undefined ? {} : { speed }),
        ...(delay === undefined ? {} : { delay }),
        ...(repeat === undefined ? {} : { repeat }),
        ...(direction === undefined ? {} : { direction })
    }
}

function describeTextChanges(original: string, sanitized: string, label: string): string[] {
    const notes: string[] = []
    const transliterated = transliterateUmlauts(original)
    const removed = Array.from(new Set(transliterated.split('').filter((character) => !isSupportedCharacter(character))))

    if (transliterated !== original) {
        notes.push(`${label}: umlauts and ß were transliterated (for example ä → ae).`)
    }

    if (removed.length > 0) {
        notes.push(`${label}: removed characters the Blinkenstar font cannot display: ${removed.slice(0, 20).join(' ')}`)
    }

    if (
        sanitized.length === MAX_EDITOR_TEXT_LENGTH &&
        transliterated.split('').filter(isSupportedCharacter).length > MAX_EDITOR_TEXT_LENGTH
    ) {
        notes.push(`${label}: shortened to ${MAX_EDITOR_TEXT_LENGTH} characters.`)
    }

    return notes
}

/** Returns the scrolling text after the editor's character rules. */
export function readText(value: unknown, warnings: string[]): string {
    if (typeof value !== 'string') {
        throw new Error('text must be a string.')
    }

    const sanitized = sanitizeAnimationText(value)
    if (sanitized.trim() === '') {
        throw new Error('text contains no characters the Blinkenstar font can display.')
    }

    warnings.push(...describeTextChanges(value, sanitized, 'text'))
    return sanitized
}

/** Returns the label; text animation labels follow the same character rules as the text editor. */
export function readName(value: unknown, type: Animation['type'], warnings: string[]): string {
    if (typeof value !== 'string') {
        throw new Error('name must be a string.')
    }

    if (type === 'text') {
        const sanitized = sanitizeAnimationText(value)
        warnings.push(...describeTextChanges(value, sanitized, 'name'))
        return sanitized
    }

    if (value.length > MAX_NAME_LENGTH) {
        warnings.push(`name: shortened to ${MAX_NAME_LENGTH} characters.`)
    }

    return value.substring(0, MAX_NAME_LENGTH)
}

/** Replaces all frames of a pixel animation and keeps the editor's current frame in range. */
export function applyFrames(animation: Animation, frames: unknown): Animation {
    if (animation.type !== 'pixel') {
        throw new Error('frames only apply to pixel animations.')
    }

    const data = framesToColumnData(frames, MAX_PIXEL_FRAMES)
    const frameCount = data.size / 8

    return {
        ...animation,
        animation: {
            ...animation.animation,
            data,
            frames: frameCount,
            length: frameCount,
            currentFrame: Math.min(animation.animation.currentFrame || 0, frameCount - 1)
        }
    }
}

function finiteOr(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

type DescribeOptions = {
    position?: number
    current?: boolean
    fullText?: boolean
}

/** Builds the compact, JSON-safe animation summary returned by the tools. */
export function describeAnimation(
    animation: Animation,
    { position, current, fullText = false }: DescribeOptions = {}
): AnimationDescription {
    const description: AnimationDescription = {
        id: animation.id,
        name: animation.name || '',
        type: animation.type,
        speed: finiteOr(animation.speed, 13),
        delay: finiteOr(animation.delay, 0),
        repeat: finiteOr(animation.repeat, 0)
    }

    if (position !== undefined && position >= 0) {
        description.position = position
    }

    if (current !== undefined) {
        description.current = current
    }

    if (animation.type === 'text') {
        const text = animation.text || ''
        const truncated = !fullText && text.length > LIST_TEXT_PREVIEW_LENGTH
        description.text = truncated ? `${text.substring(0, LIST_TEXT_PREVIEW_LENGTH)}…` : text
        description.direction = finiteOr(animation.direction, 0)
        if (truncated) {
            description.textTruncated = true
        }
    } else {
        description.frameCount = finiteOr(animation.animation?.frames, 0)
    }

    return description
}

function readFrameIndex(value: unknown, name: string, fallback: number, min: number, max: number): number {
    if (value === undefined || value === null) {
        return fallback
    }

    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
        throw new Error(`${name} must be an integer from ${min} to ${max}.`)
    }

    return value
}

/** Returns a page of frames as row strings. */
export function describeFrames(animation: Animation, startFrameInput: unknown, frameCountInput: unknown) {
    const total = finiteOr(animation.animation?.frames, 0)
    if (total < 1) {
        return { frames: [], hasMoreFrames: false }
    }

    const startFrame = readFrameIndex(startFrameInput, 'startFrame', 0, 0, total - 1)
    const frameCount = readFrameIndex(frameCountInput, 'frameCount', 16, 1, MAX_FRAMES_PER_RESPONSE)
    const end = Math.min(total, startFrame + frameCount)
    const frames = []

    for (let index = startFrame; index < end; index++) {
        frames.push({ index, rows: frameDataToRows(animation.animation.data, index) })
    }

    return { frames, hasMoreFrames: end < total }
}
