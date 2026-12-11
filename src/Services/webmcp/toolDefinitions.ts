import type { ToolHandler } from './toolHandlers'
import { inputSchemas, outputSchemas } from './toolSchemas'

export type ToolAnnotations = {
    readOnlyHint?: boolean
    untrustedContentHint?: boolean
    consequentialHint?: boolean
}

export type BlinkenstarTool = {
    name: string
    title: string
    description: string
    inputSchema: object
    outputSchema: object
    annotations: ToolAnnotations
    execute: ToolHandler
}

// Every tool echoes user-authored names or texts, so all results are marked as untrusted content.
const readOnly: ToolAnnotations = { readOnlyHint: true, untrustedContentHint: true }
const editing: ToolAnnotations = { readOnlyHint: false, untrustedContentHint: true }

const MATRIX_NOTE = 'The Blinkenstar shows an 8×8 LED matrix.'

export function buildToolDefinitions(handlers: Record<string, ToolHandler>): BlinkenstarTool[] {
    return [
        {
            name: 'list_animations',
            title: 'List animations',
            description:
                'List the texts and pixel animations in the Blinkenstar library in transfer order, with the animation open in the editor. ' +
                'Long texts are shortened; use get_animation for full details. ' +
                'storage shows how much of the Blinkenstar memory the library uses; creating or growing an animation fails when it does not fit.',
            inputSchema: inputSchemas.listAnimations,
            outputSchema: outputSchemas.listAnimations,
            annotations: readOnly,
            execute: handlers.listAnimations
        },
        {
            name: 'get_animation',
            title: 'Get animation',
            description: `Return one animation with its settings and full text, or its frames as rows of "#" (on) and "." (off). ${MATRIX_NOTE}`,
            inputSchema: inputSchemas.getAnimation,
            outputSchema: outputSchemas.getAnimation,
            annotations: readOnly,
            execute: handlers.getAnimation
        },
        {
            name: 'open_animation',
            title: 'Open animation',
            description: 'Show an animation from the library in the editor.',
            inputSchema: inputSchemas.openAnimation,
            outputSchema: outputSchemas.openAnimation,
            annotations: editing,
            execute: handlers.openAnimation
        },
        {
            name: 'create_text_animation',
            title: 'Create scrolling text',
            description: `Add a scrolling text to the library and open it in the editor. ${MATRIX_NOTE} The result lists any characters that were adjusted.`,
            inputSchema: inputSchemas.createTextAnimation,
            outputSchema: outputSchemas.createAnimation,
            annotations: editing,
            execute: handlers.createTextAnimation
        },
        {
            name: 'create_pixel_animation',
            title: 'Create pixel animation',
            description: `Add a frame-by-frame pixel animation to the library and open it in the editor. ${MATRIX_NOTE} Each frame is 8 rows of 8 characters.`,
            inputSchema: inputSchemas.createPixelAnimation,
            outputSchema: outputSchemas.createAnimation,
            annotations: editing,
            execute: handlers.createPixelAnimation
        },
        {
            name: 'update_animation',
            title: 'Update animation',
            description:
                'Change the label, settings, text (text animations) or frames (pixel animations) of an animation. ' +
                'Only the given fields change; frames replace all existing frames.',
            inputSchema: inputSchemas.updateAnimation,
            outputSchema: outputSchemas.updateAnimation,
            annotations: editing,
            execute: handlers.updateAnimation
        },
        {
            name: 'move_animation',
            title: 'Move animation',
            description: 'Move an animation to a new position in the library. The Blinkenstar plays animations in this order.',
            inputSchema: inputSchemas.moveAnimation,
            outputSchema: outputSchemas.moveAnimation,
            annotations: editing,
            execute: handlers.moveAnimation
        },
        {
            name: 'delete_animation',
            title: 'Delete animation',
            description:
                'Permanently delete an animation from the library, including the server copy when the user is logged in. This cannot be undone.',
            inputSchema: inputSchemas.deleteAnimation,
            outputSchema: outputSchemas.deleteAnimation,
            annotations: { ...editing, consequentialHint: true },
            execute: handlers.deleteAnimation
        },
        {
            name: 'prepare_transfer',
            title: 'Prepare transfer to Blinkenstar',
            description:
                'Open the transfer dialog that sends all animations to the Blinkenstar as audio. ' +
                'The user must connect the device and click "Transfer"; this tool never starts the transfer.',
            inputSchema: inputSchemas.prepareTransfer,
            outputSchema: outputSchemas.prepareTransfer,
            annotations: editing,
            execute: handlers.prepareTransfer
        }
    ]
}
