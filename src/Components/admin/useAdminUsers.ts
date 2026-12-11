import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchAdminUsers, setUserAdminRemote } from '../../db'
import type { AdminUser } from '../../db'

type AdminUsersState = {
    users: AdminUser[]
    loading: boolean
    error: string
    pendingUserId: number | null
    clearError: () => void
    setAdmin: (user: AdminUser, admin: boolean) => Promise<void>
}

/** Loads all users (only while `enabled`, i.e. for admins) and changes their admin role. */
export default function useAdminUsers(enabled: boolean): AdminUsersState {
    const { t } = useTranslation()
    const [users, setUsers] = useState<AdminUser[]>([])
    const [loading, setLoading] = useState<boolean>(true)
    const [error, setError] = useState<string>('')
    const [pendingUserId, setPendingUserId] = useState<number | null>(null)

    useEffect(() => {
        if (!enabled) {
            return undefined
        }

        let active = true
        setLoading(true)
        fetchAdminUsers()
            .then((loadedUsers) => active && setUsers(loadedUsers))
            .catch((loadError) => active && setError(t('admin_users.load_error', { message: loadError.message })))
            .finally(() => active && setLoading(false))

        return () => {
            active = false
        }
    }, [enabled, t])

    const setAdmin = useCallback(
        async (user: AdminUser, admin: boolean) => {
            setPendingUserId(user.id)
            try {
                // The server answers with the whole list, so changes by other admins show up as well
                setUsers(await setUserAdminRemote(user.id, admin))
            } catch (updateError) {
                setError(t('admin_users.update_error', { email: user.email, message: updateError.message }))
            } finally {
                setPendingUserId(null)
            }
        },
        [t]
    )

    const clearError = useCallback(() => setError(''), [])

    return { users, loading, error, pendingUserId, clearError, setAdmin }
}
