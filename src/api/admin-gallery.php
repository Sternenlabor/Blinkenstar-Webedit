<?php
require_once __DIR__ . '/includes/common.php';
require_once __DIR__ . '/includes/Gallery.php';
Auth::checkAdmin($pdo);

try {
    ApiResponse::send(Gallery::allUserAnimations($pdo));
} catch (PDOException $e) {
    ApiResponse::error('Database error: ' . $e->getMessage(), 500);
}
