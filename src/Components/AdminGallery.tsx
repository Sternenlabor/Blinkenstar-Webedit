import React, { useCallback, useEffect, useState, Node } from 'react';
import { useSelector, useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import Gallery from './Gallery'
import AdminGalleryItem from './AdminGalleryItem'
import GalleryGrid from './gallery/GalleryGrid'
import useGalleryRemoval from './gallery/useGalleryRemoval'
import AdminOnlyNotice from './admin/AdminOnlyNotice'
import { filterUserAnimations, galleryEntriesByOriginal, sortGallery } from './admin/adminGalleryLists'
import { loadGallery, loadAdminGallery, addAnimationToGallery } from '../Actions/gallery'
import type { Animation } from 'Reducer'
import { Map } from 'immutable'

const style = {
    canvas: {
        display: 'flex',
        flexDirection: { xs: 'column', lg: 'row' },
        alignItems: 'flex-start',
        gap: 3,
        p: 2.5
    },
    column: { flex: 1, minWidth: 0, width: '100%' },
    publicFrame: {
        border: '1px solid #d5d5d5',
        backgroundColor: '#d5d5d526',
        borderRadius: '3px',
        padding: '15px'
    }
}

/** Admins publish any user's animation to the public gallery and remove any gallery entry. */
function AdminGallery(): Node {
    const { t } = useTranslation()
    const dispatch = useDispatch()

    const admin: boolean = useSelector((state) => state.admin)
    const gallery: Map<string, Animation> = useSelector((state) => state.gallery)
    const adminGallery: Map<string, Animation> = useSelector((state) => state.adminGallery)

    const [loading, setLoading] = useState<boolean>(true)
    const [error, setError] = useState<string>('')
    const [query, setQuery] = useState<string>('')
    const [busyId, setBusyId] = useState<string | null>(null)
    const removeFromGallery = useGalleryRemoval(setError)

    useEffect(() => {
        if (!admin) {
            return undefined
        }

        let active = true
        setLoading(true)
        Promise.all([dispatch(loadAdminGallery()), dispatch(loadGallery())])
            .catch((loadError) => active && setError(t('admin_gallery.load_error', { message: loadError.message })))
            .finally(() => active && setLoading(false))

        return () => {
            active = false
        }
    }, [admin, dispatch, t])

    const galleryList: Animation[] = gallery.valueSeq().toArray()
    const publishedByOriginal = galleryEntriesByOriginal(galleryList)
    const userAnimations = filterUserAnimations(adminGallery.valueSeq().toArray(), query)
    const publicList = sortGallery(galleryList)

    const handlePublish = useCallback(
        async (animation: Animation) => {
            setBusyId(animation.id)
            try {
                await dispatch(addAnimationToGallery(animation))
            } catch (publishError) {
                setError(t('admin_gallery.publish_error', { message: publishError.message }))
            } finally {
                setBusyId(null)
            }
        },
        [dispatch, t]
    )

    const handleUnpublish = useCallback(
        async (animation: Animation) => {
            const entry = publishedByOriginal[animation.id]
            if (!entry) {
                return
            }
            setBusyId(animation.id)
            await removeFromGallery(entry)
            setBusyId(null)
        },
        [publishedByOriginal, removeFromGallery]
    )

    if (!admin) {
        return <AdminOnlyNotice />
    }

    return (
        <Box>
            {error ? (
                <Alert severity="error" onClose={() => setError('')} sx={{ m: 2.5, mb: 0 }}>
                    {error}
                </Alert>
            ) : null}

            <Box sx={style.canvas}>
                <Box sx={style.column}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1 }}>
                        {t('admin_gallery.all_title', { count: adminGallery.size })}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        {t('admin_gallery.all_intro')}
                    </Typography>
                    <TextField
                        size="small"
                        fullWidth
                        type="search"
                        label={t('admin_gallery.search')}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        sx={{ mb: 1 }}
                    />
                    {loading ? (
                        <Typography sx={{ mt: 2 }}>{t('gallery.loading')}</Typography>
                    ) : userAnimations.length === 0 ? (
                        <Typography sx={{ mt: 2 }}>{t('admin_gallery.no_user_animations')}</Typography>
                    ) : (
                        <GalleryGrid>
                            {userAnimations.map((animation) => (
                                <AdminGalleryItem
                                    key={animation.id}
                                    animation={animation}
                                    published={Boolean(publishedByOriginal[animation.id])}
                                    busy={busyId === animation.id}
                                    onPublish={handlePublish}
                                    onUnpublish={handleUnpublish}
                                />
                            ))}
                        </GalleryGrid>
                    )}
                </Box>

                <Box sx={style.column}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1 }}>
                        {t('admin_gallery.public_title', { count: gallery.size })}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        {t('admin_gallery.public_intro')}
                    </Typography>
                    <Paper sx={style.publicFrame} elevation={0}>
                        {!loading && publicList.length === 0 ? (
                            <Typography>{t('gallery.no_animations')}</Typography>
                        ) : (
                            <Gallery gallery={publicList} removeLabel={t('admin_gallery.unpublish')} onRemove={removeFromGallery} />
                        )}
                    </Paper>
                </Box>
            </Box>
        </Box>
    )
}

export default AdminGallery
