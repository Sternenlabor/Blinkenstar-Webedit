import font from './font'

// The text editor keeps texts and labels at 200 characters.
export const MAX_EDITOR_TEXT_LENGTH = 200

const UMLAUT_REPLACEMENTS: Array<[RegExp, string]> = [
    [/ä/g, 'ae'],
    [/ö/g, 'oe'],
    [/ü/g, 'ue'],
    [/Ä/g, 'Ae'],
    [/Ö/g, 'Oe'],
    [/Ü/g, 'Ue'],
    [/ß/g, 'ss']
]

export function transliterateUmlauts(value: string): string {
    return UMLAUT_REPLACEMENTS.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), value)
}

export function isSupportedCharacter(character: string): boolean {
    return Boolean(font[character.charCodeAt(0)])
}

/** Applies the same character rules as the text editor: umlauts transliterated, unsupported glyphs dropped. */
export function sanitizeAnimationText(value: string): string {
    return transliterateUmlauts(value).split('').filter(isSupportedCharacter).join('').substring(0, MAX_EDITOR_TEXT_LENGTH)
}
