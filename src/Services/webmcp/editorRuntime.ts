// React components hand their router and dialog callbacks to the WebMCP tools, which are registered outside React.

type Navigate = (path: string) => void
type OpenTransferDialog = () => boolean

let navigate: Navigate | null = null
let openTransferDialog: OpenTransferDialog | null = null

export function setWebMcpNavigator(callback: Navigate): () => void {
    navigate = callback
    return () => {
        if (navigate === callback) {
            navigate = null
        }
    }
}

export function setWebMcpTransferDialogOpener(callback: OpenTransferDialog): () => void {
    openTransferDialog = callback
    return () => {
        if (openTransferDialog === callback) {
            openTransferDialog = null
        }
    }
}

export function getWebMcpNavigator(): Navigate | null {
    return navigate
}

export function getWebMcpTransferDialogOpener(): OpenTransferDialog | null {
    return openTransferDialog
}
