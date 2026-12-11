import { useCallback, useEffect, useState } from 'react'
import {
    SIDEBAR_DEFAULT_WIDTH,
    SIDEBAR_MIN_WIDTH,
    clampSidebarWidth,
    getSidebarMaxWidth,
    loadSidebarWidth,
    saveSidebarWidth
} from './sidebarWidth'

export type SidebarWidthState = {
    width: number
    minWidth: number
    maxWidth: number
    resize: (width: number) => void
    commit: (width: number) => void
    reset: () => void
}

// Keeps the user's preferred width separately from the rendered one, so shrinking the window
// temporarily narrows the sidebar without overwriting the stored preference.
export default function useSidebarWidth(): SidebarWidthState {
    const [preferredWidth, setPreferredWidth] = useState<number>(() => loadSidebarWidth(window.localStorage))
    const [viewportWidth, setViewportWidth] = useState<number>(() => window.innerWidth)

    useEffect(() => {
        const handleResize = () => setViewportWidth(window.innerWidth)
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    const resize = useCallback((width: number) => {
        setPreferredWidth(clampSidebarWidth(width, window.innerWidth))
    }, [])

    const commit = useCallback((width: number) => {
        const clamped = clampSidebarWidth(width, window.innerWidth)
        setPreferredWidth(clamped)
        saveSidebarWidth(window.localStorage, clamped)
    }, [])

    const reset = useCallback(() => commit(SIDEBAR_DEFAULT_WIDTH), [commit])

    return {
        width: clampSidebarWidth(preferredWidth, viewportWidth),
        minWidth: SIDEBAR_MIN_WIDTH,
        maxWidth: getSidebarMaxWidth(viewportWidth),
        resize,
        commit,
        reset
    }
}
