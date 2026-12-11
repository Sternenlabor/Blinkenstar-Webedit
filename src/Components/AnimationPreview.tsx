import React, { useState, useEffect, useRef, Node } from 'react';
import { numFrames, lastFrameIndex, getFrameColumns } from '../utils'
import Frame from './Frame'
import { getMillisecondsPerFrame, startPlayback, tickPlayback } from './preview/playback'
import type { Animation } from 'Reducer'

type Props = {
    animation: Animation,
    size?: "thumb" | "gallery" | "small" | "mid" | "huge",
    offColor?: string,
    style?: unknown,
    onClick?: (() => void),
    onFrameChange?: ((frame: number) => void)
};

function AnimationPreview(
    {
        animation,
        size,
        offColor,
        style,
        onClick,
        onFrameChange
    }: Props
): Node {
    const [currentFrame, setCurrentFrame] = useState<number>(0)
    const rAF = useRef<number>(0)

    useEffect(() => {
        const framesCount = numFrames(animation)
        if (framesCount === 0) {
            setCurrentFrame(0)
            return undefined
        }

        const { direction = false, delay = 0, speed = 1 } = animation
        const timing = {
            framesCount,
            lastFrame: lastFrameIndex(animation),
            step: direction ? -1 : 1,
            msPerFrame: getMillisecondsPerFrame(speed),
            delay
        }
        let clock = startPlayback(performance.now(), timing)

        setCurrentFrame(clock.frame)

        const loop = (now) => {
            const next = tickPlayback(clock, now, timing)
            if (next !== clock) {
                clock = next
                setCurrentFrame(clock.frame)
            }
            rAF.current = requestAnimationFrame(loop)
        }

        rAF.current = requestAnimationFrame(loop)
        return () => cancelAnimationFrame(rAF.current)
    }, [animation])

    useEffect(() => {
        onFrameChange?.(currentFrame)
    }, [currentFrame, onFrameChange])

    const columns = getFrameColumns(animation, currentFrame)
    return <Frame columns={columns} size={size} offColor={offColor} style={style} onClick={onClick} />
}

export default React.memo<Props>(AnimationPreview)
