<?php
class Auth
{
    public static function checkLoggedIn()
    {
        if (!isset($_SESSION['user_id'])) {
            ApiResponse::error('Unauthorized', 401);
        }
    }

    public static function checkAdmin(PDO $pdo)
    {
        self::checkLoggedIn();
        // Read the role from the database, so a removed admin role takes effect at once, not only after the next login.
        if (!UserRoles::isAdmin($pdo, $_SESSION['user_id'])) {
            $_SESSION['is_admin'] = 0;
            ApiResponse::error('Admin privileges required', 403);
        }
    }

    public static function logout()
    {
        $_SESSION = [];
        if (ini_get("session.use_cookies")) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params["path"],
                $params["domain"],
                $params["secure"],
                $params["httponly"]
            );
        }
        session_destroy();
    }
}
