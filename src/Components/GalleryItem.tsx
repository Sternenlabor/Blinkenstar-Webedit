import React, { Node, useCallback } from 'react';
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
import { getFrameColumns } from '../utils'

const actionIcons = {
    add: <AddIcon />,
    remove: <RemoveIcon />
}

type Props = {
    animation: Animation,
    size?: "thumb" | "gallery" | "small" | "mid" | "huge",
    offColor?: string,
    clickIcon?: "add" | "remove",
    clickLabel?: string,
    onClick?: ((animation: Animation) => unknown),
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
        removeLabel = '',
        onRemove
    }: Props
): Node {
    const [previewRef, onScreen] = useOnScreen<HTMLDivElement>()

    const handleClick = useCallback(() => {
        if (onClick) onClick(animation)
    }, [onClick, animation])

    const frameCols = getFrameColumns(animation, animation.animation.currentFrame)

    return (
        <GalleryCardContent title={animation.name || ''}>
            <Box ref={previewRef}>
                {onScreen ? (
                    <AnimationPreview animation={animation} key={animation.id} size={size} offColor={offColor} onClick={handleClick} />
                ) : (
                    // Same-sized still frame, so the grid keeps its layout while the entry is off screen
                    <Frame columns={frameCols} size={size} offColor={offColor} />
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
