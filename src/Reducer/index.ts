import { handleActions } from 'redux-actions'
import { Map, List } from 'immutable'
import { normalizeAnimation } from '../animationNormalization'
import type { StorageNotice } from '../storageCapacity'
import { clearUserData } from '../userDataStorage'
import { SIDEBAR_WIDTH_STORAGE_KEY } from '../Components/app/sidebarWidth'
import { GALLERY_HOVER_ONLY_STORAGE_KEY } from '../Components/gallery/galleryPlayback'

// UI preferences that stay in the browser on logout and "Delete All"; all other stored data is removed.
const PREFERENCE_STORAGE_KEYS = [SIDEBAR_WIDTH_STORAGE_KEY, GALLERY_HOVER_ONLY_STORAGE_KEY]

export type Animation = {
    id: string,
    delay?: number,
    repeat?: number,
    direction?: 0 | 1,
    name: string,
    speed?: number,
    text: string,
    creationDate: number,
    type: "text" | "pixel",
    animation: {
        length: number,
        currentFrame: number,
        frames: number,
        data: List<number>
    },
    author?: string,
    authorEmail?: string,
    reviewedAt?: number,
    modifiedAt?: number,
    originalId?: string,
    sortOrder?: number
};

export type State = {
    uid: string,
    email: string,
    admin: boolean,
    animations: Map<string, Animation>,
    gallery: Map<string, Animation>,
    adminGallery: Map<string, Animation>,
    // The latest "not enough memory on the Blinkenstar" warning, shown as a snackbar.
    storageNotice: (StorageNotice & { id: number }) | null
};

// Previously animations where stored in one, big localStore value which was
// updated for each edit. (incl de-/serialization of the entire data-structure).
// The new model saves each animation as its own entry, using a key-prefix.
// Since old users migth still have animations in their localStore using the old
// format, we're migrating them here so nothing gets lost.
const legacyAnimations = localStorage.getItem('animations')
if (legacyAnimations) {
    try {
        Map<string, Animation>(JSON.parse(legacyAnimations)).map((animation) => {
            localStorage.setItem(`animation:${animation.id}`, JSON.stringify(animation))
        })
        localStorage.removeItem('animations')
    } catch (e) {
        console.log('error migrating old animations:', e)
    }
}

const initialAnimations = Object.keys(localStorage).reduce<Map<string, Animation>>((animations, key) => {
    if (!key.startsWith('animation:')) {
        return animations
    }
    try {
        const tmp = JSON.parse(localStorage[key])
            const normalized = normalizeAnimation({
                ...tmp,
                animation: {
                    ...(tmp.animation || {}),
                    data: List(tmp.animation?.data || [])
                }
            })
            return animations.set(key.slice(10, key.length), normalized)
        } catch (e) {
            return animations
        }
    }, Map<string, Animation>())

const initialState: State = {
    uid: '',
    email: '',
    admin: false,
    animations: initialAnimations,
    gallery: Map<string, Animation>(),
    adminGallery: Map<string, Animation>(),
    storageNotice: null
}

export default handleActions(
    {
        // Local Library
        ADD_ANIMATION: (state: State, { payload }) => {
            const animations = state.animations.set(payload.id, payload)

            return {
                ...state,
                animations
            }
        },
        ADD_ANIMATIONS: (state: State, { payload }) => {
            // A rejected remote save arrives here as an Error payload; the library stays unchanged then.
            if (!Array.isArray(payload)) {
                return state
            }

            const animations = payload.reduce((library, animation: Animation) => library.set(animation.id, animation), state.animations)

            return {
                ...state,
                animations
            }
        },
        UPDATE_ANIMATION: (state: State, { payload }) => {
            const animations = state.animations.set(payload.id, payload)

            return {
                ...state,
                animations
            }
        },
        UPSERT_ANIMATIONS: (state: State, { payload }) => {
            let animations = state.animations
            if (Array.isArray(payload)) {
                payload.forEach((anim) => {
                    animations = animations.set(anim.id, anim)
                })
            } else {
                console.warn('UPSERT_ANIMATIONS: expected array but got', payload)
            }

            return {
                ...state,
                animations
            }
        },
        REMOVE_ANIMATION: (state: State, { payload }) => {
            if (!state.animations.has(payload)) {
                return state
            }
            const animations = state.animations.remove(payload)

            return {
                ...state,
                animations
            }
        },
        REORDER_ANIMATIONS: (state: State, { payload }) => {
            let animations = state.animations
            payload.forEach((animation) => {
                if (animations.has(animation.id)) {
                    animations = animations.set(animation.id, animation)
                }
            })

            return {
                ...state,
                animations
            }
        },

        // Public Gallery
        SET_GALLERY_ANIMATIONS: (state: State, { payload }) => {
            if (!Array.isArray(payload)) {
                return state
            }
            return {
                ...state,
                gallery: Map<string, Animation>(payload.map((animation) => [animation.id, animation]))
            }
        },
        UPSERT_GALLERY_ANIMATIONS: (state: State, { payload }) => {
            if (!Array.isArray(payload)) {
                console.error('UPSERT_GALLERY_ANIMATIONS: payload is not an array', payload)
                return state
            }
            let gallery = state.gallery
            payload.forEach((animation) => {
                gallery = gallery.set(animation.id, animation)
            })
            return {
                ...state,
                gallery
            }
        },

        REMOVE_GALLERY_ANIMATION: (state: State, { payload }) => {
            if (!state.gallery.has(payload)) {
                return state
            }
            const gallery = state.gallery.remove(payload)

            return {
                ...state,
                gallery
            }
        },
        RESET_GALLERY: (state: State) => {
            return {
                ...state,
                gallery: Map<string, Animation>()
            }
        },

        // Admin Gallery: all users' animations, replaced on each load so deleted ones disappear
        SET_ADMIN_GALLERY_ANIMATIONS: (state: State, { payload }) => {
            if (!Array.isArray(payload)) {
                return state
            }
            return {
                ...state,
                adminGallery: Map<string, Animation>(payload.map((animation) => [animation.id, animation]))
            }
        },

        // Storage warning
        SHOW_STORAGE_NOTICE: (state: State, { payload }) => ({
            ...state,
            storageNotice: payload
        }),
        HIDE_STORAGE_NOTICE: (state: State) => ({
            ...state,
            storageNotice: null
        }),

        // Authentication
        LOGIN: (state: State, { payload }) => ({
            ...state,
            uid: payload.uid,
            email: payload.email,
            admin: payload.admin
        }),

        LOGOUT: () => {
            clearUserData(localStorage, PREFERENCE_STORAGE_KEYS)
            return {
                uid: '',
                email: '',
                admin: false,
                animations: Map<string, Animation>(),
                gallery: Map<string, Animation>(),
                adminGallery: Map<string, Animation>(),
                storageNotice: null
            }
        },

        RESET: () => {
            clearUserData(localStorage, PREFERENCE_STORAGE_KEYS)
            return {
                uid: '',
                email: '',
                admin: false,
                animations: Map<string, Animation>(),
                gallery: Map<string, Animation>(),
                adminGallery: Map<string, Animation>(),
                storageNotice: null
            }
        }
    },
    initialState
)
