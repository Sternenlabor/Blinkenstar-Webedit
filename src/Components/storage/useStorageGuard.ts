import { useCallback } from 'react'
import { useDispatch, useStore } from 'react-redux'
import type { Animation, State } from 'Reducer'
import { showStorageNotice } from 'Actions/storage'
import { admitNewAnimations, fitAnimationUpdate } from '../../storageCapacity'

type StorageGuard = {
    // Returns the entries that still fit into the Blinkenstar's memory and warns about the rest.
    admitNew: (candidates: Animation[]) => Animation[]
    // Returns the change to save (a text may come back shortened) or null if it does not fit.
    fitUpdate: (animation: Animation) => Animation | null
}

export default function useStorageGuard(): StorageGuard {
    const dispatch = useDispatch()
    const store = useStore()

    // Read the library when the check runs, not from the last render, so it never lags behind the store.
    const getLibrary = useCallback(() => (store.getState() as State).animations, [store])

    const admitNew = useCallback(
        (candidates: Animation[]) => {
            const { accepted, notice } = admitNewAnimations(getLibrary(), candidates)
            if (notice) {
                dispatch(showStorageNotice(notice))
            }
            return accepted
        },
        [dispatch, getLibrary]
    )

    const fitUpdate = useCallback(
        (animation: Animation) => {
            const result = fitAnimationUpdate(getLibrary(), animation)
            if (result.notice) {
                dispatch(showStorageNotice(result.notice))
            }
            return result.animation
        },
        [dispatch, getLibrary]
    )

    return { admitNew, fitUpdate }
}
