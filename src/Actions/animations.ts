import { createAction } from 'redux-actions'
import { List, Map } from 'immutable'
import { range } from 'lodash'
import UUID from 'uuid-js'
import type { Animation } from 'Reducer'
import { saveAnimationsToRemote, removeAnimationRemote } from '../db'
import { normalizeAnimation } from '../animationNormalization'
import { applyAnimationSortOrder } from '../animationOrder'

const EMPTY_DATA: List<number> = List(range(8).map(() => 0x00))

/** Create a new animation object (not an action creator) */
export const newAnimation = (type: Animation['type'], defaultText: string = ''): Animation => ({
    delay: 0,
    repeat: 0,
    direction: 0,
    id: UUID.create().toString(),
    name: '',
    speed: 13,
    creationDate: Math.floor(Date.now() / 1000),
    type,
    text: defaultText,
    animation: { data: EMPTY_DATA, currentFrame: 0, frames: 1, length: 1 }
})

/** Load all animations from localStorage into the library */
export const loadAnimations = createAction('UPSERT_ANIMATIONS', async () => {
    let animationsMap = Map()
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith('animation:')) {
            const item = localStorage.getItem(key)
            if (item) {
                try {
                    const anim: Animation = normalizeAnimation(JSON.parse(item))
                    animationsMap = animationsMap.set(anim.id, anim)
                } catch (e) {
                    console.warn('Failed to parse animation from storage', key, e)
                }
            }
        }
    }
    return animationsMap
})

/** Add a new animation (and persist to PHP if logged in) */
export const addAnimation = createAction('ADD_ANIMATION', async (animation: Animation, uid: string) => {
    const normalized = normalizeAnimation(animation)
    // Persist to localStorage with key prefix "animation:"
    localStorage.setItem(`animation:${normalized.id}`, JSON.stringify(normalized))
    // If user is logged in (has uid), also push to backend
    if (uid) {
        await saveAnimationsToRemote(uid, Map<string, Animation>([[normalized.id, normalized]]))
    }
    return normalized
})

/** Add several animations at once, keeping their order (one remote request) */
export const addAnimations = createAction('ADD_ANIMATIONS', async (animations: Animation[], uid: string) => {
    const normalized = animations.map((animation) => normalizeAnimation(animation))
    normalized.forEach((animation) => localStorage.setItem(`animation:${animation.id}`, JSON.stringify(animation)))
    if (uid && normalized.length > 0) {
        await saveAnimationsToRemote(uid, Map<string, Animation>(normalized.map((animation) => [animation.id, animation])))
    }
    return normalized
})

/**
 * Update an existing animation (and persist).
 * The payload stays synchronous: the editors' text fields are controlled by the store, and a promise payload
 * would update them only after the save, which moves the caret to the end. The remote save runs in the background.
 */
export const updateAnimation = createAction('UPDATE_ANIMATION', (animation: Animation, uid: string) => {
    const updated = normalizeAnimation({ ...animation, modifiedAt: Date.now() })
    localStorage.setItem(`animation:${updated.id}`, JSON.stringify(updated))
    if (uid) {
        saveAnimationsToRemote(uid, Map<string, Animation>([[updated.id, updated]])).catch((error) => {
            console.warn('Failed to save animation remotely', error)
        })
    }
    return updated
})

/** Remove an animation (local + remote) */
export const removeAnimation = createAction('REMOVE_ANIMATION', async (animationId: string, uid: string) => {
    localStorage.removeItem(`animation:${animationId}`)
    if (uid) {
        await removeAnimationRemote(uid, animationId)
    }
    return animationId
})

export const reorderAnimations = createAction('REORDER_ANIMATIONS', (animations: Animation[]) => {
    const reordered = applyAnimationSortOrder(animations).map((animation) => normalizeAnimation(animation))
    reordered.forEach((animation) => localStorage.setItem(`animation:${animation.id}`, JSON.stringify(animation)))
    return reordered
})

export const reset = createAction('RESET')
