import { List } from 'immutable'

export const MATRIX_SIZE = 8

const ON_CHARACTERS = new Set(['#', '1'])
const OFF_CHARACTERS = new Set(['.', '0', ' '])

// Each frame stores one byte per column; the top row is the most significant bit.
function rowMask(row: number): number {
    return 1 << (MATRIX_SIZE - 1 - row)
}

/** Converts one frame into 8 row strings, top row first, `#` = LED on and `.` = LED off. */
export function frameDataToRows(data: List<number>, frameIndex: number): string[] {
    const offset = MATRIX_SIZE * frameIndex
    const rows: string[] = []

    for (let row = 0; row < MATRIX_SIZE; row++) {
        let line = ''
        for (let column = 0; column < MATRIX_SIZE; column++) {
            line += (data.get(offset + column) || 0) & rowMask(row) ? '#' : '.'
        }
        rows.push(line)
    }

    return rows
}

/** Parses 8 row strings into the 8 column bytes of one frame. */
export function rowsToColumnBytes(rows: unknown, frameIndex: number): number[] {
    if (!Array.isArray(rows) || rows.length !== MATRIX_SIZE) {
        throw new Error(`frames[${frameIndex}] must be an array of ${MATRIX_SIZE} row strings.`)
    }

    const columns: number[] = new Array(MATRIX_SIZE).fill(0)

    rows.forEach((line, row) => {
        if (typeof line !== 'string' || line.length !== MATRIX_SIZE) {
            throw new Error(`frames[${frameIndex}][${row}] must be a string of exactly ${MATRIX_SIZE} characters.`)
        }

        line.split('').forEach((character, column) => {
            if (ON_CHARACTERS.has(character)) {
                columns[column] |= rowMask(row)
            } else if (!OFF_CHARACTERS.has(character)) {
                throw new Error(`frames[${frameIndex}][${row}] contains "${character}". Use "#" or "1" for on and "." or "0" for off.`)
            }
        })
    })

    return columns
}

/** Parses a list of frames into the flat column data used by pixel animations. */
export function framesToColumnData(frames: unknown, maxFrames: number): List<number> {
    if (!Array.isArray(frames) || frames.length === 0) {
        throw new Error('frames must be a non-empty array of frames.')
    }

    if (frames.length > maxFrames) {
        throw new Error(`A pixel animation can have at most ${maxFrames} frames.`)
    }

    return List(frames.flatMap((rows, frameIndex) => rowsToColumnBytes(rows, frameIndex)))
}
