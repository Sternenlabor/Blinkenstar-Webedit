import type { Animation } from 'Reducer'

function changedAt(animation: Animation): number {
    return animation.modifiedAt || (animation.creationDate || 0) * 1000
}

/** Users' animations matching the search (name, text or author address), most recently changed first. */
export function filterUserAnimations(animations: Animation[], query: string): Animation[] {
    const needle = query.trim().toLowerCase()
    const matches = needle
        ? animations.filter((animation) =>
              [animation.name, animation.text, animation.authorEmail].some((value) => (value || '').toLowerCase().includes(needle))
          )
        : animations

    return [...matches].sort((a, b) => changedAt(b) - changedAt(a))
}

/** Gallery entries by the id of the animation they were copied from. */
export function galleryEntriesByOriginal(gallery: Animation[]): Record<string, Animation> {
    return gallery.reduce<Record<string, Animation>>((entries, entry) => {
        if (entry.originalId && !entries[entry.originalId]) {
            entries[entry.originalId] = entry
        }
        return entries
    }, {})
}

/** Public gallery, newest entry first. */
export function sortGallery(gallery: Animation[]): Animation[] {
    return [...gallery].sort((a, b) => (b.creationDate || 0) - (a.creationDate || 0))
}
