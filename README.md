# webedit-react – Blinkenstar WebInterface

Visit the deployed application at: [http://your-domain.com/webedit-react](http://your-domain.com/webedit-react)

## Quickstart

#### Frontend Setup

- Install Node.js 20.17.0 or newer: https://nodejs.org/en/download/
- Use Yarn 1.22.22 or newer (or npm if you prefer the npm scripts)

#### Getting Started with the Code

Clone the Git repository, then run the following commands:

    yarn
    yarn build

To run the development server:

    yarn dev

To run the frontend and local PHP backend together:

    yarn dev:all

To run the PHP backend only:

    yarn backend

You can now access the web interface at [http://127.0.0.1:8080](http://127.0.0.1:8080).
The local API is served at [http://localhost:8000](http://localhost:8000).

#### Backend Setup (PHP & MySQL)

This project now uses a REST API built in PHP with MySQL on a standard LAMP stack.

1. **Database Initialization:**  
   Execute the provided SQL statements (see the database documentation) to create the following tables:
    - `users`
    - `animations`
    - `public_gallery`

2. **Deploy the API:**  
   Place the PHP scripts (db.php, signup.php, login.php, logout.php, user.php, animations.php, animation.php, gallery.php, admin-gallery.php, admin-users.php and the `includes/` folder) in an `/api` directory on your LAMP server and adjust the database credentials in **db.php** accordingly.

3. **Session & Security:**  
   Ensure PHP sessions are enabled and configure your server to use HTTPS in production.  
   Use the provided endpoints to handle signup, login, and CRUD operations for animations.

#### Deployment

##### Frontend Deployment

Build the production bundle:

    yarn build

Deploy the contents of the `public` directory to your web server.

##### Backend Deployment

Deploy your PHP API scripts (in the `/api` directory) on your LAMP stack. Confirm that your database is properly set up and that your Apache (or similar) server is configured to serve these scripts (including any URL rewriting if desired).

## Administrators

Administrators (`users.is_admin = 1`) see two extra entries in the sidebar:

- **User Management** (`/admin/users`): make other users administrators, remove the role again or delete users. Deleting removes the account and its animations; entries it has in the public gallery stay and move to the deleting administrator. Nobody can remove their own role or delete themselves, so there is always at least one administrator.
- **Admin Gallery** (`/gallery/admin`): all saved animations of all users. Administrators publish any of them to the public gallery and remove any gallery entry, also directly on the gallery page.

While the database has no administrator at all, the initial admin account (see `src/api/includes/UserRoles.php`) gets the role on its next login or page load. To make an account administrator by hand, run `UPDATE users SET is_admin = 1 WHERE email = '…';` in the database.

![User Management with the own role and deletion locked](docs/images/admin-users.jpg)

![Admin Gallery: all users' animations next to the public gallery](docs/images/admin-gallery.jpg)

Screenshots: local dev server with a SQLite test database and example accounts, 11.12.2026.

For local tests without MySQL, start the API with `BLINKENSTAR_DB_DSN=sqlite:/path/to/test.sqlite`; `phpApiTestSupport.js` creates a matching SQLite schema.

## WebMCP

The editor offers its library to in-browser AI agents through WebMCP: agents can list, create, edit, reorder and delete animations and open the transfer dialog. Tools, browser requirements and the origin trial setup are described in [docs/webmcp.md](docs/webmcp.md).

## Characters in texts

Since version 1.5.0 a text can contain umlauts, accented letters and a few symbols such as `ä`, `Ü`, `ß`, `é`, `ñ`, `€` and `♥`. They can be typed, pasted or picked from a row below the text field, and Blinkenstar firmware 1.3 shows them. Older firmware receives an ASCII spelling of the same text (`Gruesse` for `Grüße`) in the same transfer. Details are in [docs/characters.md](docs/characters.md).

## Transfer

The library reaches the Blinkenstar as sound through an audio cable. Since version 1.4.0 the editor plays a fast signal for Blinkenstar firmware 1.1 and later, followed by the signals older firmware understands, so nobody has to choose a protocol. Firmware 1.1 has a full library after about half a minute instead of more than three minutes and needs far less volume. The transfer dialog says when a current Blinkenstar is done and offers a `Done` button for the rest of the playback. Details are in [docs/transfer.md](docs/transfer.md).

## Blinkenstar memory

The Blinkenstar stores up to 7,936 bytes of texts and animations in 32-byte pages. The editor calculates the size of the whole library the way the firmware stores it and refuses new entries, longer texts or extra frames that would not fit. The transfer dialog shows the used memory and blocks a library that is already too big. The warning shows the free memory and how long a smaller text or animation may still be. Details are in [docs/storage.md](docs/storage.md).

## Database Setup

Refer to the SQL documentation (provided separately) for instructions on how to create your database and initialize the tables.

## Notes

- To test the interface on multiple devices, use `webpack-dev-server --host <your-ip-address>`.
- Run the full repo verification with `yarn test`.
- See the MySQL and PHP documentation for advanced configuration and security practices.

## Contributors

- Sebastian Muszytowski (https://github.com/muzy)
- Leonard Techel (https://github.com/barnslig)
- https://github.com/marudor
- Chris Veigl (https://github.com/ChrisVeigl)
- Overflo (https://github.com/overflo23)
- Chris Hager (https://github.com/metachris)
- Flo Lauber (https://github.com/sushimako)
