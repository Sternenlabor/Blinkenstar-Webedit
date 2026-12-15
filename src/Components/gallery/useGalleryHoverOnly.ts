import { useCallback, useState } from 'react'
import { loadGalleryHoverOnly, saveGalleryHoverOnly } from './galleryPlayback'

// The gallery's "play only on hover" switch, remembered across visits in this browser.
export default function useGalleryHoverOnly(): [boolean, (hoverOnly: boolean) => void] {
    const [hoverOnly, setHoverOnly] = useState<boolean>(() => loadGalleryHoverOnly(window.localStorage))

    const change = useCallback((next: boolean) => {
        setHoverOnly(next)
        saveGalleryHoverOnly(window.localStorage, next)
    }, [])

    return [hoverOnly, change]
}
