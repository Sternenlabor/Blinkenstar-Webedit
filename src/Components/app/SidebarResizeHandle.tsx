import React, { useEffect, useRef, useState, Node } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import { SIDEBAR_KEYBOARD_STEP } from './sidebarWidth'

type Props = {
    width: number
    minWidth: number
    maxWidth: number
    onResize: (width: number) => void
    onResizeEnd: (width: number) => void
    onReset: () => void
}

// The hit area straddles the drawer's right edge; the visible line and grip are centred on that edge.
const HIT_WIDTH = 12
const LINE_WIDTH = 4
const GRIP_HEIGHT = 48

const activeColors = { '&::before': { bgcolor: 'primary.main' }, '& > span': { bgcolor: 'primary.main' } }

const styles = {
    handle: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        right: -HIT_WIDTH / 2,
        width: HIT_WIDTH,
        zIndex: 1,
        cursor: 'col-resize',
        touchAction: 'none',
        outline: 'none',
        '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: (HIT_WIDTH - LINE_WIDTH) / 2,
            width: LINE_WIDTH,
            bgcolor: 'grey.300',
            transition: 'background-color 150ms'
        },
        '&:hover, &:focus-visible, &[data-dragging="true"]': activeColors
    },
    // Grip with a column of dots, the usual "you can drag this" marker.
    grip: {
        position: 'absolute',
        top: '50%',
        left: 0,
        width: HIT_WIDTH,
        height: GRIP_HEIGHT,
        mt: `${-GRIP_HEIGHT / 2}px`,
        borderRadius: `${HIT_WIDTH / 2}px`,
        bgcolor: 'grey.500',
        transition: 'background-color 150ms',
        pointerEvents: 'none',
        '&::after': {
            content: '""',
            position: 'absolute',
            inset: '10px 0',
            backgroundImage: 'radial-gradient(circle, #fff 1.5px, transparent 2px)',
            backgroundSize: `${HIT_WIDTH}px 7px`,
            backgroundPosition: 'center',
            backgroundRepeat: 'repeat-y'
        }
    }
}

export default function SidebarResizeHandle({ width, minWidth, maxWidth, onResize, onResizeEnd, onReset }: Props): Node {
    const { t } = useTranslation()
    const [dragging, setDragging] = useState(false)
    const draggingRef = useRef(false)
    const grabOffsetRef = useRef(0)
    const lastWidthRef = useRef(width)

    // While dragging, keep the resize cursor and suppress text selection even when the pointer leaves the handle.
    useEffect(() => {
        if (!dragging) {
            return
        }

        const { cursor, userSelect } = document.body.style
        document.body.style.cursor = 'col-resize'
        document.body.style.userSelect = 'none'

        return () => {
            document.body.style.cursor = cursor
            document.body.style.userSelect = userSelect
        }
    }, [dragging])

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === 'mouse' && event.button !== 0) {
            return
        }

        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        // Keep the grabbed point under the pointer instead of snapping the edge to it.
        grabOffsetRef.current = width - event.clientX
        lastWidthRef.current = width
        draggingRef.current = true
        setDragging(true)
    }

    const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!draggingRef.current) {
            return
        }

        const nextWidth = event.clientX + grabOffsetRef.current
        lastWidthRef.current = nextWidth
        onResize(nextWidth)
    }

    const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!draggingRef.current) {
            return
        }

        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
        }

        draggingRef.current = false
        setDragging(false)
        onResizeEnd(lastWidthRef.current)
    }

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const nextWidth = {
            ArrowLeft: width - SIDEBAR_KEYBOARD_STEP,
            ArrowRight: width + SIDEBAR_KEYBOARD_STEP,
            Home: minWidth,
            End: maxWidth
        }[event.key]

        if (nextWidth === undefined) {
            return
        }

        event.preventDefault()
        onResizeEnd(nextWidth)
    }

    return (
        <Box
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label={t('menu.resize_sidebar')}
            aria-valuemin={minWidth}
            aria-valuemax={maxWidth}
            aria-valuenow={width}
            title={t('menu.resize_sidebar_hint')}
            data-dragging={dragging ? 'true' : undefined}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onDoubleClick={onReset}
            onKeyDown={handleKeyDown}
            sx={styles.handle}
        >
            <Box component="span" sx={styles.grip} />
        </Box>
    )
}
