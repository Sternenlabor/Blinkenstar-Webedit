import React, { Node } from 'react'
import Alert from '@mui/material/Alert'
import AlertTitle from '@mui/material/AlertTitle'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import Typography from '@mui/material/Typography'
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import SendIcon from '@mui/icons-material/Send'
import type { StorageNoticeText } from '../storage/storageNoticeText'

type Props = {
    cancelLabel: string
    // Set while the signals for older firmware play: a Blinkenstar that already shows the new content is
    // done, so the dialog explains that and offers to end the transfer.
    finishHint: string | null
    finishLabel: string
    instructions: string[]
    isOpen: boolean
    isTransferring: boolean
    onClose: () => void
    onConfirm: () => void
    onFinish: () => void
    progress: number
    statusText: string
    // Memory the library takes on the Blinkenstar, and why it cannot be transferred if it is too big.
    storageUsage: string
    storageError: StorageNoticeText | null
    submitLabel: string
    title: string
}

export default function TransferDialog({
    cancelLabel,
    finishHint,
    finishLabel,
    instructions,
    isOpen,
    isTransferring,
    onClose,
    onConfirm,
    onFinish,
    progress,
    statusText,
    storageUsage,
    storageError,
    submitLabel,
    title
}: Props): Node {
    const handleDialogClose = (_event: React.SyntheticEvent, reason: string) => {
        if (isTransferring && reason === 'escapeKeyDown') {
            return
        }

        onClose()
    }

    return (
        <Dialog open={isOpen} onClose={handleDialogClose} aria-labelledby="transfer-dialog-title">
            <DialogTitle id="transfer-dialog-title">{title}</DialogTitle>
            <DialogContent>
                {instructions.map((instruction, index) => (
                    <Typography key={instruction} component="div" sx={{ mt: index === 0 ? 0 : 0.5 }}>
                        {instruction}
                    </Typography>
                ))}

                {storageError ? (
                    <Alert severity="error" sx={{ mt: 2 }}>
                        <AlertTitle>{storageError.title}</AlertTitle>
                        <Typography variant="body2">{storageError.message}</Typography>
                        <Typography variant="body2" sx={{ mt: 1 }}>
                            {storageError.hint}
                        </Typography>
                    </Alert>
                ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                        {storageUsage}
                    </Typography>
                )}

                {isTransferring ? (
                    <React.Fragment>
                        <Typography variant="body2" gutterBottom sx={{ mt: 2 }}>
                            {statusText}
                        </Typography>
                        {/* The key restarts the bar without an animation when the second part begins. */}
                        <LinearProgress key={finishHint ? 'compatible' : 'fast'} variant="determinate" value={progress} />
                        {finishHint ? (
                            <Alert severity="info" sx={{ mt: 2 }}>
                                {finishHint}
                            </Alert>
                        ) : null}
                    </React.Fragment>
                ) : null}
            </DialogContent>
            <DialogActions>
                {isTransferring && finishHint ? (
                    <Button variant="text" color="secondary" onClick={onFinish} startIcon={<CheckIcon />}>
                        {finishLabel}
                    </Button>
                ) : (
                    <Button variant="text" color="secondary" onClick={onClose} startIcon={<CloseIcon />} disabled={isTransferring}>
                        {cancelLabel}
                    </Button>
                )}
                {/* The firmware would store the entry at the memory end only partly and drop the rest. */}
                <Button
                    variant="contained"
                    color="primary"
                    onClick={onConfirm}
                    startIcon={<SendIcon />}
                    disabled={isTransferring || Boolean(storageError)}
                >
                    {submitLabel}
                </Button>
            </DialogActions>
        </Dialog>
    )
}
