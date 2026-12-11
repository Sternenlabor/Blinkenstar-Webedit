import { List, Map } from 'immutable'
import type { Animation } from 'Reducer'
import { normalizeAnimation } from './animationNormalization'

/**
 * Base URL of your LAMP API
 */
export const API_URL = process.env.API_URL || 'http://localhost:8000'

/**
 * Convert a raw JSON doc from your PHP endpoints
 * into our local Redux Animation shape.
 */
export function mapAnimationToLocal(doc: any): Animation {
    // Safely get columns with fallback to empty array
    const columns = Array.isArray(doc.columns) ? doc.columns : []
    // Calculate frames only if type is pixel and columns exist
    const frames = doc.type === 'pixel' ? columns.length / 8 : 0

    const result: any = {
        id: doc.id,
        name: doc.name,
        type: doc.type,
        text: doc.text,
        delay: doc.delay,
        repeat: doc.repeat,
        direction: doc.direction,
        speed: doc.speed,
        animation: {
            data: List(columns),
            currentFrame: 0,
            frames,
            length: frames
        }
    }
    if (doc.originalId) result.originalId = doc.originalId
    if (doc.author) result.author = doc.author
    if (doc.authorEmail) result.authorEmail = doc.authorEmail
    if (doc.creationDate) result.creationDate = doc.creationDate
    if (doc.reviewedAt) result.reviewedAt = doc.reviewedAt
    if (doc.modifiedAt) result.modifiedAt = doc.modifiedAt
    return normalizeAnimation(result)
}

/**
 * Convert our local Animation into the JSON shape
 * your PHP backend expects.
 */
export function mapAnimationToRemote(animation: Animation): any {
    const result: any = {
        id: animation.id,
        name: animation.name,
        type: animation.type,
        text: animation.text || '',
        columns: animation.animation.data.toJS(),
        speed: animation.speed,
        delay: animation.delay,
        repeat: animation.repeat,
        direction: animation.direction,
        creationDate: animation.creationDate
    }
    if (animation.originalId) result.originalId = animation.originalId
    if (animation.author) result.author = animation.author
    if (animation.reviewedAt !== undefined) result.reviewedAt = animation.reviewedAt
    if (animation.modifiedAt) result.modifiedAt = animation.modifiedAt
    return result
}

/**
 * Persist one or more animations via your LAMP API.
 */
export async function saveAnimationsToRemote(uid: string, animationsMap: Map<string, Animation>): Promise<void> {
    const payload = {
        uid,
        animations: animationsMap.valueSeq().toArray().map(mapAnimationToRemote)
    }
    await fetch(`${API_URL}/animations.php`, {
        method: 'POST',
        credentials: 'include', // ensure cookies (including auth) are sent
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    })
}

/**
 * Delete a single animation from the user’s library.
 */
export async function removeAnimationRemote(uid: string, animationId: string): Promise<void> {
    await fetch(`${API_URL}/animations.php`, {
        method: 'DELETE',
        credentials: 'include', // ensure cookies (including auth) are sent
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, id: animationId })
    })
}

/**
 * Fetch all animations for a given user.
 */
export async function fetchRemoteAnimations(uid) {
    const res = await fetch(`${API_URL}/animations.php`, {
        credentials: 'include'
    })
    if (!res.ok) {
        throw new Error(`Fetch failed: ${res.status}`)
    }
    const data = await res.json()

    // Make sure we have an actual array
    const arr = Array.isArray(data) ? data : data.animations && Array.isArray(data.animations) ? data.animations : []

    if (!Array.isArray(data)) {
        console.warn('fetchRemoteAnimations expected an array but got:', data)
    }

    return arr.map(mapAnimationToLocal)
}

/**
 * Fetch the public gallery
 */
export async function fetchPublicGallery(): Promise<Animation[]> {
    try {
        const res = await fetch(`${API_URL}/gallery.php`)

        if (!res.ok) {
            console.error(`Failed to load public gallery (${res.status} ${res.statusText})`)
            return []
        }

        const data = await res.json()

        return Array.isArray(data) ? data.map(mapAnimationToLocal) : []
    } catch (error) {
        console.error('Failed to load public gallery:', error)
        return []
    }
}

/**
 * Read a JSON answer of the API; a failed request throws the API's error message.
 */
async function readApiResponse(res: Response, fallbackMessage: string): Promise<any> {
    // A PHP fatal error answers with an empty body, so fall back to the generic message
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
        throw new Error(data.error || fallbackMessage)
    }
    return data
}

/**
 * Admins publish any user's animation (by its id in the animations table); returns the gallery entry.
 */
export async function publishToGallery(animationId: string): Promise<Animation> {
    const res = await fetch(`${API_URL}/gallery.php`, {
        credentials: 'include', // ensure cookies (including auth) are sent
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ animationId })
    })
    return mapAnimationToLocal(await readApiResponse(res, 'Publishing failed'))
}

/**
 * Admins remove any gallery entry (by its gallery id).
 */
export async function unpublishFromGallery(galleryId: string): Promise<void> {
    const res = await fetch(`${API_URL}/gallery.php?id=${encodeURIComponent(galleryId)}`, {
        credentials: 'include', // ensure cookies (including auth) are sent
        method: 'DELETE'
    })
    // Already removed (e.g. by another admin) is what was asked for
    if (res.status === 404) {
        return
    }
    await readApiResponse(res, 'Removing failed')
}

export type AdminUser = {
    id: number
    email: string
    admin: boolean
    createdAt: number | null
    animationCount: number
    isSelf: boolean
}

/**
 * All users with their admin role, for the admin view.
 */
export async function fetchAdminUsers(): Promise<AdminUser[]> {
    const res = await fetch(`${API_URL}/admin-users.php`, { credentials: 'include' })
    const data = await readApiResponse(res, 'Loading users failed')
    return Array.isArray(data) ? data : []
}

/**
 * Grant or remove a user's admin role; answers with the updated user list.
 */
export async function setUserAdminRemote(userId: number, admin: boolean): Promise<AdminUser[]> {
    const res = await fetch(`${API_URL}/admin-users.php`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, admin })
    })
    const data = await readApiResponse(res, 'Changing the admin role failed')
    return Array.isArray(data) ? data : []
}

/**
 * Delete another user's account and animations; answers with the updated user list.
 */
export async function deleteUserRemote(userId: number): Promise<AdminUser[]> {
    const res = await fetch(`${API_URL}/admin-users.php?id=${encodeURIComponent(userId)}`, {
        credentials: 'include',
        method: 'DELETE'
    })
    const data = await readApiResponse(res, 'Deleting the user failed')
    return Array.isArray(data) ? data : []
}

/**
 * Fetch *all* users’ animations for the Admin view
 */
export async function fetchAdminGalleryRemote(): Promise<Animation[]> {
    const res = await fetch(`${API_URL}/admin-gallery.php`, {
        credentials: 'include' // ensure cookies (including auth) are sent
    })
    const data = await readApiResponse(res, 'Loading user animations failed')
    return Array.isArray(data) ? data.map(mapAnimationToLocal) : []
}
