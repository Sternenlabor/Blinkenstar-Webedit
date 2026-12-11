import type { Animation, State } from '../../Reducer'
import { addAnimation, newAnimation, removeAnimation, reorderAnimations, updateAnimation } from '../../Actions/animations'
import type { EditorPort } from './toolHandlers'
import { getWebMcpNavigator, getWebMcpTransferDialogOpener } from './editorRuntime'

// redux-promise resolves dispatch() with the final action once the payload promise has settled.
type DispatchResult = Promise<{ payload: Animation }>

function navigateWithoutRouter(path: string): void {
    // Before React mounts, BrowserRouter picks up the location on its first render.
    window.history.pushState({}, '', path)
    window.dispatchEvent(new PopStateEvent('popstate'))
}

export type EditorStore = {
    getState: () => unknown
    dispatch: (action: any) => unknown
}

export function createStoreEditorPort(store: EditorStore): EditorPort {
    const getState = () => store.getState() as State
    const uid = () => getState().uid

    return {
        getState,
        getPathname: () => window.location.pathname,
        newAnimation: (type) => newAnimation(type),
        addAnimation: async (animation) => {
            const action = await (store.dispatch(addAnimation(animation, uid())) as unknown as DispatchResult)
            return action.payload
        },
        updateAnimation: async (animation) => {
            const action = await (store.dispatch(updateAnimation(animation, uid())) as unknown as DispatchResult)
            return action.payload
        },
        removeAnimation: async (animationId) => {
            await store.dispatch(removeAnimation(animationId, uid()))
        },
        reorderAnimations: (animations) => {
            store.dispatch(reorderAnimations(animations))
        },
        navigate: (path) => {
            const navigate = getWebMcpNavigator()
            if (navigate) {
                navigate(path)
            } else {
                navigateWithoutRouter(path)
            }
        },
        openTransferDialog: () => {
            const open = getWebMcpTransferDialogOpener()
            return open ? open() : false
        }
    }
}
