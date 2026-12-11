<?php
require_once __DIR__ . '/includes/common.php';
Auth::checkLoggedIn($pdo);

$userId = $_SESSION['user_id'];
// Session restore on page load: the initial admin gets the role back if the site has no admin
UserRoles::promoteInitialAdmin($pdo, $userId);

$stmt = $pdo->prepare("SELECT id, email, is_admin FROM users WHERE id = ?");
$stmt->execute([$userId]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$user) {
    ApiResponse::error('User not found', 404);
}

$_SESSION['is_admin'] = (int)$user['is_admin'];

ApiResponse::send([
    'uid' => $user['id'],
    'email' => $user['email'],
    'admin' => (bool)$user['is_admin']
]);
