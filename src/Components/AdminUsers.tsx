import React, { useState, Node } from 'react'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Switch from '@mui/material/Switch'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import DeleteIcon from '@mui/icons-material/Delete'
import AdminOnlyNotice from './admin/AdminOnlyNotice'
import useAdminUsers from './admin/useAdminUsers'
import type { AdminUser } from '../db'

function formatDate(seconds: number | null, language: string): string {
    return seconds ? new Date(seconds * 1000).toLocaleDateString(language) : '–'
}

/** Admins grant and remove the admin role of other users and delete other accounts, but never their own. */
export default function AdminUsers(): Node {
    const { t, i18n } = useTranslation()
    const admin: boolean = useSelector((state) => state.admin)
    const { users, loading, error, pendingUserId, clearError, setAdmin, deleteUser } = useAdminUsers(admin)
    const [query, setQuery] = useState<string>('')

    if (!admin) {
        return <AdminOnlyNotice />
    }

    const needle = query.trim().toLowerCase()
    const visibleUsers: AdminUser[] = needle ? users.filter((user) => user.email.toLowerCase().includes(needle)) : users
    const adminCount = users.filter((user) => user.admin).length

    return (
        <Box sx={{ p: 2.5, maxWidth: 960 }}>
            <Typography component="h2" variant="h5" sx={{ mb: 1 }}>
                {t('admin_users.title')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {t('admin_users.intro', { users: users.length, admins: adminCount })}
            </Typography>

            {error ? (
                <Alert severity="error" onClose={clearError} sx={{ mb: 2 }}>
                    {error}
                </Alert>
            ) : null}

            <TextField
                size="small"
                fullWidth
                type="search"
                label={t('admin_users.search')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                sx={{ mb: 2 }}
            />

            <TableContainer component={Paper} variant="outlined">
                <Table size="small" aria-label={t('admin_users.title')}>
                    <TableHead>
                        <TableRow>
                            <TableCell>{t('admin_users.email')}</TableCell>
                            <TableCell>{t('admin_users.registered')}</TableCell>
                            <TableCell align="right">{t('admin_users.animations')}</TableCell>
                            <TableCell align="center">{t('admin_users.admin')}</TableCell>
                            <TableCell align="center">{t('admin_users.delete')}</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={5}>{t('admin_users.loading')}</TableCell>
                            </TableRow>
                        ) : visibleUsers.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={5}>{t('admin_users.no_users')}</TableCell>
                            </TableRow>
                        ) : (
                            visibleUsers.map((user) => {
                                // Removing your own role is not allowed, so there is always at least one admin
                                const locked = user.isSelf && user.admin
                                const deleteButton = (
                                    <IconButton
                                        color="error"
                                        size="small"
                                        disabled={user.isSelf || pendingUserId !== null}
                                        onClick={() => deleteUser(user)}
                                        aria-label={t('admin_users.delete_label', { email: user.email })}
                                    >
                                        <DeleteIcon fontSize="small" />
                                    </IconButton>
                                )
                                const toggle = (
                                    <Switch
                                        checked={user.admin}
                                        disabled={locked || pendingUserId !== null}
                                        onChange={(event) => setAdmin(user, event.target.checked)}
                                        slotProps={{ input: { 'aria-label': t('admin_users.toggle_label', { email: user.email }) } }}
                                    />
                                )

                                return (
                                    <TableRow key={user.id} hover>
                                        <TableCell sx={{ wordBreak: 'break-all' }}>
                                            {user.email}
                                            {user.isSelf ? <Chip label={t('admin_users.you')} size="small" sx={{ ml: 1 }} /> : null}
                                        </TableCell>
                                        <TableCell>{formatDate(user.createdAt, i18n.language)}</TableCell>
                                        <TableCell align="right">{user.animationCount}</TableCell>
                                        <TableCell align="center">
                                            {locked ? (
                                                <Tooltip title={t('admin_users.own_role_hint')}>
                                                    <span>{toggle}</span>
                                                </Tooltip>
                                            ) : (
                                                toggle
                                            )}
                                        </TableCell>
                                        <TableCell align="center">
                                            {user.isSelf ? (
                                                <Tooltip title={t('admin_users.own_delete_hint')}>
                                                    <span>{deleteButton}</span>
                                                </Tooltip>
                                            ) : (
                                                deleteButton
                                            )}
                                        </TableCell>
                                    </TableRow>
                                )
                            })
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
        </Box>
    )
}
