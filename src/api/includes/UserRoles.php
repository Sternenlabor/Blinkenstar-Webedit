<?php
require_once __DIR__ . '/ApiException.php';

/**
 * Admin roles: admins grant and remove the role of other users and delete other accounts.
 * Nobody can remove their own admin role or delete themselves, so there is always at least one admin.
 */
class UserRoles
{
    // SHA-256 of the initial admin's email address, so the address itself is not published in the repository.
    const INITIAL_ADMIN_EMAIL_HASHES = ['ce11f7bcffd81785dc76dc4b408cba56622fbeea42113058ced7a1775569e3d2'];

    // Only an account that already existed when the admin role was introduced can become the initial admin:
    // a later signup with the same address (signup does not verify addresses) cannot take over the role.
    const INITIAL_ADMIN_CREATED_BEFORE = '2026-12-12 00:00:00';

    public static function isAdmin(PDO $pdo, $userId)
    {
        $stmt = $pdo->prepare('SELECT is_admin FROM users WHERE id = ?');
        $stmt->execute([$userId]);

        return (int)$stmt->fetchColumn() === 1;
    }

    public static function countAdmins(PDO $pdo)
    {
        return (int)$pdo->query('SELECT COUNT(*) FROM users WHERE is_admin = 1')->fetchColumn();
    }

    /**
     * Makes the initial admin an admin again while the site has no admin at all.
     * Returns true when the user was promoted.
     */
    public static function promoteInitialAdmin(PDO $pdo, $userId)
    {
        if (self::countAdmins($pdo) > 0) {
            return false;
        }

        $stmt = $pdo->prepare('SELECT email, created_at FROM users WHERE id = ?');
        $stmt->execute([$userId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user || (string)$user['created_at'] >= self::INITIAL_ADMIN_CREATED_BEFORE) {
            return false;
        }

        $emailHash = hash('sha256', strtolower(trim($user['email'])));
        if (!in_array($emailHash, self::INITIAL_ADMIN_EMAIL_HASHES, true)) {
            return false;
        }

        $pdo->prepare('UPDATE users SET is_admin = 1 WHERE id = ?')->execute([$userId]);

        return true;
    }

    public static function listUsers(PDO $pdo, $currentUserId)
    {
        $rows = $pdo->query('
            SELECT U.id, U.email, U.is_admin, U.created_at, COUNT(A.id) AS animation_count
            FROM users U
            LEFT JOIN animations A ON A.user_id = U.id
            GROUP BY U.id, U.email, U.is_admin, U.created_at
            ORDER BY U.email ASC
        ')->fetchAll(PDO::FETCH_ASSOC);

        return array_map(function ($row) use ($currentUserId) {
            return [
                'id' => (int)$row['id'],
                'email' => $row['email'],
                'admin' => (int)$row['is_admin'] === 1,
                'createdAt' => $row['created_at'] ? strtotime($row['created_at']) : null,
                'animationCount' => (int)$row['animation_count'],
                'isSelf' => (int)$row['id'] === (int)$currentUserId
            ];
        }, $rows);
    }

    /**
     * Grants ($admin = true) or removes the admin role of $targetId on behalf of the admin $actorId.
     * Throws ApiException when the change is not allowed.
     */
    public static function setAdmin(PDO $pdo, $actorId, $targetId, $admin)
    {
        $admin = (bool)$admin;

        if ((int)$actorId === (int)$targetId && !$admin) {
            throw new ApiException('You cannot remove your own admin role', 400);
        }

        self::changeUser($pdo, $actorId, $targetId, function () use ($pdo, $targetId, $admin) {
            $pdo->prepare('UPDATE users SET is_admin = ? WHERE id = ?')->execute([$admin ? 1 : 0, (int)$targetId]);
        });
    }

    /**
     * Deletes the account $targetId and its animations on behalf of the admin $actorId; nobody can delete themselves.
     * Published gallery entries stay: they move to the deleting admin instead of disappearing with the account.
     */
    public static function deleteUser(PDO $pdo, $actorId, $targetId)
    {
        if ((int)$actorId === (int)$targetId) {
            throw new ApiException('You cannot delete yourself', 400);
        }

        self::changeUser($pdo, $actorId, $targetId, function () use ($pdo, $actorId, $targetId) {
            $pdo->prepare('UPDATE public_gallery SET author_id = ? WHERE author_id = ?')->execute([(int)$actorId, (int)$targetId]);
            // Explicit, so it does not depend on the foreign key cascade of the live schema
            $pdo->prepare('DELETE FROM animations WHERE user_id = ?')->execute([(int)$targetId]);
            $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([(int)$targetId]);
        });
    }

    /**
     * Runs $change in a transaction after checking that $actorId is an admin and $targetId exists;
     * rolls back if no admin would be left.
     */
    private static function changeUser(PDO $pdo, $actorId, $targetId, callable $change)
    {
        $lock = self::rowLockClause($pdo);
        $pdo->beginTransaction();

        try {
            // Locking the acting admin's row first means two admins removing or deleting each other at the
            // same time cannot both succeed: the second one sees that it is no longer an admin.
            $stmt = $pdo->prepare("SELECT is_admin FROM users WHERE id = ?$lock");
            $stmt->execute([(int)$actorId]);
            if ((int)$stmt->fetchColumn() !== 1) {
                throw new ApiException('Admin privileges required', 403);
            }

            $stmt = $pdo->prepare("SELECT id FROM users WHERE id = ?$lock");
            $stmt->execute([(int)$targetId]);
            if ($stmt->fetchColumn() === false) {
                throw new ApiException('User not found', 404);
            }

            $change();

            if (self::countAdmins($pdo) < 1) {
                throw new ApiException('At least one admin is required', 409);
            }

            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    // SQLite (local tests) has no row locks and serializes writes anyway.
    private static function rowLockClause(PDO $pdo)
    {
        return $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
    }
}
