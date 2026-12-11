# EventFlow

The detailed five-minute walkthrough script is available in [docs/demo/VIDEO_SCRIPT_5_MINUTES.md](docs/demo/VIDEO_SCRIPT_5_MINUTES.md). It includes the exact demo data, page order, narration and SMTP check.

**Build a public event page, collect free registrations and manage attendance from one workspace.** Organizations choose what visitors see and which questions they answer. Visitors can register without creating an account.

[Watch the walkthrough · 3 min 12 sec](https://raw.githubusercontent.com/RC-Rahul-JS/event-management-platform/main/docs/demo/EventFlow-demo.mp4) · [Download the MP4](docs/demo/EventFlow-demo.mp4) · [Local setup](#local-setup) · [Test accounts](#test-accounts) · [Verification](#verification)

![Campus Tech Fest public page with venue, highlights and a free registration link](docs/images/public.png)

## Try the organizer-to-visitor workflow

| Step | What to try | What to check |
|---|---|---|
| 1. Create a draft | Register an organization, sign in and choose **Create Event**. Enter the event details, upload a banner and logo, then save. | The draft belongs to the signed-in organization. |
| 2. Design the page | Choose Conference or Minimal, edit the heading, add an FAQ, reorder sections and preview the result. | The editor and preview use the same page configuration. |
| 3. Build the form | Keep **Email** required. Add a required **College** dropdown with two choices. | Preview validation catches missing answers without creating a registration. |
| 4. Set capacity | Add a free **Student Pass** with two places. Set the event limit to two and choose a registration window that includes today. | The publish screen checks event details, landing page, form, tickets and dates. |
| 5. Publish | Copy the public URL and open it in a private browser window. | A visitor can choose a pass and register without an organizer session. |
| 6. Check the result | Download the QR ticket, then return to **Manage & Participants**, search for the visitor and export the filtered CSV. | The dashboard shows one registration and one remaining seat. Participant details retain the submitted college. |

| Landing page editor | Organizer dashboard |
|---|---|
| [![Editor and live preview](docs/images/builder.png)](docs/images/builder.png) | [![Capacity, registrations by day and category breakdown](docs/images/manage.png)](docs/images/manage.png) |

See the [complete feature checklist](docs/REQUIREMENTS.md) for all nine core modules, the admin panel and the UI review. The examples use fictional records. The included video shows the core workflow. The current interface also includes status-aware event actions and administrator search and moderation tools.

## Local setup

Use Windows PowerShell, Node.js 22.12 or later, Python 3.13 and MySQL 8 with its command-line client. Run commands from the repository root unless a different folder is shown. A running MySQL server is required.

### 1. Prepare an empty database

For an existing EventFlow installation, keep its accounts and apply **only missing SQL files**. Files 005 and 007 alter existing tables and will fail if their columns are already present.

For a new installation, adjust the client path if necessary and open MySQL.

```powershell
$mysql = "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe"
& $mysql --protocol=TCP -h 127.0.0.1 -P 3306 -u root -p
```

At the MySQL prompt, replace the password placeholder with a unique local password. Use an administrator for schema changes and a separate application account for normal requests.

```sql
CREATE DATABASE eventflow CHARACTER SET utf8mb4;
CREATE USER 'eventflow'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_A_LOCAL_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON eventflow.* TO 'eventflow'@'127.0.0.1';
EXIT;
```

In the same PowerShell, run the [seven schema files](backend/sql) in filename order. Stop and inspect any error before retrying a migration.

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Get-ChildItem backend/sql/*.sql | Sort-Object Name |
  ForEach-Object { Get-Content -Raw -Encoding UTF8 $_.FullName } |
  & $mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p eventflow
if ($LASTEXITCODE -ne 0) { throw "Check the MySQL schema import before continuing." }
```

### 2. Start the API

```powershell
Set-Location backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Set `DB_PASSWORD` to the application password. The [backend example](backend/.env.example) defaults to `eventflow` for both database and username and `127.0.0.1:3306` for MySQL. Leave optional admin and SMTP credentials blank unless you intend to configure them. The next command generates a local signing key only when one is missing.

```powershell
.\.venv\Scripts\python.exe -c "import secrets; from dotenv import dotenv_values,set_key; dotenv_values('.env').get('JWT_SECRET') or set_key('.env','JWT_SECRET',secrets.token_urlsafe(48))"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open [API docs](http://127.0.0.1:8000/api/docs) or [database readiness](http://127.0.0.1:8000/api/ready). A healthy database returns `{"status":"ready"}`. If readiness returns 503, check the server, database credentials and backend settings.

### 3. Start the web app

Open another PowerShell at the repository root.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Use the **Local** URL displayed by Vite. On the default port, start at [organization signup](http://localhost:5173/register). Vite forwards `/api` to port 8000. Set `API_PROXY_TARGET` in [frontend/.env](frontend/.env.example) only if the API runs elsewhere. Keep backend secrets out of frontend configuration.

## Test accounts

To create **local demo accounts** after setup, run this once from the repository root in a separate terminal. The command asks for two different passwords of 10–128 characters, creates both users and refuses to overwrite existing accounts.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m app.reviewer_setup
```

| Role | Login path | Email | Password |
|---|---|---|---|
| Organizer | `/login` | `organizer.reviewer@example.com` | First password entered during setup |
| Platform administrator | `/admin/login` | `admin.reviewer@example.com` | Second password entered during setup |

Organizer accounts own their events and registrations. Admins can inspect platform totals, filter organizations and events, deactivate an organization, or take down an event. Deactivation revokes organizer sessions. Restoring a moderated event returns it to draft. Use disposable records to test these actions.

## Design decisions

- **React, JavaScript, Vite and Tailwind** keep the form and page previews interactive with ordinary hooks. React Router handles navigation. Axios uses same-origin requests.
- **FastAPI, Pydantic and SQLAlchemy** keep validation and authorization in one Python service. The API checks ownership before returning private records, uploads or exports.
- **MySQL with InnoDB** provides row locking for seat allocation. The registration transaction locks the event and category, checks availability, then saves the entry. A submission key protects retries from consuming an extra seat.
- **JSON fields** hold configurable sections and form definitions. Each registration saves field labels, types and answers so later edits preserve the original record.
- **Argon2id and signed JWTs** protect login credentials and sessions. Organizer and admin cookies are separate. Mutating requests require the application’s custom header. Keep the API same-origin.
- **Local file storage and SMTP** keep development setup small. The API commits a registration before sending its email, so delivery failure does not lose a seat reservation.

### Database relationships

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ EVENTS : owns
    EVENTS ||--o| EVENT_LANDING_PAGES : configures
    EVENTS ||--o| EVENT_REGISTRATION_FORMS : defines
    EVENTS ||--o{ TICKET_CATEGORIES : offers
    EVENTS ||--o{ REGISTRATIONS : receives
    TICKET_CATEGORIES ||--o{ REGISTRATIONS : classifies
    ADMINS {
        int id PK
        string email UK
    }
```

Admin accounts have a separate identity and session lifecycle. See the [SQL schema](backend/sql) for keys, indexes and column definitions.

## Verification

Run these checks from the repository root.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check app tests
Set-Location ../frontend
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The latest checks passed **34 backend tests** and **20 frontend tests**, both linters and the production build. Three backend dependency warnings remain. The automated suite uses isolated test data. The [verification history](docs/REQUIREMENTS.md) distinguishes local MySQL checks from isolated tests. See the [navigation audit](docs/qa/NAVIGATION_AND_ACCESS_AUDIT.md) for role-specific routes.

## Assumptions and limits

- All tickets are free. The QR PDF provides a registration reference. On-site scanning, payments and multi-user organization teams are outside this release.
- Registration dates use the server’s local clock. Closing registrations leaves the public page visible. Unpublishing hides it.
- Email delivery requires SMTP configuration in `backend/.env`. Without a host the confirmation screen reports that delivery is unconfigured. The recorded demo used a local SMTP sandbox.
- Uploads live under `backend/uploads`. Public hosting has not been verified. Use persistent storage, HTTPS, `COOKIE_SECURE=true` and a same-origin `/api` reverse proxy before hosting. Review backup, rate and upload limits before handling real participant data.
