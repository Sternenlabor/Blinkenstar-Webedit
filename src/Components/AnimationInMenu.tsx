import React, { Node } from 'react'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import ListItem from '@mui/material/ListItem'
import ListItemButton, { listItemButtonClasses } from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import DeleteForeverIcon from '@mui/icons-material/DeleteForever'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import AnimationPreview from './AnimationPreview'
import type { Animation } from 'Reducer'

// The action buttons are absolutely positioned over the row (MUI secondaryAction), so the row reserves
// their width on the right; otherwise the name runs underneath them.
const ACTION_BUTTON_SIZE = 34
const ACTIONS_RIGHT = 8
const NAME_GAP = 8
const ACTIONS_RESERVED_WIDTH = ACTIONS_RIGHT + 2 * ACTION_BUTTON_SIZE + NAME_GAP

const style = {
    preview: { display: 'flex', marginRight: 16 },
    // MUI sets padding-right: 48px on `.MuiListItem-root > .MuiListItemButton-root`, which beats an sx on the button itself.
    item: { [`& > .${listItemButtonClasses.root}`]: { paddingRight: `${ACTIONS_RESERVED_WIDTH}px` } },
    actions: { display: 'flex', alignItems: 'center', gap: 0 },
    actionButton: { width: ACTION_BUTTON_SIZE, height: ACTION_BUTTON_SIZE },
    dragHandle: { cursor: 'grab', touchAction: 'none', color: 'text.secondary' },
    dragging: { opacity: 0.72, backgroundColor: 'action.selected' }
}

type Props = {
    animation: Animation
    selected: boolean
    onRemove: (arg0: string) => void
    onClick?: () => void
    dragging?: boolean
    deleteLabel: string
    dragHandleLabel: string
    itemRef?: (element: HTMLLIElement | null) => void
    onDragPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void
    onDragPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => void
    onDragPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => void
    onDragPointerCancel: (event: React.PointerEvent<HTMLButtonElement>) => void
}

function AnimationInMenu({
    animation,
    selected,
    onRemove,
    onClick,
    dragging = false,
    deleteLabel,
    dragHandleLabel,
    itemRef,
    onDragPointerDown,
    onDragPointerMove,
    onDragPointerUp,
    onDragPointerCancel
}: Props): Node {
    const handleRemove = (e: React.MouseEvent) => {
        e.stopPropagation()
        onRemove(animation.id)
    }

    const name = animation.name || animation.text || ''

    return (
        <ListItem
            ref={itemRef}
            disablePadding
            sx={dragging ? { ...style.item, ...style.dragging } : style.item}
            slotProps={{ secondaryAction: { style: { right: ACTIONS_RIGHT } } }}
            secondaryAction={
                <Box sx={style.actions}>
                    <IconButton
                        size="small"
                        aria-label={dragHandleLabel}
                        onClick={(event) => event.stopPropagation()}
                        onPointerCancel={onDragPointerCancel}
                        onPointerDown={onDragPointerDown}
                        onPointerMove={onDragPointerMove}
                        onPointerUp={onDragPointerUp}
                        sx={{ ...style.actionButton, ...style.dragHandle }}
                    >
                        <DragIndicatorIcon />
                    </IconButton>
                    <IconButton
                        size="small"
                        aria-label={deleteLabel}
                        title={deleteLabel}
                        onClick={handleRemove}
                        onPointerDown={(event) => event.stopPropagation()}
                        sx={style.actionButton}
                    >
                        <DeleteForeverIcon />
                    </IconButton>
                </Box>
            }
        >
            <ListItemButton onClick={onClick} selected={selected} sx={{ py: 2 }}>
                <Box style={style.preview}>
                    <AnimationPreview animation={animation} size="thumb" offColor="black" />
                </Box>
                <ListItemText
                    primary={name || ' '}
                    slotProps={{ primary: { noWrap: true, title: name || undefined, sx: { lineHeight: 1.1 } } }}
                />
            </ListItemButton>
        </ListItem>
    )
}

export default AnimationInMenu
