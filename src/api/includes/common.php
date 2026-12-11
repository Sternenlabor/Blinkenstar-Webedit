<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/ApiResponse.php';
require_once __DIR__ . '/ApiException.php';
require_once __DIR__ . '/UserRoles.php';
require_once __DIR__ . '/Auth.php';

// Set CORS headers
header('Content-Type: application/json');
if (isset($_SERVER['HTTP_ORIGIN']) && is_allowed_origin($_SERVER['HTTP_ORIGIN'])) {
    header("Access-Control-Allow-Origin: " . $_SERVER['HTTP_ORIGIN']);
    header("Access-Control-Allow-Credentials: true");
}

// Handle preflight requests
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
    header("Access-Control-Allow-Headers: Content-Type, Authorization");
    exit;
}

// Session configuration
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => false,
    'httponly' => true,
    'samesite' => 'Lax'
]);
session_start();

// Database connection
try {
    // DB_DSN lets a local setup use another PDO driver, e.g. SQLite for testing; production uses MySQL.
    $dsn = defined('DB_DSN') ? DB_DSN : "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=" . DB_CHARSET;
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);
} catch (PDOException $e) {
    ApiResponse::error('Database connection failed: ' . $e->getMessage(), 500);
}
