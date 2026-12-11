# Characters in texts

Since version 1.5.0 a text can contain the special characters of the Blinkenstar font: umlauts, accented letters and a few symbols. Blinkenstar firmware 1.3 shows them; for older firmware the editor sends an ASCII spelling of the same text.

![Text editor with the text "Grüße ♥ André", the hint for older firmware and the open row of special characters](images/special-characters.jpg)

*Screenshot of the local dev server (`npm run dev`), 11 December 2026. The preview is at the `ü`. The editor UI is currently fixed to English.*

## What can be typed

- All of ASCII, as before.
- These 40 special characters:

    `☺ ☹ ♥ Ä Ö Ü ä ö ü ß à á â å æ ç è é ê ë ì í î ï ñ ò ó ô ø ù ú û É Å Æ Ø ¿ ¡ € °`

They can be typed on the keyboard, pasted, or picked from the row that `Special characters` opens below the text field. A picked character goes to the cursor, or replaces the selection.

Everything else is brought into these characters while typing ([`src/textSanitizer.ts`](../src/textSanitizer.ts)):

| Typed or pasted | Becomes |
| --- | --- |
| Typographic quotes, dashes, the ellipsis, no-break spaces (`„ “ ’ – — …`) | `" ' - ...` and a plain space |
| A letter with a mark the font lacks (`č`, `Ñ`, `ǘ`) | the letter without the mark, or with the one mark the font has (`c`, `N`, `ü`) |
| `ẞ`, `ł`, `đ`, `œ`, `ı` | `ß`, `l`, `d`, `oe`, `i` |
| Heart and smiley emoji (`❤️ 💙 🙂 😀 🙁 😢` ...) | `♥`, `☺` or `☹` |
| Any other character | nothing |

A text is at most 200 characters long. Every character is one byte on the Blinkenstar.

Until version 1.4.0 the editor wrote `ä` as `ae` and `ß` as `ss` while typing and dropped all other special characters. Texts saved that way stay as they are.

## Which Blinkenstar shows what

The Blinkenstar cannot answer, so the editor does not know which firmware receives the transfer. Every transfer plays a fast signal and then the signals older firmware needs ([Transfer](transfer.md)), and each part carries its own spelling of the texts:

| Part of the signal | Spelling | Example |
| --- | --- | --- |
| Fast signal | the characters as typed | `Grüße ♥ André` |
| Signals for older firmware | ASCII | `Gruesse <3 Andre` |

- **Firmware 1.3 and later** shows the special characters.
- **Firmware 1.0 and older** shows the ASCII spelling.
- **Firmware 1.1 and 1.2** receive the fast signal but have no glyphs for the special characters and show gaps or random dots in their place. They need the update to firmware 1.3.

As soon as a text contains a special character, the text field says so and shows the ASCII spelling. The firmware version is the start of the text an empty Blinkenstar scrolls after power-up, for example `v1.3`.

The ASCII spelling can be longer than the text (`ü` becomes `ue`, `€` becomes `EUR`). The memory check counts the longer of the two, so the library fits whichever firmware receives it ([Blinkenstar memory](storage.md)).

## The font table

[`src/font.json`](../src/font.json) is a copy of `firmware/lib/Display/font.json` in [Sternenlabor/Blinkenstar](https://github.com/Sternenlabor/Blinkenstar). Its reference is [`docs/character-set.md`](https://github.com/Sternenlabor/Blinkenstar/blob/main/docs/character-set.md) there. One line describes one glyph:

```json
{ "code": 9, "char": "ü", "name": "u with diaeresis", "columns": "1E 41 01 41 1E", "fallback": "ue" }
```

- `code` is the byte the Blinkenstar stores for the character.
- `columns` are the columns of the glyph, bit 0 is the bottom row. The preview draws them.
- `fallback` is the ASCII spelling for older firmware.

The table belongs to the firmware. To add a character, add it there first, as that page describes, and copy the file here.

## Saved texts

The library in the browser, on the server, in exported JSON files and in shared links holds the text as typed, in Unicode. Bytes exist only in the transfer.

Older libraries can contain the control characters U+0001, U+0002 and U+0003 for the happy smiley, the sad smiley and the heart. They still load, are drawn and transferred as these glyphs, and turn into `☺`, `☹` and `♥` when the text is edited.

## Code

| File | Role |
| --- | --- |
| [`src/font.json`](../src/font.json) | the font table |
| [`src/font.ts`](../src/font.ts) | glyph lookup, text to bytes, the ASCII spelling |
| [`src/textSanitizer.ts`](../src/textSanitizer.ts) | the rules for typed and pasted text |
| [`src/Components/editor/SpecialCharacterPicker.tsx`](../src/Components/editor/SpecialCharacterPicker.tsx), [`src/Components/TextEditor.tsx`](../src/Components/TextEditor.tsx) | the row of special characters, the hint, the cursor after a rewritten character |
| [`src/Services/modem.ts`](../src/Services/modem.ts), [`modemLegacy.ts`](../src/Services/modemLegacy.ts), [`modemFast.ts`](../src/Services/modemFast.ts) | the two spellings in the transfer |
| [`src/storageCapacity.ts`](../src/storageCapacity.ts) | memory check with the longer spelling |
| [`characters.test.js`](../characters.test.js) | unit tests |

## Checking a change

1. `npm test`. With a checkout of the firmware repository next to this one (`../Blinkenstar`, or `BLINKENSTAR_FIRMWARE_DIR`), `characters.test.js` also checks that `src/font.json` is the firmware's table.
2. Type and paste special characters in the dev server, pick some from the row, and compare the preview with `npm run font:preview -- "<text>"` in the firmware repository.
3. With a Blinkenstar: transfer the text and read it back with `npm run library:read -- --full` in the firmware repository. See [Transfer](transfer.md) for the bench checks of the signal itself.
