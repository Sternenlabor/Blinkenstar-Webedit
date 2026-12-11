import type { Animation, State } from '../../Reducer'
import { MAX_ANIMATIONS } from '../../variables'
import { MAX_EDITOR_TEXT_LENGTH } from '../../textSanitizer'
import { moveAnimation } from '../../animationOrder'
import { MAX_ENTRY_FRAMES, MAX_ENTRY_PAYLOAD_BYTES, checkStorage, getStorageUsage, getTransferOverflow } from '../../storageCapacity'
import { getDisplayAnimations } from '../../Components/menu/menuLibrary'
import { getActiveView, getCurrentAnimationId as getRouteAnimationId } from '../../Components/app/routeState'
import { MAX_PIXEL_FRAMES, applyFrames, applySettings, describeAnimation, describeFrames, readName, readText } from './animationInput'

/** What the tools need from the running editor; the store-backed version lives in editorPort.ts. */
export type EditorPort = {
    getState: () => State
    getPathname: () => string
    newAnimation: (type: Animation['type']) => Animation
    addAnimation: (animation: Animation) => Promise<Animation>
    updateAnimation: (animation: Animation) => Promise<Animation>
    removeAnimation: (animationId: string) => Promise<void>
    reorderAnimations: (animations: Animation[]) => void
    navigate: (path: string) => void
    openTransferDialog: () => boolean
}

export type ToolInput = Record<string, unknown>
export type ToolResult = Record<string, unknown> & { ok: boolean }
export type ToolHandler = (input: ToolInput) => Promise<ToolResult>

const TRANSFER_INSTRUCTIONS = [
    'Turn on the Blinkenstar.',
    'Connect the audio cable between this device and the Blinkenstar.',
    'Turn the volume up to the maximum.',
    'Click "Transfer" in the open dialog. The page cannot start the audio transfer by itself.'
]

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error)
}

// Tool callbacks report failures in their result so agents see the reason instead of a generic DOMException.
function safely(handler: (input: ToolInput) => ToolResult | Promise<ToolResult>): ToolHandler {
    return async (input) => {
        try {
            return await handler(input || {})
        } catch (error) {
            return { ok: false, error: errorMessage(error), warnings: [] }
        }
    }
}

