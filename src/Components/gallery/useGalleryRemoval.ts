import { useCallback } from 'react'
import { useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import type { Animation } from 'Reducer'
import { removeAnimationFromGallery } from 'Actions/gallery'

/**
 * Admins: asks for confirmation, then removes an entry from the public gallery.
 * Old imported entries have no original in any library, so a removal cannot be undone.
 */
export default function useGalleryRemoval(onError: (message: string) => void): (animation: Animation) => Promise<void> {
    const dispatch = useDispatch()
    const { t } = useTranslation()

    return useCallback(
        async (animation: Animation) => {
            const name = animation.name || animation.text || t('animation.animation')
            if (!window.confirm(t('admin_gallery.confirm_unpublish', { name }))) {
                return
            }

            try {
                await dispatch(removeAnimationFromGallery(animation))
            } catch (error) {
                onError(t('admin_gallery.unpublish_error', { message: error.message }))
            }
        },
        [dispatch, onError, t]
    )
}
