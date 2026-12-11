import type { BlinkenstarTool } from './toolDefinitions'

// Minimal view of the WebMCP API so the code also runs against older Chrome preview builds.
export type ModelContextLike = {
    registerTool: (tool: object, options?: { signal?: AbortSignal }) => Promise<void> | void
    waitForToolsUntil?: (promise: Promise<unknown>) => void
}

// Loosely typed on purpose: lib.dom has no modelContext members yet.
export type WebMcpRuntime = {
    document?: object
    navigator?: object
    isSecureContext?: boolean
}

type WithModelContext = { modelContext?: unknown; location?: { hostname?: string } }

function read(target: object | undefined): WithModelContext {
    return (target || {}) as WithModelContext
}

export type ResolvedModelContext = {
    context: ModelContextLike
    // navigator.modelContext (Chrome 149 and older previews) expects MCP content envelopes.
    legacy: boolean
}

export type RegistrationResult = {
    registered: string[]
    failed: Array<{ name: string; error: string }>
}

type PolyfillModule = { installWebMCP: () => void }

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']

function asModelContext(value: unknown): ModelContextLike | null {
    return value && typeof (value as ModelContextLike).registerTool === 'function' ? (value as ModelContextLike) : null
}

/** Prefers document.modelContext; navigator.modelContext was removed in Chrome 152. */
export function getNativeModelContext(runtime: WebMcpRuntime): ResolvedModelContext | null {
    const documentContext = asModelContext(read(runtime.document).modelContext)
    if (documentContext) {
        return { context: documentContext, legacy: false }
    }

    const navigatorContext = asModelContext(read(runtime.navigator).modelContext)
    return navigatorContext ? { context: navigatorContext, legacy: true } : null
}

export function isLocalDevelopmentHost(runtime: WebMcpRuntime): boolean {
    return Boolean(runtime.isSecureContext) && LOCAL_HOSTS.includes(read(runtime.document).location?.hostname || '')
}

/** Loads the W3C polyfill so tools can be inspected on localhost without native support. */
export async function loadPolyfillModelContext(
    runtime: WebMcpRuntime,
    importPolyfill: () => Promise<PolyfillModule> = () => import('@w3c/webmcp-polyfill')
): Promise<ResolvedModelContext | null> {
    const { installWebMCP } = await importPolyfill()
    installWebMCP()
    const context = asModelContext(read(runtime.document).modelContext)
    return context ? { context, legacy: false } : null
}

function parseInput(input: unknown): Record<string, unknown> {
    if (typeof input === 'string') {
        return input.trim() ? JSON.parse(input) : {}
    }

    return input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
}

/** Adapts a tool to the API generation: structured results for document.modelContext, text content for the legacy API. */
export function adaptTool(tool: BlinkenstarTool, legacy: boolean): object {
    const { outputSchema, execute, ...definition } = tool

    return {
        ...definition,
        ...(legacy ? {} : { outputSchema }),
        // Chrome 153+ passes { signal } as the second argument.
        execute: async (input: unknown, options?: { signal?: AbortSignal }) => {
            options?.signal?.throwIfAborted()
            const result = await execute(parseInput(input))
            return legacy ? { content: [{ type: 'text', text: JSON.stringify(result) }] } : result
        }
    }
}

function register(context: ModelContextLike, tool: object, signal?: AbortSignal): Promise<void> {
    try {
        // registerTool returns a promise since Chrome 151 and undefined before.
        return Promise.resolve(context.registerTool(tool, signal ? { signal } : undefined))
    } catch (error) {
        return Promise.reject(error)
    }
}

/** Registers all tools and tells browser agents to wait until every registration has settled. */
export function registerTools(
    { context, legacy }: ResolvedModelContext,
    tools: BlinkenstarTool[],
    signal?: AbortSignal
): Promise<RegistrationResult> {
    const settled = Promise.allSettled(tools.map((tool) => register(context, adaptTool(tool, legacy), signal)))

    // allSettled instead of all: one fast failure must not mark the remaining tools as ready.
    if (typeof context.waitForToolsUntil === 'function') {
        context.waitForToolsUntil(settled)
    }

    return settled.then((results) =>
        results.reduce<RegistrationResult>(
            (summary, result, index) => {
                if (result.status === 'fulfilled') {
                    summary.registered.push(tools[index].name)
                } else {
                    const reason = result.reason
                    summary.failed.push({ name: tools[index].name, error: reason instanceof Error ? reason.message : String(reason) })
                }
                return summary
            },
            { registered: [], failed: [] }
        )
    )
}

/**
 * Registers the tools on the native API right away (before DOMContentLoaded, so agents wait for them)
 * or, on localhost only, on the polyfill. Resolves to null when WebMCP is unavailable.
 */
export async function startModelContextTools(
    tools: BlinkenstarTool[],
    runtime: WebMcpRuntime,
    options: { signal?: AbortSignal; importPolyfill?: () => Promise<PolyfillModule> } = {}
): Promise<RegistrationResult | null> {
    const native = getNativeModelContext(runtime)
    if (native) {
        return registerTools(native, tools, options.signal)
    }

    if (!isLocalDevelopmentHost(runtime)) {
        return null
    }

    const polyfilled = await loadPolyfillModelContext(runtime, options.importPolyfill)
    return polyfilled ? registerTools(polyfilled, tools, options.signal) : null
}
