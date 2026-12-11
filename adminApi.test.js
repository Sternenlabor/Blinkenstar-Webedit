const test = require('node:test')
const assert = require('node:assert/strict')
const { createTestDatabase, runPhp, seed } = require('./phpApiTestSupport')

const INITIAL_ADMIN_EMAIL = 'mail@andrefiedler.de'

function withDatabase(rows, callback) {
    const { dbPath, cleanup } = createTestDatabase()
    try {
        seed(dbPath, rows)
        return callback(dbPath)
    } finally {
        cleanup()
    }
}

const users = [
    { email: 'admin@example.com', is_admin: 1, created_at: '2026-01-01 10:00:00' },
    { email: 'second-admin@example.com', is_admin: 1, created_at: '2026-01-02 10:00:00' },
    { email: 'user@example.com', is_admin: 0, created_at: '2026-01-03 10:00:00' }
]

const setAdmin = (dbPath, actorId, targetId, admin) =>
    runPhp(
        dbPath,
        `echo json_encode(attempt(function () use ($pdo) { UserRoles::setAdmin($pdo, ${actorId}, ${targetId}, ${admin}); return UserRoles::listUsers($pdo, ${actorId}); }));`
    )

const adminFlags = (list) => Object.fromEntries(list.map((user) => [user.email, user.admin]))

test('an admin grants and removes the admin role of other users', () => {
    withDatabase({ users }, (dbPath) => {
        const granted = setAdmin(dbPath, 1, 3, 'true')
        assert.equal(granted.ok, true)
        assert.equal(adminFlags(granted.value)['user@example.com'], true)

        const removed = setAdmin(dbPath, 1, 2, 'false')
        assert.equal(removed.ok, true)
        assert.deepEqual(adminFlags(removed.value), {
            'admin@example.com': true,
            'second-admin@example.com': false,
            'user@example.com': true
        })
    })
})

test('nobody can remove their own admin role, so the last admin stays', () => {
    withDatabase({ users: [users[0], users[2]] }, (dbPath) => {
        const result = setAdmin(dbPath, 1, 1, 'false')

        assert.deepEqual({ ok: result.ok, status: result.status }, { ok: false, status: 400 })
        assert.equal(runPhp(dbPath, 'echo json_encode(UserRoles::countAdmins($pdo));'), 1)
    })
})

test('a user whose admin role was removed can no longer change roles', () => {
    withDatabase({ users }, (dbPath) => {
        setAdmin(dbPath, 1, 2, 'false')
        const result = setAdmin(dbPath, 2, 1, 'false')

        assert.deepEqual({ ok: result.ok, status: result.status }, { ok: false, status: 403 })
        assert.equal(runPhp(dbPath, 'echo json_encode(UserRoles::isAdmin($pdo, 1));'), true)
    })
})

test('changing the role of an unknown user fails', () => {
    withDatabase({ users }, (dbPath) => {
        const result = setAdmin(dbPath, 1, 99, 'true')

        assert.deepEqual({ ok: result.ok, status: result.status }, { ok: false, status: 404 })
    })
})

test('the user list marks admins, the current user and animation counts', () => {
    withDatabase({ users, animations: [{ id: 'a1', user_id: 3, type: 'text', text: 'Hi' }] }, (dbPath) => {
        const list = runPhp(dbPath, 'echo json_encode(UserRoles::listUsers($pdo, 1));')

        assert.deepEqual(
            list.map(({ email, admin, isSelf, animationCount }) => ({ email, admin, isSelf, animationCount })),
            [
                { email: 'admin@example.com', admin: true, isSelf: true, animationCount: 0 },
                { email: 'second-admin@example.com', admin: true, isSelf: false, animationCount: 0 },
                { email: 'user@example.com', admin: false, isSelf: false, animationCount: 1 }
            ]
        )
        assert.equal(typeof list[0].createdAt, 'number')
    })
})

