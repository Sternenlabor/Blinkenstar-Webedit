import { createAction } from 'redux-actions'
import type { StorageNotice } from '../storageCapacity'

let noticeId = 0

/** Shows the storage warning; each call gets a new id so a repeated warning restarts its timer. */
export const showStorageNotice = createAction('SHOW_STORAGE_NOTICE', (notice: StorageNotice) => ({ ...notice, id: ++noticeId }))

export const hideStorageNotice = createAction('HIDE_STORAGE_NOTICE')
