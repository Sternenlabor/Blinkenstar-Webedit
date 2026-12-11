const test = require('node:test')
const assert = require('node:assert/strict')

const { getPlaybackDurationMs, getTransferProgress, getTransferStatus } = require('./transferProgress')

test('getPlaybackDurationMs converts samples to milliseconds', () => {
    assert.equal(getPlaybackDurationMs(96000), 2000)
    assert.equal(getPlaybackDurationMs(0), 0)
})

test('getTransferProgress clamps the value into the valid range', () => {
    assert.equal(getTransferProgress(-250, 2000), 0)
    assert.equal(getTransferProgress(1000, 2000), 50)
    assert.equal(getTransferProgress(2500, 2000), 100)
})

test('getTransferStatus runs the progress once for the fast part and once for the rest', () => {
    assert.deepEqual(getTransferStatus(0, 2000, 10000), { phase: 'fast', progress: 0 })
    assert.deepEqual(getTransferStatus(1000, 2000, 10000), { phase: 'fast', progress: 50 })
    assert.deepEqual(getTransferStatus(2000, 2000, 10000), { phase: 'compatible', progress: 0 })
    assert.deepEqual(getTransferStatus(6000, 2000, 10000), { phase: 'compatible', progress: 50 })
    assert.deepEqual(getTransferStatus(12000, 2000, 10000), { phase: 'compatible', progress: 100 })
})

test('getTransferStatus treats a signal without fast part as the compatible phase', () => {
    assert.deepEqual(getTransferStatus(500, 0, 1000), { phase: 'compatible', progress: 50 })
})
