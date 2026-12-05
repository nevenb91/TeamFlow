# TeamFlow

Team collaboration and project management with workspaces, member roles, task boards, comments, and a dashboard.

## Technology

PHP 8.2+, MariaDB, PDO, HTML, CSS, vanilla JavaScript.

## Source layout

- `index.html` — application entry point
- `assets/` — frontend JavaScript and styles
- `api/index.php` — server-side API
- `api/config.example.php` — safe configuration template
- `database/schema.sql` — database schema
- `UPLOAD-IONOS.md` — detailed hosting setup steps

## Setup

Create a MariaDB database, import `database/schema.sql`, copy `api/config.example.php` to `api/config.php`, add your own database credentials and setup key, then upload the folder contents to your PHP host. The original React/TypeScript and Express/PostgreSQL development version is separate from this IONOS package.

The application requires a PHP web host with MariaDB/MySQL and the PDO MySQL extension. It does not need Node.js or a frontend build step.

## Security before publishing

Never commit `api/config.php`, database passwords, API keys, or private setup keys. This repository includes only `api/config.example.php`; keep your real configuration on the server. Use HTTPS in production and choose a unique, strong password for the administrator account.

## Demo

The app includes a read-only guest demo account and sample data. The demo credentials are displayed on the sign-in page. Create a separate administrator account to manage your own data.
