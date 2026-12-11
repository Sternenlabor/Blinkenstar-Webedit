export type PlaybackTiming = {
    framesCount: number
    lastFrame: number
    step: number
    msPerFrame: number
    delay: number
}

export type PlaybackClock = {
    frame: number
    nextTime: number
}

export function getMillisecondsPerFrame(speed: number = 1): number {
    return 2.048 * (250 - 16 * speed)
}

// The last frame is held for the configured delay before the animation starts over.
function getFrameDuration(frame: number, timing: PlaybackTiming): number {
    return frame === timing.lastFrame && timing.delay > 0 ? timing.delay * 1000 : timing.msPerFrame
}

// The first frame gets its full duration too, instead of being replaced on the very first tick.
export function startPlayback(now: number, timing: PlaybackTiming): PlaybackClock {
    return { frame: 0, nextTime: now + getFrameDuration(0, timing) }
}

export function tickPlayback(clock: PlaybackClock, now: number, timing: PlaybackTiming): PlaybackClock {
    if (now < clock.nextTime || timing.framesCount === 0) {
        return clock
    }

    const frame = (clock.frame + timing.step + timing.framesCount) % timing.framesCount
    return { frame, nextTime: now + getFrameDuration(frame, timing) }
}

// While playing, the frame counter follows the played frame instead of the frame being edited.
export function getDisplayedFrame(playing: boolean, playingFrame: number, currentFrame: number): number {
    return playing ? playingFrame : currentFrame
}

type AutoPlayState = { autoPlay: true }

// Router state for opening an animation from the sidebar, which starts it playing.
export const AUTO_PLAY_STATE: AutoPlayState = { autoPlay: true }

export function shouldAutoPlay(locationState: unknown): boolean {
    return typeof locationState === 'object' && locationState !== null && (locationState as Partial<AutoPlayState>).autoPlay === true
}
