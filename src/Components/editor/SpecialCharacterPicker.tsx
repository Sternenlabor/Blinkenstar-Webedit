import React, { Node, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Collapse from '@mui/material/Collapse'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { specialCharacters } from '../../font'

type Props = {
    label: string
    onPick: (character: string) => unknown
}

const characterSx = {
    width: 30,
    height: 30,
    borderRadius: 1,
    border: 1,
    borderColor: 'divider',
    fontSize: 16,
    lineHeight: 1,
    '&:hover': { bgcolor: 'action.hover' },
    '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.main' }
}

/**
 * The characters of the Blinkenstar font that are not on every keyboard, one button each. The list comes
 * from font.json, so a character the firmware learns shows up here without further work.
 */
export default function SpecialCharacterPicker({ label, onPick }: Props): Node {
    const [open, setOpen] = useState<boolean>(false)

    return (
        <Box sx={{ mb: 1 }}>
            <Button
                size="small"
                color="inherit"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                sx={{ textTransform: 'none', ml: -0.5 }}
            >
                {label}
            </Button>
            <Collapse in={open} unmountOnExit>
                <Box role="group" aria-label={label} sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5, maxWidth: 420 }}>
                    {specialCharacters.map((character) => (
                        <ButtonBase
                            key={character}
                            sx={characterSx}
                            // Keeps the focus, and with it the cursor, in the text field.
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => onPick(character)}
                        >
                            {character}
                        </ButtonBase>
                    ))}
                </Box>
            </Collapse>
        </Box>
    )
}
