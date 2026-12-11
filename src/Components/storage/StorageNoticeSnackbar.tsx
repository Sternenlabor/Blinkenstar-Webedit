import React, { useCallback, Node } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import Alert from '@mui/material/Alert'
import AlertTitle from '@mui/material/AlertTitle'
import Snackbar from '@mui/material/Snackbar'
import Typography from '@mui/material/Typography'
import { hideStorageNotice } from 'Actions/storage'
import { getStorageNoticeText } from './storageNoticeText'

const AUTO_HIDE_MS = 12000

export default function StorageNoticeSnackbar(): Node {
    const dispatch = useDispatch()
    const { t } = useTranslation()
    const notice = useSelector((state) => state.storageNotice)

    const handleClose = useCallback(
        (_event?: unknown, reason?: string) => {
            // Keep the warning while the user clicks on, e.g., to delete an animation.
            if (reason === 'clickaway') {
                return
            }
            dispatch(hideStorageNotice())
        },
        [dispatch]
    )

    if (!notice) {
        return null
    }

    const text = getStorageNoticeText(notice, t)

    return (
        // Keyed by the notice id so a repeated warning restarts the auto-hide timer.
        <Snackbar
            key={notice.id}
            open
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            autoHideDuration={AUTO_HIDE_MS}
            onClose={handleClose}
        >
            <Alert
                severity="error"
                variant="filled"
                onClose={() => handleClose()}
                closeText={t('storage_notice.close')}
                sx={{ maxWidth: 640, width: '100%' }}
            >
                <AlertTitle>{text.title}</AlertTitle>
                <Typography variant="body2">{text.message}</Typography>
                <Typography variant="body2" sx={{ mt: 1 }}>
                    {text.hint}
                </Typography>
            </Alert>
        </Snackbar>
    )
}
