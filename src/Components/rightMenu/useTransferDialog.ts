import { useCallback, useRef, useState } from 'react'
import { Map } from 'immutable';
import type { Animation } from 'Reducer'
import transfer, { stopTransfer } from 'Services/flash'
import type { TransferPhase } from 'Services/flash'

type TransferDialogState = {
    closeTransferDialog: (() => void),
    confirmTransfer: (() => void),
    // Ends the transfer early; meant for the 'compatible' phase, which a current Blinkenstar does not need.
    finishTransfer: (() => void),
    isTransferring: boolean,
    openTransferDialog: (() => boolean),
    transferOpen: boolean,
    transferPhase: TransferPhase,
    transferProgress: number
};

export default function useTransferDialog(animations: Map<string, Animation>): TransferDialogState {
    const [transferOpen, setTransferOpen] = useState<boolean>(false)
    const [transferProgress, setTransferProgress] = useState<number>(0)
    const [transferPhase, setTransferPhase] = useState<TransferPhase>('fast')
    const [isTransferring, setIsTransferring] = useState<boolean>(false)

    // A ref keeps the callback current when WebMCP opens the dialog right after adding an animation.
    const animationCountRef = useRef<number>(animations.size)
    animationCountRef.current = animations.size

    const openTransferDialog = useCallback((): boolean => {
        if (animationCountRef.current === 0) {
            return false
        }

        setTransferProgress(0)
        setTransferOpen(true)
        return true
    }, [])

    const closeTransferDialog = useCallback(() => {
        if (isTransferring) {
            return
        }

        setTransferOpen(false)
        setTransferProgress(0)
    }, [isTransferring])

    const confirmTransfer = useCallback(() => {
        setIsTransferring(true)
        setTransferProgress(0)
        setTransferPhase('fast')

        const didStart = transfer(animations, {
            onProgress: (progress, phase) => {
                setTransferProgress(progress)
                setTransferPhase(phase)
            },
            onComplete: () => {
                setTransferProgress(100)
                setIsTransferring(false)
                setTransferOpen(false)
            },
            onError: () => {
                setIsTransferring(false)
                setTransferProgress(0)
            }
        })

        if (!didStart) {
            setIsTransferring(false)
            setTransferProgress(0)
        }
    }, [animations])

    // Stopping completes the transfer, so the dialog closes through onComplete like at the regular end.
    const finishTransfer = useCallback(() => {
        stopTransfer()
    }, [])

    return {
        closeTransferDialog,
        confirmTransfer,
        finishTransfer,
        isTransferring,
        openTransferDialog,
        transferOpen,
        transferPhase,
        transferProgress
    }
}
