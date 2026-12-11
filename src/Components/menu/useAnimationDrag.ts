import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { Animation } from 'Reducer'
import { moveAnimation } from '../../animationOrder'
import { getAutoScrollDelta, getDragSlotIndex, hasOrderChanged } from './dragSorting'
import type { DragSlot } from './dragSorting'

type DragState = {
    id: string
    startOrder: Animation[]
    order: Animation[]
    // Row positions relative to the top of the list, so scrolling the sidebar during the drag does not shift them.
    slots: DragSlot[]
    scroller: HTMLElement | null
    clientY: number
    frame: number | null
    onMove: (event: PointerEvent) => void
    onEnd: (event: PointerEvent) => void
}

function findScrollContainer(element: HTMLElement | null): HTMLElement | null {
    for (let node = element?.parentElement; node; node = node.parentElement) {
        const { overflowY } = window.getComputedStyle(node)
        if (overflowY === 'auto' || overflowY === 'scroll') {
            return node
        }
    }

    return null
}

// Sorting the library by dragging a row's handle. Moving the rows makes React move their DOM nodes, which drops the
// pointer capture of the handle, so the drag listens on the window instead of on the handle until the pointer is let go.
export default function useAnimationDrag(animations: Animation[], onReorder: (order: Animation[]) => void) {
    const listRef = useRef<HTMLUListElement | null>(null)
    const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map())
    const dragRef = useRef<DragState | null>(null)
    const onReorderRef = useRef(onReorder)
    const [draggingId, setDraggingId] = useState<string | null>(null)
    const [dragOrder, setDragOrder] = useState<Animation[] | null>(null)

    onReorderRef.current = onReorder

    const setItemRef = useCallback((animationId: string, element: HTMLLIElement | null) => {
        if (element) {
            itemRefs.current.set(animationId, element)
        } else {
            itemRefs.current.delete(animationId)
        }
    }, [])

    const updateTarget = useCallback(() => {
        const drag = dragRef.current
        const list = listRef.current

        if (!drag || !list) {
            return
        }

        const toIndex = getDragSlotIndex(drag.clientY - list.getBoundingClientRect().top, drag.slots)
        const fromIndex = drag.order.findIndex((animation) => animation.id === drag.id)

        if (fromIndex === -1 || fromIndex === toIndex) {
            return
        }

        drag.order = moveAnimation(drag.order, fromIndex, toIndex)
        setDragOrder(drag.order)
    }, [])

    const autoScroll = useCallback(() => {
        const drag = dragRef.current

        if (!drag) {
            return
        }

        drag.frame = null

        if (!drag.scroller) {
            return
        }

        const view = drag.scroller.getBoundingClientRect()
        const delta = getAutoScrollDelta(drag.clientY, view.top, view.bottom)
        const scrollTop = drag.scroller.scrollTop

        if (delta === 0) {
            return
        }

        drag.scroller.scrollTop = scrollTop + delta

        // Stop at the end of the list; the next pointer move starts scrolling again if needed.
        if (drag.scroller.scrollTop !== scrollTop) {
            updateTarget()
            drag.frame = window.requestAnimationFrame(autoScroll)
        }
    }, [updateTarget])

    const stopDrag = useCallback((commit: boolean) => {
        const drag = dragRef.current

        if (!drag) {
            return
        }

        dragRef.current = null

        if (drag.frame !== null) {
            window.cancelAnimationFrame(drag.frame)
        }

        window.removeEventListener('pointermove', drag.onMove)
        window.removeEventListener('pointerup', drag.onEnd)
        window.removeEventListener('pointercancel', drag.onEnd)
        setDraggingId(null)
        setDragOrder(null)

        if (commit && hasOrderChanged(drag.startOrder, drag.order)) {
            onReorderRef.current(drag.order)
        }
    }, [])

    const startDrag = useCallback(
        (animationId: string, event: React.PointerEvent<HTMLElement>) => {
            if (dragRef.current || (event.pointerType === 'mouse' && event.button !== 0) || !listRef.current) {
                return
            }

            const listTop = listRef.current.getBoundingClientRect().top
            const slots: DragSlot[] = []

            for (const animation of animations) {
                const element = itemRefs.current.get(animation.id)

                if (!element) {
                    return
                }

                const rect = element.getBoundingClientRect()
                slots.push({ top: rect.top - listTop, bottom: rect.bottom - listTop })
            }

            event.preventDefault()
            event.stopPropagation()

            const pointerId = event.pointerId
            const onMove = (moveEvent: PointerEvent) => {
                const drag = dragRef.current

                if (!drag || moveEvent.pointerId !== pointerId) {
                    return
                }

                // The button was released where no pointerup reached the page, e.g. after switching windows mid-drag.
                if (moveEvent.pointerType === 'mouse' && moveEvent.buttons === 0) {
                    stopDrag(true)
                    return
                }

                moveEvent.preventDefault()
                drag.clientY = moveEvent.clientY
                updateTarget()

                if (drag.frame === null) {
                    drag.frame = window.requestAnimationFrame(autoScroll)
                }
            }
            const onEnd = (endEvent: PointerEvent) => {
                if (endEvent.pointerId === pointerId) {
                    stopDrag(true)
                }
            }

            dragRef.current = {
                id: animationId,
                startOrder: animations,
                order: animations,
                slots,
                scroller: findScrollContainer(listRef.current),
                clientY: event.clientY,
                frame: null,
                onMove,
                onEnd
            }

            window.addEventListener('pointermove', onMove)
            window.addEventListener('pointerup', onEnd)
            window.addEventListener('pointercancel', onEnd)
            setDragOrder(animations)
            setDraggingId(animationId)
        },
        [animations, autoScroll, stopDrag, updateTarget]
    )

    useEffect(() => () => stopDrag(false), [stopDrag])

    return { listRef, setItemRef, startDrag, draggingId, dragOrder }
}
