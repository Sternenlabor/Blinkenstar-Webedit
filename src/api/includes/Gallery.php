<?php
require_once __DIR__ . '/ApiException.php';

/**
 * Public gallery: everyone reads it, admins publish any user's animation and remove any entry.
 * A published animation is a copy, so later edits in the author's library do not change it.
 */
class Gallery
{
    public static function all(PDO $pdo)
    {
        $rows = $pdo->query('SELECT * FROM public_gallery ORDER BY published_at DESC')->fetchAll(PDO::FETCH_ASSOC);

        return array_map([self::class, 'mapGalleryRow'], $rows);
    }

    /** All animations of all users, newest change first, for the admin view. */
    public static function allUserAnimations(PDO $pdo)
    {
        $rows = $pdo->query('
            SELECT A.*, U.email AS author_email
            FROM animations A
            JOIN users U ON A.user_id = U.id
            ORDER BY A.modified_at DESC
        ')->fetchAll(PDO::FETCH_ASSOC);

        return array_map(function ($row) {
            return self::mapAnimationFields($row) + [
                'id' => $row['id'],
                'author' => (string)$row['user_id'],
                'authorEmail' => $row['author_email'],
                'creationDate' => strtotime($row['creation_date']),
                // Milliseconds, like the editor's own modifiedAt
                'modifiedAt' => strtotime($row['modified_at']) * 1000
            ];
        }, $rows);
    }

    /**
     * Copies a user's animation into the gallery. Returns [entry, created]; an animation that is
     * already in the gallery is not added twice.
     */
    public static function publish(PDO $pdo, $animationId)
    {
        $stmt = $pdo->prepare('SELECT * FROM public_gallery WHERE original_id = ? LIMIT 1');
        $stmt->execute([$animationId]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($existing) {
            return [self::mapGalleryRow($existing), false];
        }

        $stmt = $pdo->prepare('SELECT * FROM animations WHERE id = ?');
        $stmt->execute([$animationId]);
        $animation = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$animation) {
            throw new ApiException('Animation not found', 404);
        }

        $entry = [
            'id' => self::uuid(),
            'original_id' => $animation['id'],
            'author_id' => $animation['user_id'],
            'name' => $animation['name'] ?? '',
            'type' => $animation['type'],
            'text' => $animation['text'] ?? '',
            'frames_data' => $animation['frames_data'] ?? '[]',
            'speed' => $animation['speed'],
            'delay' => $animation['delay'],
            'repeat' => $animation['repeat'],
            'direction' => $animation['direction'],
            'published_at' => date('Y-m-d H:i:s')
        ];

        $pdo->prepare('
            INSERT INTO public_gallery
                (id, original_id, author_id, `name`, `type`, `text`, frames_data, speed, delay, `repeat`, direction, published_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ')->execute(array_values($entry));

        return [self::mapGalleryRow($entry), true];
    }

    /** Removes a gallery entry; returns false when there was none with this id. */
    public static function remove(PDO $pdo, $galleryId)
    {
        $stmt = $pdo->prepare('DELETE FROM public_gallery WHERE id = ?');
        $stmt->execute([$galleryId]);

        return $stmt->rowCount() > 0;
    }

    private static function mapGalleryRow(array $row)
    {
        return self::mapAnimationFields($row) + [
            'id' => (string)$row['id'],
            'originalId' => $row['original_id'],
            'creationDate' => strtotime($row['published_at'])
        ];
    }

    // Shared columns of `animations` and `public_gallery`, in the shape the editor reads (see mapAnimationToLocal).
    private static function mapAnimationFields(array $row)
    {
        $columns = json_decode($row['frames_data'] ?? '[]', true);

        return [
            'name' => $row['name'] ?? '',
            'type' => $row['type'],
            'text' => $row['text'] ?? '',
            'columns' => is_array($columns) ? $columns : [],
            'speed' => (int)$row['speed'],
            'delay' => (float)$row['delay'],
            'repeat' => (int)$row['repeat'],
            'direction' => (int)$row['direction']
        ];
    }

    private static function uuid()
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}
