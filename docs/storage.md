# Blinkenstar memory check

The editor keeps the library within the memory of the Blinkenstar. The firmware drops whatever does not fit without any warning, so a transfer could otherwise leave texts or animations cut off or missing.

## How the size is calculated

The numbers follow the firmware in [Sternenlabor/Blinkenstar](https://github.com/Sternenlabor/Blinkenstar): `firmware/lib/Storage/Storage.cpp` (EEPROM layout) and `firmware/lib/Modem/Receiver.cpp` (how received bytes are stored).

- The board has an 8 KiB I²C EEPROM (M24C64). Bytes 0–255 hold the number of entries and one page pointer per entry.
- Texts and animations are stored behind that in 32-byte pages. 248 pages (7,936 bytes) are available.
- Every entry starts on a new page and takes its 4 header bytes plus its payload: one byte per character, or 8 bytes per frame. The last page is used up completely.
- The header stores the payload length in 12 bits, so one entry holds at most 4,095 bytes (511 frames).
- The transfer always sends the whole library, so every entry counts, in the order shown in the menu.

| Entry | Payload | Pages | Bytes on the Blinkenstar |
| --- | --- | --- | --- |
| Text with 28 characters | 28 | 1 | 32 |
| Text with 29 characters | 29 | 2 | 64 |
| Text with 200 characters (editor maximum) | 200 | 7 | 224 |
| Animation with 3 frames | 24 | 1 | 32 |
| Animation with 10 frames | 80 | 3 | 96 |

An empty text is sent as a single space and takes one page.

## Where the editor checks

The logic lives in [`src/storageCapacity.ts`](../src/storageCapacity.ts), the components use it through [`useStorageGuard`](../src/Components/storage/useStorageGuard.ts).

- **New text or animation, JSON upload, gallery copy, shared link:** entries that do not fit are not added. A multi-file upload keeps the files that fit, in their order, and still takes smaller files after a refused one.
- **Typing a text:** a text that grows too long is cut to the longest length that still fits.
- **Editing an animation:** a new or copied frame that needs another page is dropped when no page is free.
- **WebMCP:** `create_text_animation`, `create_pixel_animation` and `update_animation` return `ok: false` with the free memory, and `list_animations` reports the used and free bytes.

A change that does not need more pages than before is always allowed, so a library that is already too full can still be edited and shrunk.

## The warning

A snackbar at the bottom ([`StorageNoticeSnackbar`](../src/Components/storage/StorageNoticeSnackbar.tsx)) says what did not fit and how many bytes are still free. If at least one page is free, it adds how long a new text (in characters) or a new animation (in frames) may still be. Otherwise it suggests deleting or shortening other entries.

![Storage warning after opening a shared 20-frame animation with only 64 bytes left](images/storage-notice.jpg)

*Screenshot of the local dev server (`npm run dev`), 11 December 2026: a library of 246 entries with two free pages, then a shared link with a 20-frame animation. The editor UI is currently fixed to English.*
