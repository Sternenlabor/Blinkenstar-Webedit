import React, { useState, useCallback, useEffect, Node } from 'react';
import { useSelector, useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { range } from 'lodash'
import Stack from '@mui/material/Stack'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import SendIcon from '@mui/icons-material/Send'
import ExitToAppIcon from '@mui/icons-material/ExitToApp'
import GitHubIcon from '@mui/icons-material/GitHub'
import AuthDialog from './AuthDialog'
import TransferDialog from './rightMenu/TransferDialog'
import useTransferDialog from './rightMenu/useTransferDialog'
import { logout } from 'Actions/auth'
import { setWebMcpTransferDialogOpener } from 'Services/webmcp/editorRuntime'
import { getStorageUsage, getTransferOverflow } from '../storageCapacity'
import { getStorageUsageText, getTransferOverflowText } from './storage/storageNoticeText'

const githubRepositoryUrl = 'https://github.com/Sternenlabor/Blinkenstar'

const style = {
    button: {
        margin: '0 4px'
    }
}

export default function RightMenu(): Node {
    const dispatch = useDispatch()
    const { t } = useTranslation()
    const animations = useSelector((state) => state.animations)
    const uid = useSelector((state) => state.uid)
    const email = useSelector((state) => state.email)
    const [authOpen, setAuthOpen] = useState<boolean>(false)
    const { closeTransferDialog, confirmTransfer, finishTransfer, isTransferring, openTransferDialog, transferOpen, transferPhase, transferProgress } =
        useTransferDialog(animations)

    // The transfer plays the fast signal for current Blinkenstars first and the signals for older firmware after it.
    const compatiblePhase = isTransferring && transferPhase === 'compatible'
    const transferStatus = t(compatiblePhase ? 'transfer_dialog.compatible_status' : 'transfer_dialog.transferring_status', {
        progress: Math.round(transferProgress)
    })

    // The prepare_transfer WebMCP tool only opens this dialog; the user still starts the transfer.
    useEffect(() => setWebMcpTransferDialogOpener(openTransferDialog), [openTransferDialog])

    const handleLogout = useCallback(() => {
        dispatch(logout())
    }, [dispatch])

    const flashInstructions = range(4).map((index) => `${index + 1}. ${t(`transfer_dialog.instructions${index}`)}`)
    const transferOverflow = getTransferOverflow(animations)

    return (
        <Stack direction="row" spacing={1} sx={{ alignSelf: 'center' }}>
            <Button onClick={openTransferDialog} size="small" variant="contained" color="primary" style={style.button} startIcon={<SendIcon />}>
                {t('menu.transfer')}
            </Button>

            {uid ? (
                <Button
                    onClick={handleLogout}
                    size="small"
                    variant="contained"
                    color="primary"
                    style={style.button}
                    startIcon={<ExitToAppIcon />}
                >
                    {`${t('menu.logout')} ${email}`}
                </Button>
            ) : (
                <Button onClick={() => setAuthOpen(true)} size="small" variant="contained" color="primary" style={style.button}>
                    {t('menu.login')}
                </Button>
            )}

            <IconButton
                component="a"
                href={githubRepositoryUrl}
                target="_blank"
                rel="noreferrer"
                color="inherit"
                size="small"
                aria-label={t('menu.github')}
                title={t('menu.github')}
                sx={{ mx: 0.5 }}
            >
                <GitHubIcon />
            </IconButton>

            <TransferDialog
                cancelLabel={t('transfer_dialog.cancel')}
                finishHint={compatiblePhase ? t('transfer_dialog.compatible_hint') : null}
                finishLabel={t('transfer_dialog.finish')}
                instructions={flashInstructions}
                isOpen={transferOpen}
                isTransferring={isTransferring}
                onClose={closeTransferDialog}
                onConfirm={confirmTransfer}
                onFinish={finishTransfer}
                progress={transferProgress}
                statusText={transferStatus}
                storageUsage={getStorageUsageText(getStorageUsage(animations), t)}
                storageError={transferOverflow ? getTransferOverflowText(transferOverflow, t) : null}
                submitLabel={t('transfer_dialog.transfer')}
                title={t('transfer_dialog.title')}
            />

            <AuthDialog isOpen={authOpen} onClose={() => setAuthOpen(false)} />
        </Stack>
    )
}
