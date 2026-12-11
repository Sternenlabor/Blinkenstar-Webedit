import React, { useState, useCallback, Node } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import ShareIcon from '@mui/icons-material/Share'
import { getFrameColumns } from '../utils'
import type { Animation } from 'Reducer'
import AnimationDownloadButton from './editor/AnimationDownloadButton'
import EditorPanel from './editor/EditorPanel'
import EditorSliderRow from './editor/EditorSliderRow'
import editorSpacing from './editor/editorSpacing'
import PixelEditorCanvas from './pixelEditor/PixelEditorCanvas'
import PixelEditorFrameControls from './pixelEditor/PixelEditorFrameControls'
import {
    copyFrame,
    deleteFrame,
    nextFrame,
    previousFrame,
    setAnimationDelay,
    setAnimationName,
    setAnimationRepeat,
    setAnimationSpeed
} from './pixelEditor/frameState'
import usePixelEditorDrawing from './pixelEditor/usePixelEditorDrawing'

type Props = {
    animation: Animation
    onUpdate: (animation: Animation) => unknown
    onShare: (animation: Animation) => unknown
    autoPlay?: boolean
}

export default function PixelEditor({ animation, onUpdate, onShare, autoPlay = false }: Props): Node {
    const { t } = useTranslation()
    const [playing, setPlaying] = useState<boolean>(autoPlay)
    const [playingFrame, setPlayingFrame] = useState<number>(0)
    const { cursor, mouseDown, mouseOver, mouseUp } = usePixelEditorDrawing(animation, onUpdate)

    const handleChange = useCallback(
        (prop: string, e) => {
            if (prop === 'name') {
                onUpdate(setAnimationName(animation, e.target.value))
            }
        },
        [animation, onUpdate]
    )

    const handleSpeedChange = useCallback(
        (_: any, value: number | number[]) => {
            onUpdate(setAnimationSpeed(animation, Array.isArray(value) ? value[0] : value))
        },
        [animation, onUpdate]
    )

    const handleDelayChange = useCallback(
        (_: any, value: number | number[]) => {
            onUpdate(setAnimationDelay(animation, Array.isArray(value) ? value[0] : value))
        },
        [animation, onUpdate]
    )

    const handleRepeatChange = useCallback(
        (_: any, value: number | number[]) => {
            onUpdate(setAnimationRepeat(animation, Array.isArray(value) ? value[0] : value))
        },
        [animation, onUpdate]
    )

    const handleTogglePlaying = useCallback(() => {
        // Playback always starts at the first frame; reset so the counter never shows the last run's frame.
        setPlayingFrame(0)
        setPlaying((current) => !current)
    }, [])

    const columns = getFrameColumns(animation, animation.animation.currentFrame)

    return (
        <EditorPanel>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1, mb: -1, flexWrap: 'wrap' }}>
                <Button size="small" variant="outlined" color="primary" onClick={() => onShare(animation)} startIcon={<ShareIcon />}>
                    {t('pixelEditor.share', 'Share')}
                </Button>
                <AnimationDownloadButton animation={animation} label={t('animation_file.download')} />
            </Box>

            <PixelEditorCanvas
                animation={animation}
                columns={columns}
                cursor={cursor}
                mouseDown={mouseDown}
                mouseOver={mouseOver}
                mouseUp={mouseUp}
                onFrameChange={setPlayingFrame}
                playing={playing}
            />

            <PixelEditorFrameControls
                animation={animation}
                onCopy={() => onUpdate(copyFrame(animation))}
                onDelete={() => onUpdate(deleteFrame(animation))}
                onNext={() => onUpdate(nextFrame(animation))}
                onPrevious={() => onUpdate(previousFrame(animation))}
                onTogglePlaying={handleTogglePlaying}
                playing={playing}
                playingFrame={playingFrame}
            />

            <TextField
                sx={editorSpacing.fieldSx}
                label={t('pixelEditor.name', 'Name')}
                value={animation.name}
                onChange={(e) => handleChange('name', e)}
                fullWidth
            />

            <EditorSliderRow
                label={t('textEditor.speed', 'Speed')}
                max={15}
                min={0}
                onChange={handleSpeedChange}
                step={1}
                value={animation.speed}
            />

            <EditorSliderRow
                label={t('textEditor.delay', 'Delay')}
                max={7.5}
                min={0}
                onChange={handleDelayChange}
                step={0.5}
                value={animation.delay}
            />

            <EditorSliderRow
                label={t('pixelEditor.repeat', 'Repeat')}
                max={15}
                min={0}
                onChange={handleRepeatChange}
                step={1}
                value={animation.repeat}
            />
        </EditorPanel>
    )
}
