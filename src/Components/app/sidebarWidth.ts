// Sidebar width in CSS pixels. The drawer is anchored at x = 0, so a pointer's clientX equals the new width.
export const SIDEBAR_DEFAULT_WIDTH = 280
export const SIDEBAR_MIN_WIDTH = 220
export const SIDEBAR_MAX_WIDTH = 640
// Keep at least this much of the editor visible next to the open sidebar.
export const SIDEBAR_MIN_MAIN_WIDTH = 120
export const SIDEBAR_KEYBOARD_STEP = 16
export const SIDEBAR_WIDTH_STORAGE_KEY = 'webedit:sidebarWidth'

type WidthStorage = Pick<Storage, 'getItem' | 'setItem'>

export function getSidebarMaxWidth(viewportWidth: number): number {
    return Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.floor(viewportWidth - SIDEBAR_MIN_MAIN_WIDTH)))
}

export function clampSidebarWidth(width: number, viewportWidth: number): number {
    const maxWidth = getSidebarMaxWidth(viewportWidth)

    if (!Number.isFinite(width)) {
        return Math.min(SIDEBAR_DEFAULT_WIDTH, maxWidth)
    }

    return Math.round(Math.min(maxWidth, Math.max(SIDEBAR_MIN_WIDTH, width)))
}

export function loadSidebarWidth(storage: WidthStorage | null | undefined): number {
    try {
        const parsed = Number(storage?.getItem(SIDEBAR_WIDTH_STORAGE_KEY) ?? NaN)
        return Number.isFinite(parsed) && parsed > 0 ? parsed : SIDEBAR_DEFAULT_WIDTH
    } catch {
        return SIDEBAR_DEFAULT_WIDTH
    }
}

export function saveSidebarWidth(storage: WidthStorage | null | undefined, width: number): void {
    try {
        storage?.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(Math.round(width)))
    } catch {
        // Storage can be unavailable (private mode, quota); the width then only lasts for this visit.
    }
}
