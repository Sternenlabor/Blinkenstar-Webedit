<?php
require_once __DIR__ . '/includes/common.php';
require_once __DIR__ . '/includes/Gallery.php';

try {
    switch ($_SERVER['REQUEST_METHOD']) {
        case 'GET':
            ApiResponse::send(Gallery::all($pdo));
            break;

        case 'POST':
            // Admins publish any user's animation: { "animationId": "<id in animations>" }
            Auth::checkAdmin($pdo);
            $input = json_decode(file_get_contents('php://input'), true);

            if (empty($input['animationId']) || !is_string($input['animationId'])) {
                ApiResponse::error('Animation ID is required');
            }

            [$entry, $created] = Gallery::publish($pdo, $input['animationId']);
            ApiResponse::send($entry, $created ? 201 : 200);
            break;

        case 'DELETE':
            // Admins remove any gallery entry: gallery.php?id=<gallery id>
            Auth::checkAdmin($pdo);
            $galleryId = $_GET['id'] ?? null;

            if (!$galleryId) {
                ApiResponse::error('Public gallery ID is required');
            }

            if (!Gallery::remove($pdo, $galleryId)) {
                ApiResponse::error('Gallery entry not found', 404);
            }

            ApiResponse::send(['success' => true, 'id' => $galleryId]);
            break;

        default:
            ApiResponse::error('Method not allowed', 405);
    }
} catch (ApiException $e) {
    ApiResponse::error($e->getMessage(), $e->status);
} catch (PDOException $e) {
    ApiResponse::error('Database error: ' . $e->getMessage(), 500);
}
