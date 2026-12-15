// Public gallery: entries play on their own by default. Visitors can switch to "hover only",
// which plays an entry just while the pointer is over it. The choice is kept in the browser.
export const GALLERY_HOVER_ONLY_STORAGE_KEY = 'webedit:galleryHoverOnly'

type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>

export function loadGalleryHoverOnly(storage: PreferenceStorage | null | undefined): boolean {
    try {
        return storage?.getItem(GALLERY_HOVER_ONLY_STORAGE_KEY) === '1'
    } catch {
        return false
    }
}

export function saveGalleryHoverOnly(storage: PreferenceStorage | null | undefined, hoverOnly: boolean): void {
    try {
        storage?.setItem(GALLERY_HOVER_ONLY_STORAGE_KEY, hoverOnly ? '1' : '0')
    } catch {
        // Storage can be unavailable (private mode, quota); the choice then only lasts for this visit.
    }
}

// Without hover-only mode every entry plays, but only while it is on screen (see useOnScreen).
export function shouldPlayGalleryEntry(hoverOnly: boolean, hovered: boolean, onScreen: boolean): boolean {
    return hoverOnly ? hovered : onScreen
}
