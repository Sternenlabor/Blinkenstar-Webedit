import React, { useState, Node } from 'react';
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import type { Animation } from 'Reducer'
import AnimationPreview from './AnimationPreview'
import Frame from './Frame'
import GalleryCardContent from './gallery/GalleryCardContent'
import { getFrameColumns } from '../utils'

type Props = {
    animation: Animation,
    published: boolean,
    busy?: boolean,
    onPublish: ((animation: Animation) => unknown),
    onUnpublish: ((animation: Animation) => unknown)
};

/** A user's animation in the admin gallery: publish it, or remove its copy from the public gallery. */
export default function AdminGalleryItem(
    {
        animation,
        published,
        busy = false,
        onPublish,
        onUnpublish
    }: Props
): Node {
    const { t } = useTranslation()
    const [playing, setPlaying] = useState<boolean>(false)

    const previewColumns = getFrameColumns(animation, animation.animation.currentFrame)
    const title = animation.name || animation.text || ''

    return (
        <GalleryCardContent title={title}>
            <Typography
                variant="caption"
                color="text.secondary"
                title={animation.authorEmail}
                sx={{ width: 100, mb: 0.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'center' }}
            >
                {animation.authorEmail || '–'}
            </Typography>

            <Box onMouseEnter={() => setPlaying(true)} onMouseLeave={() => setPlaying(false)}>
                {playing ? (
                    <AnimationPreview animation={animation} size="gallery" style={{ opacity: 1 }} offColor="black" />
                ) : (
                    <Frame columns={previewColumns} size="gallery" offColor="black" style={{ opacity: 0.5 }} onClick={() => setPlaying(true)} />
                )}
            </Box>

            {published ? (
                <Button
                    size="small"
                    variant="text"
                    color="error"
                    onClick={() => onUnpublish(animation)}
                    startIcon={<DeleteIcon />}
                    disabled={busy}
                    sx={{ mt: 1.25, width: '100%' }}
                >
                    {t('admin_gallery.unpublish')}
                </Button>
            ) : (
                <Button
                    size="small"
                    variant="outlined"
                    color="primary"
                    onClick={() => onPublish(animation)}
                    startIcon={<AddIcon />}
                    disabled={busy}
                    sx={{ mt: 1.25, width: '100%' }}
                >
                    {t('admin_gallery.publish')}
                </Button>
            )}
        </GalleryCardContent>
    )
}
