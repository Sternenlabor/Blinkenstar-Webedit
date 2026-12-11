const DEFAULT_SAMPLE_RATE = 48000

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max)
}

function getPlaybackDurationMs(sampleCount, sampleRate = DEFAULT_SAMPLE_RATE) {
    if (sampleRate <= 0) {
        return 0
    }

    return (sampleCount / sampleRate) * 1000
}

function getTransferProgress(elapsedMs, totalDurationMs) {
    if (totalDurationMs <= 0) {
        return 100
    }

    return clamp((elapsedMs / totalDurationMs) * 100, 0, 100)
}

// A transfer starts with the fast signal for Blinkenstar firmware 1.1 and later; the rest only serves older
// firmware (see transferSignal.ts). The progress therefore runs once per part, so a Blinkenstar that is
// finished after the fast part does not look like it was 10 % done.
function getTransferStatus(elapsedMs, fastDurationMs, totalDurationMs) {
    if (elapsedMs < fastDurationMs) {
        return { phase: 'fast', progress: getTransferProgress(elapsedMs, fastDurationMs) }
    }

    return { phase: 'compatible', progress: getTransferProgress(elapsedMs - fastDurationMs, totalDurationMs - fastDurationMs) }
}

module.exports = {
    DEFAULT_SAMPLE_RATE,
    getPlaybackDurationMs,
    getTransferProgress,
    getTransferStatus
}
