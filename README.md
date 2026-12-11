# EventFlow

An organizer can build an event page and registration form, publish a free event and manage its participants. Visitors register without an account.

**[Watch or download the 3-minute 12-second walkthrough](https://raw.githubusercontent.com/RC-Rahul-JS/event-management-platform/main/docs/demo/EventFlow-demo.mp4)** · [Video file in this repository](docs/demo/EventFlow-demo.mp4) · [Assignment checklist and test history](docs/REQUIREMENTS.md) · [Navigation and access audit](docs/qa/NAVIGATION_AND_ACCESS_AUDIT.md)

## What to review

| Workflow | Included |
|---|---|
| Organization workspace | Signup with a logo, login/logout, organization dashboard, upcoming and past events, recent registrations, event creation and editing |
| Landing page builder | Editable sections, banners, highlights, fonts and colors, previews, two templates, drag-and-drop and keyboard-friendly ordering |
| Registration form builder | All nine core input types, required fields, choice lists, custom length/range rules and private file fields |
| Publishing and registration | Readable public links, free categories, per-category and event-wide limits, registration windows, automatic closure, confirmation page, SMTP and downloadable QR PDF |
| Participant management | Stats, daily chart, participant details, search, category/date filters, filtered CSV, cancellation and publication controls |
| Platform administration | Separate admin login, platform dashboard charts & recent tables, organization search/filters/details & activation/deactivation, event search/filters/details, takedown & restore |

### Reviewer accounts

After starting the local backend and applying all schema files below, open a second PowerShell in **backend**:

```powershell
.\.venv\Scripts\python.exe -m app.reviewer_setup
```

Choose two local test passwords when prompted. The command creates the accounts below in your local database. It refuses to replace an existing account. No shared administrator password is published.

| Role | Login page | Test email | Password |
|---|---|---|---|
| Organizer | /login | organizer.reviewer@example.com | First password chosen in local setup |
| Platform admin | /admin/login | admin.reviewer@example.com | Second password chosen in local setup |

For the full assignment flow, start on /register instead. Create an event, customize its landing page and form, add a free ticket category, publish it, and open the public link in an incognito window. Register as a visitor, then return to the organizer's management screen to inspect the saved answers and export the filtered CSV.

## Run on Windows

Use PowerShell, Node 22.12 or later, Python 3.13 and MySQL Community Server 8.0 or 8.4 with the command-line client. Select a local TCP connection on port 3306 during MySQL setup and keep the administrator password. Workbench alone does not run a database server.

### 1. Create the database and application account

Start the configured MySQL Windows service if it is stopped. Use an administrator PowerShell for service control. The default service for MySQL 8.0 is commonly MySQL80. Discover the actual name before starting it.

```powershell
Get-Service -Name 'MySQL*'
# If the installed service is MySQL80 and is stopped:
Start-Service MySQL80
```

Open the SQL client. Adjust the installation directory for MySQL 8.4 or a custom path.

```powershell
& "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe" --protocol=TCP -h 127.0.0.1 -P 3306 -u root -p
```

At the **mysql>** prompt, run the following once for a new setup. Replace the password placeholder with a unique local password first. A long random alphanumeric password is easy to paste into both SQL and the env file. For an existing account, reuse its actual credentials. The runtime account needs only the listed data privileges. Apply the schema once using an account with CREATE on this database.

```sql
CREATE DATABASE eventflow CHARACTER SET utf8mb4;
CREATE USER 'eventflow'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_YOUR_OWN_RANDOM_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON eventflow.* TO 'eventflow'@'127.0.0.1';
EXIT;
```

After exiting the MySQL prompt, apply the repeatable schema from the repository root. The command prompts for the schema administrator's password. Skip account creation on an existing setup. Apply files 001 through 007 in order on a fresh local database. Back up an existing installation before applying schema changes.

```powershell
$mysql = "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe"
foreach ($file in (Get-ChildItem backend/sql/*.sql | Sort-Object Name)) {
    Get-Content -Raw -Encoding UTF8 $file.FullName | & $mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p eventflow
    if ($LASTEXITCODE -ne 0) { throw "Schema setup failed at $($file.Name)" }
}
```

### 2. Configure and start FastAPI

From the repository root:

```powershell
cd backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Set DB_PASSWORD to the application's actual password. The other defaults are DB_USER=eventflow, DB_NAME=eventflow, DB_HOST=127.0.0.1 and DB_PORT=3306. These settings stay on the server. Never prefix credentials with VITE_ or add .env to Git.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# Initialize a private signing key only when no key has been set.
.\.venv\Scripts\python.exe -c "import secrets; from dotenv import dotenv_values,set_key; dotenv_values('.env').get('JWT_SECRET') or set_key('.env','JWT_SECRET',secrets.token_urlsafe(48))"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

For local HTTP set COOKIE_SECURE=false in backend/.env. Use HTTPS and COOKIE_SECURE=true in production. JWT_SECRET must be a private random value of at least 32 characters. Restart the backend after setting its environment. Changing the signing key invalidates existing sessions.

Calling the venv interpreter directly avoids changing PowerShell execution policy. If the Python launcher is unavailable, use `python -m venv .venv` with Python 3.13 on PATH.

### 3. Start React

Open a second PowerShell at the repository root.

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173/status. The two checks call the real API. To check the database through Vite from another terminal, run `Invoke-RestMethod http://localhost:5173/api/ready`. A working connection returns a status of ready. If readiness returns 503, check the Windows service, host, port, database and application credentials, then restart FastAPI. Liveness at /api/health can succeed while MySQL is unavailable.


## Design and data model

React, Vite and Tailwind handle the browser UI. React Router handles navigation and Axios calls the same-origin FastAPI service. SQLAlchemy with PyMySQL connects to MySQL. Relational keys tie registrations to their event and category, JSON stores configurable sections and form answers, and InnoDB row locks let the API enforce capacity when visitors compete for the final seat.

```text
organizations -> events -> event_landing_pages       (one per event)
                        -> event_registration_forms  (one per event)
                        -> ticket_categories
                        -> registrations -> chosen ticket category
admins                  (separate platform role)
```

The SQL definitions are in [backend/sql](backend/sql). A registration snapshots the field labels, options and answers at submission time. Later form edits cannot change its historical record. The backend scopes organizer queries to the authenticated organization. Admin and organizer sessions use separate cookies. Private participant file downloads require owner authorization.

## Email, storage and deployment

Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM_EMAIL, SMTP_USE_TLS and SMTP_USE_SSL in the ignored backend/.env. A sandbox is supported. A missing provider or delivery failure is reported without losing a confirmed registration. The recorded walkthrough used a loopback SMTP capture service and synthetic participant details.

Uploads are stored locally under backend/uploads. A hosted instance needs persistent storage, HTTPS, secure cookies and same-origin /api routing. Only local deployment has been verified for this submission.

## Checks and scope

```powershell
cd backend
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m pytest -q
cd ../frontend
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The browser walkthrough exercised a real MySQL-backed signup, both builders, two available seats in a free Student Pass category, publication, anonymous registration, SMTP capture, participant details and a filtered CSV download. Most automated API tests use isolated SQLite databases. MySQL-specific verification is recorded in the [checklist](docs/REQUIREMENTS.md).

**Limits and assumptions.** All registrations are free. Payment processing, QR attendance scanning, and multi-member organization team sub-accounts (`organization_members`) are outside the current verified release scope (organization accounts operate as single-owner workspaces to preserve clean compatibility). Closing registration preserves the public page and existing participant data. The demo uses local storage and dates chosen for demonstration; a production deployment needs operational monitoring, backups and request limits. Uploaded evidence, real credentials and local user records are not distributed.
