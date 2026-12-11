import { MAX_ENTRY_FRAMES, MAX_ENTRY_PAYLOAD_BYTES } from '../../storageCapacity'
import type { StorageNotice } from '../../storageCapacity'

type Translate = (key: string, options?: Record<string, unknown>) => string

export type StorageNoticeText = {
    title: string
    message: string
    hint: string
}

/** Builds the storage warning: what did not fit, how much memory is still free, and what still fits. */
export function getStorageNoticeText(notice: StorageNotice, t: Translate): StorageNoticeText {
    const sizes = { free: notice.freeBytes, total: notice.totalBytes, required: notice.requiredBytes }
    const name = notice.names[0] || ''
    let message: string

    switch (notice.kind) {
        case 'import':
            message =
                notice.names.length === notice.count
                    ? t('storage_notice.import', { ...sizes, names: notice.names.join(', ') })
                    : t('storage_notice.import_count', { ...sizes, count: notice.count })
            break
        case 'text':
            message = t('storage_notice.text', { ...sizes, max: notice.maxTextLength })
            break
        case 'pixel':
            message = t('storage_notice.pixel', { ...sizes, frames: notice.maxFrames })
            break
        case 'tooLong':
            message = t('storage_notice.too_long', {
                name: name || t('animation.animation'),
                maxBytes: MAX_ENTRY_PAYLOAD_BYTES,
                maxFrames: MAX_ENTRY_FRAMES
            })
            break
        default:
            message = name ? t('storage_notice.add', { ...sizes, name }) : t('storage_notice.add_new', sizes)
    }

    // With at least one free page a new short text or animation still fits.
    const hint =
        notice.newTextLength > 0
            ? t('storage_notice.hint_smaller', { chars: notice.newTextLength, frames: notice.newFrames })
            : t('storage_notice.hint_free_up')

    return { title: t('storage_notice.title'), message, hint }
}
