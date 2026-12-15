import React, { useState, useEffect, useCallback, Node } from 'react';
import { useSelector, useDispatch } from 'react-redux'
import UUID from 'uuid-js'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Gallery from './Gallery'
import useGalleryRemoval from './gallery/useGalleryRemoval'
import useGalleryHoverOnly from './gallery/useGalleryHoverOnly'
import { addAnimation } from 'Actions/animations'
import useStorageGuard from './storage/useStorageGuard'
import { loadGallery } from 'Actions/gallery'
import type { Animation } from 'Reducer'
import { Alert, Typography } from '@mui/material'

const style = {
    canvas: { padding: 20 },
    loading: { textAlign: 'center' }
}

export default function PublicGallery(): Node {
    const dispatch = useDispatch()
    const { t } = useTranslation()
    const uid = useSelector((state) => state.uid)
    const admin = useSelector((state) => state.admin)
    const gallery = useSelector((state) => state.gallery)
    const [loading, setLoading] = useState<boolean>(true)
    const [error, setError] = useState<string>('')
    const removeFromGallery = useGalleryRemoval(setError)
    const { admitNew } = useStorageGuard()
    const [hoverOnly, setHoverOnly] = useGalleryHoverOnly()

    useEffect(() => {
        let isActive = true

        if (gallery.size === 0) {
            Promise.resolve(dispatch(loadGallery())).finally(() => {
                if (isActive) {
                    setLoading(false)
                }
            })
        } else {
            setLoading(false)
        }

        return () => {
            isActive = false
        }
    }, [dispatch, gallery.size])

    const copyToLibrary = useCallback(
        (animation: Animation) => {
            const cleaned = {
                ...animation,
                id: UUID.create().toString(),
                author: undefined,
                originalId: undefined,
                animation: { ...animation.animation }
            }
            if (admitNew([cleaned]).length > 0) {
                dispatch(addAnimation(cleaned, uid))
            }
        },
        [admitNew, dispatch, uid]
    )

    const items: Animation[] = gallery
        .valueSeq()
        .sortBy((anim) => anim.creationDate)
        .reverse()
        .toArray()

    return (
        <Box sx={style.canvas}>
            {error ? (
                <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>
                    {error}
                </Alert>
            ) : null}
            {loading ? (
                <Box sx={style.loading}>
                    <Typography variant="h5">{t('gallery.loading', 'Loading...')}</Typography>
                </Box>
            ) : items.length === 0 ? (
                <Box sx={style.loading}>
                    <Typography variant="h5">{t('gallery.no_animations', 'No animations available yet')}</Typography>
                </Box>
            ) : (
                <>
                    <FormControlLabel
                        control={<Switch checked={hoverOnly} onChange={(event) => setHoverOnly(event.target.checked)} />}
                        label={t('gallery.hover_only', 'Play only on hover')}
                        sx={{ ml: 0.5, mb: 1 }}
                    />
                    <Gallery
                        gallery={items}
                        clickLabel={t('gallery.copy_animation', 'Copy to library')}
                        onClick={copyToLibrary}
                        hoverOnly={hoverOnly}
                        removeLabel={t('admin_gallery.unpublish')}
                        onRemove={admin ? removeFromGallery : undefined}
                    />
                </>
            )}
        </Box>
    )
}