test('the initial admin account becomes admin while there is no admin', () => {
    withDatabase(
        {
            users: [
                { email: 'user@example.com', is_admin: 0, created_at: '2025-06-01 10:00:00' },
                { email: INITIAL_ADMIN_EMAIL.toUpperCase(), is_admin: 0, created_at: '2026-12-11 09:00:00' }
            ]
        },
        (dbPath) => {
            const result = runPhp(
                dbPath,
                'echo json_encode([UserRoles::promoteInitialAdmin($pdo, 1), UserRoles::promoteInitialAdmin($pdo, 2), UserRoles::isAdmin($pdo, 2)]);'
            )

            assert.deepEqual(result, [false, true, true])
        }
    )
})

test('the initial admin is not promoted again once another admin exists', () => {
    withDatabase(
        {
            users: [
                { email: 'admin@example.com', is_admin: 1, created_at: '2026-01-01 10:00:00' },
                { email: INITIAL_ADMIN_EMAIL, is_admin: 0, created_at: '2026-01-02 10:00:00' }
            ]
        },
        (dbPath) => {
            assert.deepEqual(runPhp(dbPath, 'echo json_encode([UserRoles::promoteInitialAdmin($pdo, 2), UserRoles::isAdmin($pdo, 2)]);'), [
                false,
                false
            ])
        }
    )
})

test('an account registered later with the initial admin address is not promoted', () => {
    withDatabase({ users: [{ email: INITIAL_ADMIN_EMAIL, is_admin: 0, created_at: '2026-12-12 08:00:00' }] }, (dbPath) => {
        assert.deepEqual(runPhp(dbPath, 'echo json_encode([UserRoles::promoteInitialAdmin($pdo, 1), UserRoles::isAdmin($pdo, 1)]);'), [
            false,
            false
        ])
    })
})

const galleryRows = {
    users,
    animations: [
        {
            id: 'anim-user',
            user_id: 3,
            name: 'Heart',
            type: 'pixel',
            text: '',
            frames_data: '[1,2,3,4,5,6,7,8]',
            speed: 9,
            delay: 1.5,
            repeat: 2,
            direction: 0,
            creation_date: '2026-03-01 12:00:00',
            modified_at: '2026-03-02 12:00:00'
        }
    ],
    gallery: [
        {
            id: '1',
            original_id: 'legacy-original',
            author_id: 1,
            name: 'Legacy',
            type: 'text',
            text: 'Hello',
            frames_data: '[]',
            speed: 12,
            delay: 0,
            repeat: 0,
            direction: 1,
            published_at: '2019-12-31 15:59:51'
        }
    ]
}

