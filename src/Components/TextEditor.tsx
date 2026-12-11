import React, { useState, useCallback, useLayoutEffect, useRef, Node, ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Divider from '@mui/material/Divider'
import TextField from '@mui/material/TextField'
import Switch from '@mui/material/Switch'
import Button from '@mui/material/Button'
import ShareIcon from '@mui/icons-material/Share'
import { Typography } from '@mui/material'
import type { Animation } from 'Reducer'
import AnimationPreview from './AnimationPreview'
import AnimationDownloadButton from './editor/AnimationDownloadButton'
import EditorPanel from './editor/EditorPanel'
import EditorSliderRow from './editor/EditorSliderRow'
import SpecialCharacterPicker from './editor/SpecialCharacterPicker'
import editorSpacing from './editor/editorSpacing'
import { hasSpecialCharacters, toFallbackText } from '../font'
import { sanitizeAnimationText } from '../textSanitizer'

// Longest ASCII spelling shown in the hint below the text field.
const FALLBACK_PREVIEW_LENGTH = 60

const style = {
    sliderLabel: {
        flex: '1 1 25%',
        marginRight: 10
    }
}

type Props = {
    animation: Animation
    onUpdate: (animation: Animation) => unknown
    onShare: (animation: Animation) => unknown
}

export default function TextEditor({ animation, onUpdate, onShare }: Props): Node {
    const { t } = useTranslation()
    const [livePreview, setLivePreview] = useState<boolean>(true)

    const textInput = useRef<HTMLInputElement | null>(null)
    // Where the cursor belongs once the text was rewritten: after a character from the picker, or after typed
    // characters that the font spells differently.
    const pendingCursor = useRef<number | null>(null)

    // React puts the cursor at the end when it writes a value into the field that differs from what was typed.
    const restoreCursor = useCallback(() => {
        const input = textInput.current
        if (pendingCursor.current === null || !input) {
            return
        }
        const position = Math.min(pendingCursor.current, input.value.length)
        pendingCursor.current = null
        input.focus()
        input.setSelectionRange(position, position)
    }, [])

    const handleChange = useCallback(
        (prop: string, e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            const value = e.target.value
            const sanitized = sanitizeAnimationText(value)
            if (prop === 'text' && sanitized !== value && e.target.selectionStart != null) {
                // What stands in front of the cursor decides where it is in the rewritten text.
                pendingCursor.current = sanitizeAnimationText(value.slice(0, e.target.selectionStart)).length
                // A dropped character leaves the text as it was, so nothing renders again: restore it here.
                requestAnimationFrame(restoreCursor)
            }
            onUpdate({ ...animation, [prop]: sanitized })
        },
        [animation, onUpdate, restoreCursor]
    )

    const handlePick = useCallback(
        (character: string) => {
            const input = textInput.current
            const current = animation.text || ''
            // Without a cursor in the field the character goes to the end.
            const start = input && input.selectionStart != null ? input.selectionStart : current.length
            const end = input && input.selectionEnd != null ? input.selectionEnd : start
            pendingCursor.current = start + character.length
            onUpdate({ ...animation, text: sanitizeAnimationText(current.slice(0, start) + character + current.slice(end)) })
        },
        [animation, onUpdate]
    )

    // Before the browser paints the rewritten text, so the cursor is never seen at the end.
    useLayoutEffect(restoreCursor, [animation.text, restoreCursor])

    const text = animation.text || ''
    const fallback = hasSpecialCharacters(text) ? toFallbackText(text) : null

    const handleSpeedChange = useCallback(
        (_: any, value: number | number[]) => {
            const v = Array.isArray(value) ? value[0] : value
            onUpdate({ ...animation, speed: v })
        },
        [animation, onUpdate]
    )

    const handleDelayChange = useCallback(
        (_: any, value: number | number[]) => {
            const v = Array.isArray(value) ? value[0] : value
            onUpdate({ ...animation, delay: v })
        },
        [animation, onUpdate]
    )

    const handleRepeatChange = useCallback(
        (_: any, value: number | number[]) => {
            const v = Array.isArray(value) ? value[0] : value
            onUpdate({ ...animation, repeat: v })
        },
        [animation, onUpdate]
    )

    const handleDirectionChange = useCallback(
        (_: any, checked: boolean) => {
            onUpdate({ ...animation, direction: checked ? 1 : 0 })
        },
        [animation, onUpdate]
    )

    const handlePreviewChange = useCallback((_: any, checked: boolean) => {
        setLivePreview(checked)
    }, [])

    return (
        <EditorPanel>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1, mb: -1, flexWrap: 'wrap' }}>
                <Button size="small" variant="outlined" color="primary" onClick={() => onShare(animation)} startIcon={<ShareIcon />}>
                    {t('textEditor.share', 'Share')}
                </Button>
                <AnimationDownloadButton animation={animation} label={t('animation_file.download')} />
            </Box>

            <AnimationPreview animation={animation} />

            <Divider sx={{ my: 2, background: 'transparent' }} />

            <TextField
                sx={editorSpacing.fieldSx}
                id="text"
                label={t('textEditor.textPlaceholder')}
                placeholder={t('textEditor.textPlaceholder')}
                value={text}
                onChange={(e) => handleChange('text', e)}
                inputRef={textInput}
                helperText={
                    fallback === null
                        ? undefined
                        : t('textEditor.specialCharactersHint', {
                              fallback:
                                  fallback.length > FALLBACK_PREVIEW_LENGTH ? `${fallback.slice(0, FALLBACK_PREVIEW_LENGTH)}…` : fallback
                          })
                }
            />

            <SpecialCharacterPicker label={t('textEditor.specialCharacters')} onPick={handlePick} />

            <TextField
                sx={editorSpacing.fieldSx}
                id="name"
                label={t('textEditor.name')}
                placeholder={t('textEditor.name')}
                value={animation.name}
                onChange={(e) => handleChange('name', e)}
            />

            <EditorSliderRow label={t('textEditor.speed')} max={15} min={0} onChange={handleSpeedChange} step={1} value={animation.speed} />

            <EditorSliderRow
                label={t('textEditor.delay')}
                max={7.5}
                min={0}
                onChange={handleDelayChange}
                step={0.5}
                value={animation.delay}
            />

            <EditorSliderRow
                label={t('textEditor.repeat')}
                max={15}
                min={0}
                onChange={handleRepeatChange}
                step={1}
                value={animation.repeat}
            />

            <Box sx={editorSpacing.toggleRowSx}>
                <Typography sx={style.sliderLabel}>{t('textEditor.rtl')}</Typography>
                <Switch checked={Boolean(animation.direction)} onChange={handleDirectionChange} />
            </Box>

            <Box sx={editorSpacing.toggleRowSx}>
                <Typography sx={style.sliderLabel}>{t('textEditor.livePreview')}</Typography>
                <Switch checked={livePreview} onChange={handlePreviewChange} />
            </Box>
        </EditorPanel>
    )
}
