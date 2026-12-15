import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

// Gallery previews play on their own, but only while they are on screen:
// a long gallery would otherwise re-render every entry several times per second.
export default function useOnScreen<T extends Element>(): [RefObject<T | null>, boolean] {
    const ref = useRef<T | null>(null)
    const [onScreen, setOnScreen] = useState<boolean>(false)

    useEffect(() => {
        const element = ref.current
        if (!element) {
            return undefined
        }

        if (typeof IntersectionObserver === 'undefined') {
            setOnScreen(true)
            return undefined
        }

        const observer = new IntersectionObserver((entries) => {
            const latest = entries[entries.length - 1]
            if (latest) {
                setOnScreen(latest.isIntersecting)
            }
        })
        observer.observe(element)

        return () => observer.disconnect()
    }, [])

    return [ref, onScreen]
}
