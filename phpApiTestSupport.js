// Runs the PHP API classes against a throwaway SQLite database (the production database is MySQL).
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const SCHEMA = `
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL DEFAULT '',
    is_admin INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE animations (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    name TEXT DEFAULT '',
    type TEXT NOT NULL,
    text TEXT,
    frames_data TEXT,
    speed INTEGER NOT NULL DEFAULT 13,
    delay REAL NOT NULL DEFAULT 0,
    \`repeat\` INTEGER NOT NULL DEFAULT 0,
    direction INTEGER NOT NULL DEFAULT 0,
    creation_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modified_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TEXT DEFAULT NULL
);
CREATE TABLE public_gallery (
    id TEXT PRIMARY KEY,
    original_id TEXT NOT NULL,
    author_id INTEGER NOT NULL,
    name TEXT DEFAULT '',
    type TEXT NOT NULL,
    text TEXT,
    frames_data TEXT,
    speed INTEGER NOT NULL DEFAULT 13,
    delay REAL NOT NULL DEFAULT 0,
    \`repeat\` INTEGER NOT NULL DEFAULT 0,
    direction INTEGER NOT NULL DEFAULT 0,
    published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`

const PHP_PRELUDE = `
require 'src/api/includes/ApiResponse.php';
require 'src/api/includes/UserRoles.php';
require 'src/api/includes/Auth.php';
require 'src/api/includes/Gallery.php';
$pdo = new PDO('sqlite:' . getenv('TEST_DB_PATH'), null, null, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
]);
function attempt($callback) {
    try {
        return ['ok' => true, 'value' => $callback()];
    } catch (ApiException $e) {
        return ['ok' => false, 'status' => $e->status, 'error' => $e->getMessage()];
    }
}
`

/** Runs PHP code with `$pdo` connected to the database; the code echoes JSON, which is returned parsed. */
function runPhp(dbPath, code, env = {}) {
    const output = execFileSync('php', ['-r', PHP_PRELUDE + code], {
        cwd: __dirname,
        env: { ...process.env, ...env, TEST_DB_PATH: dbPath }
    }).toString()

    return JSON.parse(output)
}

/** Creates an empty database with the API tables; returns its path and a cleanup function. */
function createTestDatabase(dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'blinken-api-')), 'test.sqlite')) {
    execFileSync('php', ['-r', `$pdo = new PDO('sqlite:' . getenv('TEST_DB_PATH')); $pdo->exec(getenv('TEST_SCHEMA'));`], {
        env: { ...process.env, TEST_DB_PATH: dbPath, TEST_SCHEMA: SCHEMA }
    })

    return {
        dbPath,
        cleanup: () => fs.rmSync(path.dirname(dbPath), { recursive: true, force: true })
    }
}

/** Adds rows: `{ users: [{ email, is_admin, created_at }], animations: [...], gallery: [...] }`. */
function seed(dbPath, { users = [], animations = [], gallery = [] }) {
    // The rows travel as JSON, so values such as password hashes reach PHP unchanged
    const code = `
foreach (json_decode(getenv('TEST_ROWS'), true) as $table => $rows) {
    foreach ($rows as $row) {
        $columns = array_keys($row);
        $placeholders = implode(', ', array_fill(0, count($columns), '?'));
        $pdo->prepare("INSERT INTO $table (\`" . implode('\`, \`', $columns) . "\`) VALUES ($placeholders)")->execute(array_values($row));
    }
}
echo 'true';`

    runPhp(dbPath, code, { TEST_ROWS: JSON.stringify({ users, animations, public_gallery: gallery }) })
}

module.exports = { createTestDatabase, runPhp, seed }
