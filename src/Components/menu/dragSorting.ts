// Geometry for sorting the sidebar library by dragging. Kept free of React and the DOM so it can be unit tested.

export type DragSlot = {
    top: number
    bottom: number
}

// Rows closer than this to the top or bottom edge of the scrolling sidebar scroll it while dragging.
export const AUTO_SCROLL_EDGE = 48
export const AUTO_SCROLL_MAX_SPEED = 16

// The slots are the row positions measured when the drag starts. They stay put while the rows trade places, so the
// row under the pointer is always the target and the dragged row cannot flip back and forth between two places.
export function getDragSlotIndex(pointerY: number, slots: DragSlot[]): number {
    let index = 0

    for (let slot = 1; slot < slots.length; slot++) {
        if (pointerY >= slots[slot].top) {
            index = slot
        }
    }

    return index
}

// Pixels to scroll per animation frame: faster the closer the pointer gets to (or the further it goes past) an edge.
export function getAutoScrollDelta(
    pointerY: number,
    viewTop: number,
    viewBottom: number,
    edge: number = AUTO_SCROLL_EDGE,
    maxSpeed: number = AUTO_SCROLL_MAX_SPEED
): number {
    const zone = Math.min(edge, (viewBottom - viewTop) / 3)

    if (zone <= 0) {
        return 0
    }

    if (pointerY < viewTop + zone) {
        return -Math.ceil(maxSpeed * Math.min(1, (viewTop + zone - pointerY) / zone))
    }

    if (pointerY > viewBottom - zone) {
        return Math.ceil(maxSpeed * Math.min(1, (pointerY - (viewBottom - zone)) / zone))
    }

    return 0
}

export function hasOrderChanged(before: { id: string }[], after: { id: string }[]): boolean {
    return before.length !== after.length || before.some((item, index) => item.id !== after[index].id)
}
