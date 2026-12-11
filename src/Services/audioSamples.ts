/*
 * The modems describe their signal as a list of short sample chunks (one per bit or sync pulse) that point
 * to shared constant arrays. Joining them once at the end keeps the work linear: appending every chunk with
 * concat() copied the whole signal each time and blocked the page for close to a minute on a full library.
 */
export type SampleChunk = ArrayLike<number>

export function joinSampleChunks(chunks: SampleChunk[]): Float32Array {
    let length = 0
    for (const chunk of chunks) {
        length += chunk.length
    }

    // Float32Array.from() did not work on iOS, so the samples are copied in with set().
    const samples = new Float32Array(length)
    let offset = 0
    for (const chunk of chunks) {
        samples.set(chunk, offset)
        offset += chunk.length
    }

    return samples
}
