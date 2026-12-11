/* eslint no-bitwise: 0 */
import _ from 'lodash'
import { List, Map } from 'immutable'
import type { Animation } from 'Reducer'
import { sortAnimationsByOrder } from '../animationOrder'
import { encodeText, toFallbackText } from '../font'
import { joinSampleChunks } from './audioSamples'
import type { SampleChunk } from './audioSamples'

const STARTCODE = 0x99
const PATTERNCODE = 0xa9
const ENDCODE = 0x84

const HI = 1
const LOW = -1

const sync = [_.range(17).map(() => LOW), _.range(17).map(() => HI)]
const bits = [
    [_.range(3).map(() => LOW), _.range(5).map(() => LOW)],
    [_.range(3).map(() => HI), _.range(5).map(() => HI)]
]

const supportedFrequencies = [16000, 22050, 24000, 32000, 44100, 48000]

const _hammingCalculateParityLowNibble = [0, 3, 5, 6, 6, 5, 3, 0, 7, 4, 2, 1, 1, 2, 4, 7]
const _hammingCalculateParityHighNibble = [0, 9, 10, 3, 11, 2, 1, 8, 12, 5, 6, 15, 7, 14, 13, 4]

export default class ModemLegacy {
    hilo: 0 | 1 = 0
    data: number[]
    rawData: List<Animation>
    constructor(animations: Map<string, Animation>) {
        this.setData(animations)
    }
    // Appends the given number of sync pulses; hilo alternates with every pulse.
    pushSyncSignal(chunks: SampleChunk[], number: number = 1) {
        for (let pulse = 0; pulse < number; pulse += 1) {
            this.hilo ^= 1
            chunks.push(sync[this.hilo])
        }
    }

    _textFrameHeader(length: number): number[] {
        return [(0x01 << 4) | (length >> 8), length & 0xff]
    }

    _textHeader(animation: Animation): number[] {
        if (animation.speed == null || animation.delay == null || animation.direction == null) {
            throw new Error('Missing Speed, Delay or Direction')
        }
        return [(animation.speed << 4) | (animation.delay * 2), (animation.direction << 4) | 0x00]
    }

    _animationFrameHeader(animation: Animation): number[] {
        // return [0x02 << 4 | animation.animation.data.size >> 8, animation.animation.data.size & 0xFF];
        // this caused problem when animation window was not
        // displayed before transfer (type of data already array)
        // below a quick fix:
        var d0 = animation.animation.data,
            parsed = Array.isArray(d0) ? d0 : d0.toArray()
        return [(0x02 << 4) | (parsed.length >> 8), parsed.length & 0xff]
    }

    _animationHeader(animation: Animation): number[] {
        if (animation.speed == null || animation.delay == null) {
            throw new Error('Missing Speed or Delay')
        }
        return [animation.speed, animation.delay]
    }

    setData(animations: Map<string, Animation>) {
        const data = _.flatten(
            sortAnimationsByOrder(animations.toList().toArray())
                .map((animation) => {
                    let d = [PATTERNCODE, PATTERNCODE]
                    console.log(animation)
                    if (animation.type === 'text') {
                        if (!animation.text) {
                            console.warn('Animation has no text')
                            return d
                        }
                        // The firmware this signal is for has ASCII glyphs only, so the text travels in its
                        // ASCII spelling ("Gruesse" for "Grüße"), see font.ts.
                        const bytes = encodeText(toFallbackText(animation.text))
                        if (bytes.length === 0) {
                            return d
                        }
                        d = d.concat(this._textFrameHeader(bytes.length))
                        d = d.concat(this._textHeader(animation))
                        d = d.concat(bytes)
                    } else if (animation.type === 'pixel') {
                        d = d.concat(this._animationFrameHeader(animation))
                        d = d.concat(this._animationHeader(animation))
                        // d = d.concat(animation.animation.data.toArray());
                        // this caused problem when animation window was not
                        // displayed before transfer (type of data already array)
                        // below a quick fix:
                        var d0 = animation.animation.data,
                            parsed = Array.isArray(d0) ? d0 : d0.toArray()
                        d = d.concat(parsed)
                    }
                    return d
                })
        )
        this.data = [STARTCODE, STARTCODE, ...data, ENDCODE, ENDCODE]
        console.log(this.data)
    }

    // Appends the eight bit chunks of a byte, least significant bit first; hilo alternates with every bit.
    pushModemCode(chunks: SampleChunk[], rawByte: number) {
        let byte = rawByte
        for (let bit = 0; bit < 8; bit += 1) {
            this.hilo ^= 1
            chunks.push(bits[this.hilo][byte & 0x01])
            byte >>= 1
        }
    }

    _hamming128(byte: number): number {
        return _hammingCalculateParityLowNibble[byte & 0x0f] ^ _hammingCalculateParityHighNibble[byte >> 4]
    }

    _hamming2416(first: number, second: number): number {
        return (this._hamming128(second) << 4) | this._hamming128(first)
    }

    hamming(first: number, second: number): number {
        return this._hamming2416(first, second)
    }

    generateAudio(): Float32Array {
        if (this.data.length % 2 !== 0) {
            this.data.push(0)
        }
        this.data = _.flatten(
            _.range(0, this.data.length, 2).map((index) => {
                const first = this.data[index]
                const second = this.data[index + 1]
                return [first, second, this.hamming(first, second)]
            })
        )

        const chunks: SampleChunk[] = []
        this.pushSyncSignal(chunks, 1000)
        let count = 0

        this.data.forEach((byte) => {
            this.pushModemCode(chunks, byte)
            count += 1
            if (count === 9) {
                this.pushSyncSignal(chunks, 4)
                count = 0
            }
        })
        this.pushSyncSignal(chunks, 4)

        return joinSampleChunks(chunks)
    }
}
