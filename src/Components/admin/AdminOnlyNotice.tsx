import React, { Node } from 'react';
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

/** Shown on admin pages to visitors without the admin role (and briefly while the session is restored). */
export default function AdminOnlyNotice(): Node {
    const { t } = useTranslation()

    return (
        <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="h6" component="p">
                {t('admin.only_admins')}
            </Typography>
        </Box>
    )
}
