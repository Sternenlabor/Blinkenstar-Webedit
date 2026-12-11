import createAudioContext from 'ios-safe-audio-context'
import { fill } from 'lodash'
import { createFlashAudioContexts } from './flashAudioContexts'
import { createTransferSignal } from './transferSignal'
import type { Animation } from 'Reducer'
import { Map } from 'immutable';
const { DEFAULT_SAMPLE_RATE, getPlaybackDurationMs, getTransferStatus } = require('./transferProgress')

var transferActive = 0
// Ends the playback that is running, see stopTransfer().
var stopPlayback: (() => void) | null = null
const audioContexts = createFlashAudioContexts(createAudioContext, DEFAULT_SAMPLE_RATE)

// 'fast': the signal for Blinkenstar firmware 1.1 and later. 'compatible': the signals for older firmware
// that follow it; a Blinkenstar that already shows the new content does not need them.
export type TransferPhase = 'fast' | 'compatible'

type TransferCallbacks = {
    // Progress within the current phase in percent.
    onProgress?: ((progress: number, phase: TransferPhase) => unknown),
    onComplete?: (() => unknown),
    onError?: ((error: Error) => unknown)
};

export default function transfer(animations: Map<string, Animation>, callbacks: TransferCallbacks = {}): boolean {
    if (transferActive === 1) {
        console.log('did not start transfer because already running!')
        if (callbacks.onError) {
            callbacks.onError(new Error('Transfer already running'))
        }
        return false
    }

    transferActive = 1

    try {
        // The signals for all firmware versions in one piece, the fast one first.
        const signal = createTransferSignal(animations)

        startSilence()
        playTone(signal.samples, callbacks, signal.fastSamples)
        return true
    } catch (error) {
        transferActive = 0
        if (callbacks.onError && error instanceof Error) {
            callbacks.onError(error)
        }
        console.error(error)
        return false
    }
}

// Ends a running transfer and completes it. The dialog offers this once the fast signal is through: a
// Blinkenstar with firmware 1.1 or later is finished then, the rest is only needed by older firmware.
export function stopTransfer(): void {
    if (stopPlayback) {
        stopPlayback()
    }
}

window.playTone = function (array?: Float32Array) {
    playTone(array)
}

function playTone(array: Float32Array | undefined = window.lastArray, callbacks: TransferCallbacks = {}, fastSamples: number = 0) {
    array = array || window.lastArray
    window.lastArray = array
    const audioCtx: AudioContext = audioContexts.getTransferAudioContext()

    if (audioCtx.state === 'suspended') {
        void audioCtx.resume()
    }

    var totalDurationMs = getPlaybackDurationMs(array.length, DEFAULT_SAMPLE_RATE)
    var fastDurationMs = getPlaybackDurationMs(fastSamples, DEFAULT_SAMPLE_RATE)
    var startedAt = Date.now()
    var completed = false
    var progressTimer
    var completionTimer

    var buffer = audioCtx.createBuffer(1, array.length, DEFAULT_SAMPLE_RATE)
    buffer.getChannelData(0).set(array)

    var source = audioCtx.createBufferSource()
    source.buffer = buffer
    source.connect(audioCtx.destination)

    const completeTransfer = () => {
        if (completed) {
            return
        }

        completed = true
        clearInterval(progressTimer)
        clearTimeout(completionTimer)
        stopPlayback = null
        transferActive = 0

        // When the user ends the transfer early the rest must not keep playing. At the regular end the
        // source has stopped already and this changes nothing.
        source.onended = null
        try {
            source.stop()
        } catch (error) {
            // Some browsers refuse to stop a source that has ended.
        }
        source.disconnect()

        if (callbacks.onProgress) {
            callbacks.onProgress(100, 'compatible')
        }

        if (callbacks.onComplete) {
            callbacks.onComplete()
        }
    }

    const reportProgress = () => {
        if (callbacks.onProgress) {
            const status = getTransferStatus(Date.now() - startedAt, fastDurationMs, totalDurationMs)
            callbacks.onProgress(status.progress, status.phase)
        }
    }

    reportProgress()

    source.onended = completeTransfer
    stopPlayback = completeTransfer
    source.start(0)

    progressTimer = setInterval(reportProgress, 100)

    // iOS sometimes misses onended, so finish by elapsed playback time as well.
    completionTimer = setTimeout(completeTransfer, totalDurationMs + 100)
}

window.startTest = function (interval) {
    window.stopTest?.()
    interval = interval || 3500
    window.intervalHandler = setInterval(function () {
        playTone()
    }, interval)
}

window.stopTest = function () {
    clearInterval(window.intervalHandler)
}

function startSilence() {
    let audioSilence: AudioContext = audioContexts.getSilenceAudioContext()

    if (audioSilence.state === 'suspended') {
        void audioSilence.resume()
    }

    if (window.silenceStarted) {
        return
    }

    let emptyArray = fill(new Array(DEFAULT_SAMPLE_RATE), 0)
    let buffer = audioSilence.createBuffer(1, emptyArray.length, DEFAULT_SAMPLE_RATE)
    buffer.getChannelData(0).set(emptyArray)
    let source = audioSilence.createBufferSource()
    source.connect(audioSilence.destination)
    source.buffer = buffer
    source.loop = true
    source.start(0)
    window.silenceStarted = true
}
