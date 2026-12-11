import { createStoreEditorPort } from './editorPort'
import type { EditorStore } from './editorPort'
import { createToolHandlers } from './toolHandlers'
import { buildToolDefinitions } from './toolDefinitions'
import { startModelContextTools } from './modelContext'
import type { RegistrationResult } from './modelContext'

/**
 * Exposes the editor to browser agents through WebMCP. Call it while the bundle executes, before
 * DOMContentLoaded, so waitForToolsUntil() is in place when agents first read the page's tools.
 */
export function startWebMcp(store: EditorStore): Promise<RegistrationResult | null> {
    const tools = buildToolDefinitions(createToolHandlers(createStoreEditorPort(store)))

    return startModelContextTools(tools, window)
        .then((result) => {
            if (result && result.failed.length > 0) {
                console.info('WebMCP: some tools could not be registered', result.failed)
            }
            return result
        })
        .catch((error) => {
            console.info('WebMCP is not available:', error)
            return null
        })
}