export function createToolHandlers(port: EditorPort): Record<string, ToolHandler> {
    const displayList = (state: State = port.getState()): Animation[] => getDisplayAnimations(state.animations, state.uid)

    // Mirrors Webedit: the route id, or the first stored animation on the start page.
    const currentAnimationId = (state: State = port.getState()): string | null => {
        const pathname = port.getPathname()
        const view = getActiveView(pathname)
        if (view !== 'webedit') {
            return null
        }

        const routeId = getRouteAnimationId(pathname, view)
        if (routeId) {
            return state.animations.has(routeId) ? routeId : null
        }

        const first = state.animations.first()
        return first ? first.id : null
    }

    const describe = (animation: Animation, fullText = false) => {
        const state = port.getState()
        return describeAnimation(animation, {
            position: displayList(state).findIndex((item) => item.id === animation.id),
            current: animation.id === currentAnimationId(state),
            fullText
        })
    }

    const findAnimation = (animationId: unknown): Animation => {
        if (typeof animationId !== 'string' || animationId === '') {
            throw new Error('animationId is required. Use list_animations to get valid ids.')
        }

        const animation = port.getState().animations.get(animationId)
        if (!animation) {
            throw new Error(`No animation with id "${animationId}". Use list_animations to get valid ids.`)
        }

        return animation
    }

    const ensureCapacity = () => {
        if (port.getState().animations.size >= MAX_ANIMATIONS) {
            throw new Error(`The library already holds the maximum of ${MAX_ANIMATIONS} animations.`)
        }
    }

    // Same memory check as the editor: the Blinkenstar silently drops whatever does not fit into its EEPROM.
    const ensureStorage = (animation: Animation) => {
        const check = checkStorage(port.getState().animations, animation)
        if (check.fits) {
            return
        }

        const kind = animation.type === 'text' ? 'text' : 'animation'
        if (check.tooLong) {
            throw new Error(
                `This ${kind} is too long: one entry may hold at most ${MAX_ENTRY_PAYLOAD_BYTES} bytes (${MAX_ENTRY_FRAMES} frames).`
            )
        }

        throw new Error(
            `Not enough memory on the Blinkenstar: this ${kind} needs ${check.requiredBytes} bytes, ` +
                `but only ${check.freeBytes} of ${check.totalBytes} bytes are free. ` +
                `It would fit with up to ${check.maxTextLength} characters or ${check.maxFrames} frames. ` +
                'Shorten it, or delete or shorten other animations first.'
        )
    }

    const create = async (animation: Animation, input: ToolInput, warnings: string[]): Promise<ToolResult> => {
        ensureStorage(animation)
        const saved = await port.addAnimation(animation)
        const opened = input.open !== false
        if (opened) {
            port.navigate(`/${saved.id}`)
        }

        return { ok: true, animation: describe(saved, true), opened, warnings }
    }

    return {
        listAnimations: safely(() => {
            const state = port.getState()
            const current = currentAnimationId(state)
            const animations = displayList(state).map((animation, position) =>
                describeAnimation(animation, { position, current: animation.id === current })
            )

            return {
                ok: true,
                view: getActiveView(port.getPathname()),
                currentAnimationId: current,
                loggedIn: Boolean(state.uid),
                count: animations.length,
                limits: { maxAnimations: MAX_ANIMATIONS, maxPixelFrames: MAX_PIXEL_FRAMES, maxTextLength: MAX_EDITOR_TEXT_LENGTH },
                storage: getStorageUsage(state.animations),
                animations
            }
        }),

        getAnimation: safely((input) => {
            const animationId = input.animationId === undefined || input.animationId === null ? currentAnimationId() : input.animationId
            if (!animationId) {
                throw new Error('No animation is open. Pass animationId from list_animations.')
            }

            const animation = findAnimation(animationId)
            const description: Record<string, unknown> = describe(animation, true)

            if (animation.type === 'pixel') {
                const { frames, hasMoreFrames } = describeFrames(animation, input.startFrame, input.frameCount)
                description.frames = frames
                description.hasMoreFrames = hasMoreFrames
            }

            return { ok: true, animation: description }
        }),

        openAnimation: safely((input) => {
            const animation = findAnimation(input.animationId)
            port.navigate(`/${animation.id}`)
            return { ok: true, animation: describe(animation) }
        }),

        createTextAnimation: safely(async (input) => {
            ensureCapacity()
            const warnings: string[] = []
            let animation: Animation = { ...port.newAnimation('text'), text: readText(input.text, warnings) }
            if (input.name !== undefined) {
                animation = { ...animation, name: readName(input.name, 'text', warnings) }
            }

            return create(applySettings(animation, input, warnings), input, warnings)
        }),

        createPixelAnimation: safely(async (input) => {
            ensureCapacity()
            const warnings: string[] = []
            let animation = applyFrames({ ...port.newAnimation('pixel') }, input.frames)
            if (input.name !== undefined) {
                animation = { ...animation, name: readName(input.name, 'pixel', warnings) }
            }

            return create(applySettings(animation, input, warnings), input, warnings)
        }),

        updateAnimation: safely(async (input) => {
            const original = findAnimation(input.animationId)
            const warnings: string[] = []
            const changed = ['name', 'text', 'frames', 'speed', 'delay', 'repeat', 'direction'].filter(
                (key) => input[key] !== undefined && input[key] !== null
            )

            if (changed.length === 0) {
                throw new Error('Pass at least one of name, text, frames, speed, delay, repeat or direction.')
            }

            let animation = original
            if (input.text !== undefined && input.text !== null) {
                if (animation.type !== 'text') {
                    throw new Error('text only applies to text animations. Use frames for pixel animations.')
                }
                animation = { ...animation, text: readText(input.text, warnings) }
            }
            if (input.frames !== undefined && input.frames !== null) {
                animation = applyFrames(animation, input.frames)
            }
            if (input.name !== undefined && input.name !== null) {
                animation = { ...animation, name: readName(input.name, animation.type, warnings) }
            }
            animation = applySettings(animation, input, warnings)
            ensureStorage(animation)

            const saved = await port.updateAnimation(animation)
            return { ok: true, animation: describe(saved, true), changed, warnings }
        }),

        moveAnimation: safely((input) => {
            const animation = findAnimation(input.animationId)
            const order = displayList()
            const fromIndex = order.findIndex((item) => item.id === animation.id)
            const position = input.position

            if (fromIndex === -1) {
                throw new Error('This animation is not shown in the library and cannot be moved.')
            }

            if (typeof position !== 'number' || !Number.isInteger(position) || position < 0 || position >= order.length) {
                throw new Error(`position must be an integer from 0 to ${order.length - 1}.`)
            }

            const nextOrder = moveAnimation(order, fromIndex, position)
            if (nextOrder !== order) {
                port.reorderAnimations(nextOrder)
            }

            return { ok: true, animationId: animation.id, position, order: nextOrder.map((item) => item.id) }
        }),

        deleteAnimation: safely(async (input) => {
            const animation = findAnimation(input.animationId)
            const wasOpen = animation.id === getRouteAnimationId(port.getPathname(), getActiveView(port.getPathname()))

            await port.removeAnimation(animation.id)
            if (wasOpen) {
                port.navigate('/')
            }

            return {
                ok: true,
                deletedAnimationId: animation.id,
                deletedName: animation.name || animation.text || '',
                remainingCount: port.getState().animations.size
            }
        }),

        prepareTransfer: safely(() => {
            const animationCount = port.getState().animations.size
            if (animationCount === 0) {
                throw new Error('The library is empty. Create an animation first.')
            }

            // The dialog blocks the transfer of a library that is too big, so tell the agent what has to go.
            const overflow = getTransferOverflow(port.getState().animations)
            if (overflow) {
                throw new Error(
                    `The library needs ${overflow.usedBytes} bytes, but the Blinkenstar holds only ${overflow.totalBytes}. ` +
                        `Entries from position ${overflow.firstDroppedPosition - 1} (0-based) on would be missing. ` +
                        `Free at least ${overflow.overBytes} bytes by deleting or shortening animations, then try again.`
                )
            }

            const dialogOpened = port.openTransferDialog()
            return {
                ok: dialogOpened,
                dialogOpened,
                userActionRequired: true,
                animationCount,
                instructions: TRANSFER_INSTRUCTIONS,
                ...(dialogOpened ? {} : { error: 'The transfer dialog is not available. Reload the editor and try again.' })
            }
        })
    }
}
