/*
 * The character set and the font of the Blinkenstar: which characters a text can have, which byte stands
 * for each of them and how the board draws them.
 *
 * font.json is a copy of firmware/lib/Display/font.json in Sternenlabor/Blinkenstar; docs/character-set.md
 * there is the reference. A text is stored with one byte per character, and the byte is the position of the
 * glyph in that list. 32 to 126 are ASCII. The special characters around them need firmware 1.3; older
 * firmware gets their `fallback` spelling instead (see Services/transferSignal.ts).
 */

import table from './font.json'

export type Glyph = {
    // Byte that stands for the character on the Blinkenstar.
    code: number
    // The character as it is typed, or null for a glyph that is not a character.
    char: string | null
    // Columns from left to right; bit 0 is the bottom row of the matrix, bit 7 the top row.
    columns: number[]
    // ASCII spelling for firmware before 1.3. Only special characters have one.
    fallback?: string
}

type TableEntry = { code: number; char: string | null; columns: string; fallback?: string }

export const glyphs: Glyph[] = (table.glyphs as TableEntry[]).map((entry) => ({
    code: entry.code,
    char: entry.char,
    columns: entry.columns.split(' ').map((column) => parseInt(column, 16)),
    ...(entry.fallback === undefined ? {} : { fallback: entry.fallback })
}))

const glyphByCharacter = new Map<string, Glyph>()
glyphs.forEach((glyph) => {
    if (glyph.char !== null) {
        glyphByCharacter.set(glyph.char, glyph)
    }
})

// Up to editor 1.4 the two smileys and the heart were written as the control characters U+0001 to U+0003,
// their bytes on the board. Stored texts and WebMCP callers may still use them.
const LEGACY_SYMBOL_CODES = 3

/** The characters outside ASCII, in the order of their bytes. */
export const specialCharacters: string[] = glyphs
    .filter((glyph) => glyph.char !== null && glyph.fallback !== undefined)
    .map((glyph) => glyph.char as string)

/** Glyph of a character, or undefined when the font cannot show it. */
export function getGlyph(character: string): Glyph | undefined {
    const glyph = glyphByCharacter.get(character)
    if (glyph) {
        return glyph
    }

    const code = character.length === 1 ? character.charCodeAt(0) : 0
    return code >= 1 && code <= LEGACY_SYMBOL_CODES ? glyphs[code] : undefined
}

export function isSupportedCharacter(character: string): boolean {
    return getGlyph(character) !== undefined
}

/** The glyphs of a text in order. Characters the font lacks are left out. */
export function textGlyphs(text: string): Glyph[] {
    return Array.from(text || '')
        .map(getGlyph)
        .filter((glyph): glyph is Glyph => glyph !== undefined)
}

/** The bytes firmware 1.3 stores for a text: one per character. */
export function encodeText(text: string): number[] {
    return textGlyphs(text).map((glyph) => glyph.code)
}

/** The spelling for firmware before 1.3, which has ASCII glyphs only: "Grüße" becomes "Gruesse". */
export function toFallbackText(text: string): string {
    return textGlyphs(text)
        .map((glyph) => (glyph.fallback === undefined ? (glyph.char as string) : glyph.fallback))
        .join('')
}

/** True when a text has characters that older firmware cannot show. */
export function hasSpecialCharacters(text: string): boolean {
    return textGlyphs(text).some((glyph) => glyph.fallback !== undefined)
}
