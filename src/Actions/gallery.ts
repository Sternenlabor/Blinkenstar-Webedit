import { createAction } from 'redux-actions'
import type { Animation } from 'Reducer'
import { fetchPublicGallery, publishToGallery, unpublishFromGallery, fetchAdminGalleryRemote } from '../db'

/** Load public gallery (replaces the loaded entries) */
export const loadGallery = createAction('SET_GALLERY_ANIMATIONS', async () => {
    return await fetchPublicGallery()
})

/** Admins: publish a user's animation (stored on the server) to the public gallery */
export const addAnimationToGallery = createAction('UPSERT_GALLERY_ANIMATIONS', async (animation: Animation) => {
    return [await publishToGallery(animation.id)]
})

/** Admins: remove an entry of the public gallery */
export const removeAnimationFromGallery = createAction('REMOVE_GALLERY_ANIMATION', async (galleryAnimation: Animation) => {
    await unpublishFromGallery(galleryAnimation.id)
    return galleryAnimation.id
})

export const resetGallery = createAction('RESET_GALLERY')

/** Admins: load all users' animations */
export const loadAdminGallery = createAction('SET_ADMIN_GALLERY_ANIMATIONS', async () => {
    return await fetchAdminGalleryRemote()
})
