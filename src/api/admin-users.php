<?php
require_once __DIR__ . '/includes/common.php';
Auth::checkAdmin($pdo);

try {
    switch ($_SERVER['REQUEST_METHOD']) {
        case 'GET':
            ApiResponse::send(UserRoles::listUsers($pdo, $_SESSION['user_id']));
            break;

        case 'POST':
            // { "userId": 7, "admin": true } grants, "admin": false removes the role; answers with the updated list
            $input = json_decode(file_get_contents('php://input'), true);

            if (!isset($input['userId']) || !is_numeric($input['userId']) || !isset($input['admin']) || !is_bool($input['admin'])) {
                ApiResponse::error('"userId" and boolean "admin" are required');
            }

            UserRoles::setAdmin($pdo, $_SESSION['user_id'], $input['userId'], $input['admin']);
            ApiResponse::send(UserRoles::listUsers($pdo, $_SESSION['user_id']));
            break;

        case 'DELETE':
            // admin-users.php?id=7 deletes the account and its animations; answers with the updated list
            $userId = $_GET['id'] ?? null;

            if (!is_numeric($userId)) {
                ApiResponse::error('User ID is required');
            }

            UserRoles::deleteUser($pdo, $_SESSION['user_id'], $userId);
            ApiResponse::send(UserRoles::listUsers($pdo, $_SESSION['user_id']));
            break;

        default:
            ApiResponse::error('Method not allowed', 405);
    }
} catch (ApiException $e) {
    ApiResponse::error($e->getMessage(), $e->status);
} catch (PDOException $e) {
    ApiResponse::error('Database error: ' . $e->getMessage(), 500);
}
