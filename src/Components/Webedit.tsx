import React, { useState, useCallback, Node } from 'react';
import { useSelector, useDispatch } from 'react-redux'
import { useLocation, useParams } from 'react-router-dom'
import TextEditor from './TextEditor'
import PixelEditor from './PixelEditor'
import ShareWidget from './ShareWidget'
import { shouldAutoPlay } from './preview/playback'
import { updateAnimation } from 'Actions/animations'
import useStorageGuard from './storage/useStorageGuard'
import type { Animation } from '../Reducer'

type Params = {
    animationId?: string
};

export default function Webedit(): Node {
    const dispatch = useDispatch()
    const animations = useSelector((state) => state.animations)
    const uid = useSelector((state) => state.uid)
    const { animationId } = useParams<Params>()
    const location = useLocation()
    const [sharing, setSharing] = useState<Animation | null>(null)
    const { fitUpdate } = useStorageGuard()

    // Every edit passes the storage check: a too long text is shortened, a frame that does not fit is dropped.
    const handleUpdate = useCallback(
        (anim: Animation) => {
            const fitted = fitUpdate(anim)
            if (fitted) {
                dispatch(updateAnimation(fitted, uid))
            }
        },
        [dispatch, fitUpdate, uid]
    )

    const handleShare = useCallback((anim: Animation) => setSharing(anim), [])

    const animation: Animation | null = animationId ? animations.get(animationId) : animations.first()

    return (
        <React.Fragment>
            {animation ? (
                animation.type === 'text' ? (
                    <TextEditor animation={animation} onUpdate={handleUpdate} onShare={handleShare} />
                ) : (
                    // Keyed by navigation so each opened animation starts with fresh playback state.
                    <PixelEditor
                        key={location.key}
                        animation={animation}
                        onUpdate={handleUpdate}
                        onShare={handleShare}
                        autoPlay={shouldAutoPlay(location.state)}
                    />
                )
            ) : null}

            <ShareWidget animation={sharing} close={() => setSharing(null)} />
        </React.Fragment>
    )
}
