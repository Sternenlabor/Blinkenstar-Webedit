import React, { useState, Node, useCallback } from 'react';
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import RemoveIcon from '@mui/icons-material/Remove'
import Frame from './Frame'
import AnimationPreview from './AnimationPreview'
import type { Animation } from 'Reducer'
import GalleryCardContent from './gallery/GalleryCardContent'
import useOnScreen from './gallery/useOnScreen'
import { shouldPlayGalleryEntry } from './gallery/galleryPlayback'
import { getFrameColumns } from '../utils'

const actionIcons = {
    add: <AddIcon />,
    remove: <RemoveIcon />
}

// Hover-only mode: entries waiting for the pointer are dimmed
const waitingStyle = { opacity: 0.5 }

type Props = {
    animation: Animation,
    size?: "thumb" | "gallery" | "small" | "mid" | "huge",
    offColor?: string,
    clickIcon?: "add" | "remove",
    clickLabel?: string,
    onClick?: ((animation: Animation) => unknown),
    // Play only while the pointer is over the entry, instead of all the time
    hoverOnly?: boolean,
    // Admins: removes the entry from the public gallery
    removeLabel?: string,
    onRemove?: ((animation: Animation) => unknown)
};

function GalleryItem(
    {
        animation,
        size = 'gallery',
        offColor = 'black',
        clickIcon = 'add',
        clickLabel = '',
        onClick,
        hoverOnly = false,
        removeLabel = '',
        onRemove
    }: Props
): Node {
    const [previewRef, onScreen] = useOnScreen<HTMLDivElement>()
    const [hovered, setHovered] = useState<boolean>(false)

    const enter = useCallback(() => setHovered(true), [])
    const leave = useCallback(() => setHovered(false), [])

    const handleClick = useCallback(() => {
        if (onClick) onClick(animation)
        // Hover-only mode: a copied entry stops until the pointer comes back
        setHovered(false)
    }, [onClick, animation])

    const playing = shouldPlayGalleryEntry(hoverOnly, hovered, onScreen)

    const frameCols = getFrameColumns(animation, animation.animation.currentFrame)

    return (
        <GalleryCardContent title={animation.name || ''}>
            <Box ref={previewRef} onMouseEnter={enter} onMouseLeave={leave}>
                {playing ? (
                    <AnimationPreview animation={animation} key={animation.id} size={size} offColor={offColor} onClick={handleClick} />
                ) : (
                    // Same-sized still frame, so the grid keeps its layout. In hover-only mode a tap starts it on touch screens.
                    <Frame
                        columns={frameCols}
                        size={size}
                        offColor={offColor}
                        onClick={hoverOnly ? enter : undefined}
                        style={hoverOnly ? waitingStyle : undefined}
                    />
                )}
            </Box>

            {onClick ? (
                <Button size="small" variant="outlined" color="primary" onClick={handleClick} sx={{ mt: 1.25, width: '100%' }} startIcon={actionIcons[clickIcon]}>
                    {clickLabel}
                </Button>
            ) : null}

            {onRemove ? (
                <Button size="small" variant="text" color="error" onClick={() => onRemove(animation)} sx={{ mt: 0.5, width: '100%' }} startIcon={<DeleteIcon />}>
                    {removeLabel}
                </Button>
            ) : null}
        </GalleryCardContent>
    )
}

export default React.memo<Props>(GalleryItem)
