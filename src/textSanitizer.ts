import { getGlyph, isSupportedCharacter } from './font'

export { isSupportedCharacter }

// The text editor keeps texts and labels at 200 characters.
export const MAX_EDITOR_TEXT_LENGTH = 200

const HAPPY = '☺'
const SAD = '☹'
const HEART = '♥'

/*
 * Characters people type or paste that the font draws with another glyph: what phones and word processors
 * put in place of plain quotes and dashes, letters that have no mark to strip, and the emoji that stand for
 * the font's smileys and heart.
 */
const ALIASES = new Map<string, string>([
    ['\u0001', HAPPY],
    ['\u0002', SAD],
    ['\u0003', HEART],
    ...Array.from('‘’‚‛′´', (character): [string, string] => [character, "'"]),
    ...Array.from('“”„‟″«»', (character): [string, string] => [character, '"']),
    ...Array.from('‐‑‒–—−', (character): [string, string] => [character, '-']),
    ...Array.from('     ', (character): [string, string] => [character, ' ']),
    ['…', '...'],
    ['×', 'x'],
    ['÷', '/'],
    ['•', '*'],
    ['·', '.'],
    ['ẞ', 'ß'],
    ['ł', 'l'],
    ['Ł', 'L'],
    ['đ', 'd'],
    ['Đ', 'D'],
    ['œ', 'oe'],
    ['Œ', 'OE'],
    ['ı', 'i'],
    ...Array.from('❤♡❣💓💕💖💗💘💙💚💛💜💝💞💟🖤🤍🤎🧡🩷🩵🩶', (character): [string, string] => [character, HEART]),
    ...Array.from('🙂😀😃😄😁😊😉😍🤗', (character): [string, string] => [character, HAPPY]),
    ...Array.from('🙁😞😟😢😭😔😕', (character): [string, string] => [character, SAD])
])

export type TextAnalysis = {
    // The text in characters of the Blinkenstar font, not yet cut to the editor's length.
    text: string
    // Characters that were written with other characters of the font, for example "č" as "c".
    replaced: Array<[string, string]>
    // Characters that have no counterpart in the font.
    removed: string[]
}

/** The font's spelling of one typed character; an empty string when there is none. */
function toFontCharacters(character: string): string {
    const alias = ALIASES.get(character)
    if (alias !== undefined) {
        return alias
    }
    if (getGlyph(character)) {
        return character
    }

    // A letter with marks the font lacks keeps as much as the font has: first the letter with its first
    // mark ("ǘ" becomes "ü"), then the letter alone ("č" becomes "c").
    const [base, ...marks] = Array.from(character.normalize('NFD'))
    if (base === undefined || marks.length === 0 || marks.some((mark) => !/^\p{M}$/u.test(mark))) {
        return ''
    }
    const withFirstMark = (base + marks[0]).normalize('NFC')
    if (withFirstMark !== character && getGlyph(withFirstMark)) {
        return withFirstMark
    }
    return ALIASES.get(base) ?? (getGlyph(base) ? base : '')
}

/** Brings any text into the characters of the Blinkenstar font and reports what had to change. */
export function analyzeAnimationText(value: string): TextAnalysis {
    const replaced = new Map<string, string>()
    const removed = new Set<string>()
    let text = ''

    // Composed form first: "e" followed by a combining acute from another system is the same as "é".
    for (const character of value.normalize('NFC')) {
        const written = toFontCharacters(character)
        if (written === '') {
            // Variation selectors and joiners belong to an emoji that was handled already.
            if (!/^[︀-️‍]$/.test(character)) {
                removed.add(character)
            }
        } else if (written !== character) {
            replaced.set(character, written)
        }
        text += written
    }

    return { text, replaced: Array.from(replaced), removed: Array.from(removed) }
}

/**
 * Applies the character rules of the text editor: characters of the Blinkenstar font stay, including its
 * special characters; typographic variants and letters with other marks are written with the nearest
 * characters of the font; everything else is dropped.
 */
export function sanitizeAnimationText(value: string): string {
    return analyzeAnimationText(value).text.substring(0, MAX_EDITOR_TEXT_LENGTH)
}