test('publishing copies any user animation into the gallery once', () => {
    withDatabase(galleryRows, (dbPath) => {
        const first = runPhp(dbPath, "echo json_encode(Gallery::publish($pdo, 'anim-user'));")
        const second = runPhp(dbPath, "echo json_encode(Gallery::publish($pdo, 'anim-user'));")
        const gallery = runPhp(dbPath, 'echo json_encode(Gallery::all($pdo));')

        const [entry, created] = first
        assert.equal(created, true)
        assert.match(entry.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
        assert.deepEqual(
            { ...entry, id: undefined, creationDate: undefined },
            {
                id: undefined,
                originalId: 'anim-user',
                name: 'Heart',
                type: 'pixel',
                text: '',
                columns: [1, 2, 3, 4, 5, 6, 7, 8],
                speed: 9,
                delay: 1.5,
                repeat: 2,
                direction: 0,
                creationDate: undefined
            }
        )
        assert.deepEqual(second, [entry, false])
        assert.deepEqual(
            gallery.map((item) => item.id),
            [entry.id, '1']
        )
    })
})

test('publishing an unknown animation fails', () => {
    withDatabase(galleryRows, (dbPath) => {
        const result = runPhp(dbPath, "echo json_encode(attempt(function () use ($pdo) { return Gallery::publish($pdo, 'missing'); }));")

        assert.deepEqual({ ok: result.ok, status: result.status }, { ok: false, status: 404 })
    })
})

test('admins remove any gallery entry, including old imported ones', () => {
    withDatabase(galleryRows, (dbPath) => {
        const result = runPhp(dbPath, "echo json_encode([Gallery::remove($pdo, '1'), Gallery::remove($pdo, '1'), Gallery::all($pdo)]);")

        assert.deepEqual(result, [true, false, []])
    })
})

test('the admin list shows every user animation with its author', () => {
    withDatabase(galleryRows, (dbPath) => {
        const [animation] = runPhp(dbPath, 'echo json_encode(Gallery::allUserAnimations($pdo));')

        assert.equal(animation.id, 'anim-user')
        assert.equal(animation.authorEmail, 'user@example.com')
        assert.equal(animation.author, '3')
        assert.deepEqual(animation.columns, [1, 2, 3, 4, 5, 6, 7, 8])
        assert.equal(animation.modifiedAt, animation.creationDate * 1000 + 24 * 60 * 60 * 1000)
    })
})

const deleteUser = (dbPath, actorId, targetId) =>
    runPhp(
        dbPath,
        `echo json_encode(attempt(function () use ($pdo) { UserRoles::deleteUser($pdo, ${actorId}, ${targetId}); return UserRoles::listUsers($pdo, ${actorId}); }));`
    )

const deletionRows = {
    users,
    animations: [
        { id: 'user-anim-1', user_id: 3, type: 'text', text: 'One' },
        { id: 'user-anim-2', user_id: 3, type: 'text', text: 'Two' },
        { id: 'admin-anim', user_id: 1, type: 'text', text: 'Admin' }
    ],
    gallery: [{ id: 'pub-1', original_id: 'user-anim-1', author_id: 3, type: 'text', text: 'One', frames_data: '[]' }]
}

test('an admin deletes another user with their animations, published gallery entries stay', () => {
    withDatabase(deletionRows, (dbPath) => {
        const result = deleteUser(dbPath, 1, 3)
        const after = runPhp(
            dbPath,
            "echo json_encode([$pdo->query('SELECT id FROM animations ORDER BY id')->fetchAll(PDO::FETCH_COLUMN), $pdo->query('SELECT id, author_id FROM public_gallery')->fetchAll()]);"
        )

        assert.equal(result.ok, true)
        assert.deepEqual(
            result.value.map((user) => user.email),
            ['admin@example.com', 'second-admin@example.com']
        )
        assert.deepEqual(after, [['admin-anim'], [{ id: 'pub-1', author_id: 1 }]])
    })
})

test('an admin can delete another admin, but nobody can delete themselves', () => {
    withDatabase({ users }, (dbPath) => {
        const self = deleteUser(dbPath, 1, 1)
        const otherAdmin = deleteUser(dbPath, 1, 2)

        assert.deepEqual({ ok: self.ok, status: self.status }, { ok: false, status: 400 })
        assert.equal(otherAdmin.ok, true)
        assert.equal(runPhp(dbPath, 'echo json_encode(UserRoles::countAdmins($pdo));'), 1)
    })
})

test('non-admins cannot delete users and unknown users are reported', () => {
    withDatabase({ users }, (dbPath) => {
        const byUser = deleteUser(dbPath, 3, 2)
        const unknown = deleteUser(dbPath, 1, 99)

        assert.deepEqual({ ok: byUser.ok, status: byUser.status }, { ok: false, status: 403 })
        assert.deepEqual({ ok: unknown.ok, status: unknown.status }, { ok: false, status: 404 })
        assert.equal(runPhp(dbPath, "echo json_encode((int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn());"), 3)
    })
})

test('a session of a deleted account is no longer accepted', () => {
    withDatabase({ users }, (dbPath) => {
        const existing = runPhp(dbPath, "$_SESSION = ['user_id' => 3]; Auth::checkLoggedIn($pdo); echo json_encode('accepted');")
        const deleted = runPhp(dbPath, "$_SESSION = ['user_id' => 99]; Auth::checkLoggedIn($pdo); echo json_encode('accepted');")

        assert.equal(existing, 'accepted')
        assert.deepEqual(deleted, { error: 'Unauthorized' })
    })
})
