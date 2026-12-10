# EventFlow

An individual hiring assignment for Addon Shareware Private Limited. Organizers build public event pages and dynamic registration forms, manage free ticket categories and capacities, publish events, handle participant signups with SMTP confirmation and downloadable QR PDF tickets, inspect per-event analytics and participant CSV exports, and operate a dedicated Platform Admin moderation panel. **Phase 08** completes all remaining PDF bonus features cleanly on top of the verified core platform.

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

After exiting the MySQL prompt, apply the repeatable schema from the repository root. The command prompts for the schema administrator's password. Skip account creation on an existing setup. The SQL creates the organizations table when absent and never drops data. Re-running it does not migrate a divergent existing table.

```powershell
Get-Content -Raw backend/sql/001_organizations.sql | & "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3306 -u root -p eventflow
Get-Content -Raw backend/sql/002_events.sql | & "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3306 -u root -p eventflow
Get-Content -Raw backend/sql/003_event_landing_pages.sql | & "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3306 -u root -p eventflow
Get-Content -Raw backend/sql/004_event_registration_forms.sql | & "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3306 -u root -p eventflow
Get-Content -Raw backend/sql/005_tickets_and_publishing.sql | & "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3306 -u root -p eventflow
Get-Content -Raw backend/sql/006_registrations.sql | & "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3306 -u root -p eventflow
Get-Content -Raw backend/sql/007_bonus_features.sql | & "$env:ProgramFiles\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3306 -u root -p eventflow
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

## Code walkthrough

- React Router selects the workspace page. Each service card uses useEffect to fetch its endpoint and useState for its loading state, response and retry action. Axios sends relative /api requests. Tailwind styles plain reusable components.
- Vite forwards /api to FastAPI at http://127.0.0.1:8000. The optional frontend/.env setting API_PROXY_TARGET changes this destination. In production, route /api/* on the same HTTPS origin to FastAPI and serve the frontend build with an index.html fallback for UI routes.
- FastAPI groups related routes in one application. Pydantic reads database settings. SQLAlchemy builds a connection URL from individual fields and reuses a PyMySQL connection pool. Readiness executes SELECT 1. Clients receive structured error messages without credentials.
- MySQL fits events, ticket categories and participants because these records have clear relationships. Future builders will store ordered sections and field definitions in native MySQL JSON columns. Save answer labels and values with each submission so form edits preserve historical meaning.
- Planned relationships are Organization → Events, Event → Ticket categories and Registrations, and Ticket category → Registrations. The current organizations table is defined in backend/sql/001_organizations.sql. Generated logo files live under backend/uploads/logos and are accessible only through the owner-checked API.
- Future registration will lock the event row and then the category row using SELECT ... FOR UPDATE inside one InnoDB transaction. Recheck both capacities and the registration window, insert the registration, update counts, then commit. Confirm the outcome before sending SMTP mail.

## Local checks

```powershell
# From the repository root
cd backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check app tests
cd ../frontend
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The readiness unit tests simulate success and failure. A real MySQL check is recorded separately in docs/REQUIREMENTS.md. Create a local account through the registration screen for manual testing. No reusable login or demo password is shipped. Database and media backups, production hosting and the final demo are outside Phase 00.

## Local verification on 10 December 2026

Vite served the workspace at /status (HTTP 200), and FastAPI returned HTTP 200 at /api/health through the Vite proxy. Both linters, three frontend tests, four backend tests, pip check and the frontend production build passed. Using the ignored backend/.env, SQLAlchemy and PyMySQL connected as the eventflow application user to the normal MySQL 8.0.45 instance at 127.0.0.1:3306 and selected the eventflow database. Both the direct and Vite-proxied /api/ready checks returned HTTP 200 with status ready. SQLAlchemy builds its URL from individual settings, so the password is passed as entered without manual URL encoding.

For an existing database, skip the CREATE statements. Use a dedicated application account with existing access. Keep its password in the ignored backend/.env. Do not change existing passwords or enter credentials in chat.

## Phase 01 walkthrough

1. Open /register. Enter organization name, email, phone, a 10 to 128 character password, description and a PNG or JPEG logo up to 2 MiB and four million pixels.
2. Submit, sign in on /login and open /dashboard. Refresh. The backend should return the same organization and logo. Try registering the same email with different capitalization to check duplicate detection.
3. Sign out and revisit /dashboard. The UI redirects to sign-in and GET /api/auth/me returns 401. Using another organization's ID on the logo endpoint returns 404.
4. The dashboard currently shows the organization's profile. Event totals, participant lists and all other Module 2 features are outside this phase.

Registration accepts multipart data at POST /api/auth/register. Login accepts JSON at POST /api/auth/login. Both return only public profile fields. Passwords are hashed using Argon2id. Uploaded bytes are decoded and resized before writing a generated PNG filename. The database stores that filename.

Login sets an eight-hour, HttpOnly, SameSite=Strict JWT cookie scoped to /api. React reads the current profile from the server, including after refresh. Protected routes verify the signature, issuer, expiry and organization session version. POST /api/auth/logout clears the cookie and increments the version in MySQL, invalidating all active logins for that organization. GET /api/organizations/{organization_id}/logo uses the shared owner check. Future event queries must also filter by the authenticated organization.

Browser writes require the X-EventFlow-Request header with value 1. Axios adds it automatically. Cross-origin pages cannot submit this header without a successful preflight. The API has no cross-origin allowance. Preserve same-origin routing and do not enable permissive credentialed CORS. For a public deployment also set ingress request size limits and sign-in throttling, provision HTTPS and back up the uploads directory together with MySQL.

Verification on 10 December 2026 included a Chrome session at 390px width against Vite, FastAPI and the normal MySQL instance. Registration, login, refresh persistence, logo loading, logout and subsequent redirect passed. The generated test organization and logo were removed. Isolated API tests use temporary SQLite databases and generated credentials.

## Phase 02 walkthrough (Organization Dashboard & Event CRUD)

### Database schema (`backend/sql/002_events.sql`)
- `events` references `organizations(id)` via `organization_id` (`ON DELETE CASCADE`) with composite indexes `(organization_id, event_date, start_time)` and `(organization_id, status)`.
- Columns: `id`, `organization_id`, `name`, `description`, `category`, `event_date`, `start_time`, `end_time`, `event_type` (`online` or `offline`), `venue`, `online_event_url`, `organizer_name`, `contact_email`, `contact_phone`, `banner`, `logo`, `status` (defaults to `draft`), `created_at`, `updated_at`.
- Uploaded event banners and logos are converted to PNG under `backend/uploads/events` and served only via owner-checked API routes.

### Phase 02 API endpoints
- `GET /api/dashboard`: returns real organization totals (`total_events`, `active_events` counting only upcoming `published` events, `upcoming_count`, `past_count`, `total_registrations: 0`), chronological `upcoming_events` and `past_events`, and `recent_registrations: []`.
- `GET /api/events`: lists authenticated organization events with optional `?search=`, `?status=`, and `?scope=all|upcoming|past` filters.
- `POST /api/events`: creates a draft event (`multipart/form-data`), validating schedule (`end_time > start_time`), mode (`venue` required for offline; valid `http://`/`https://` `online_event_url` required for online), contact phone/email, and optional PNG/JPEG banner and logo.
- `GET /api/events/{id}`, `PUT /api/events/{id}`, `DELETE /api/events/{id}`: owner-scoped event detail, update (including replacing/removing media), and deletion (cross-organization access returns `404`).
- `GET /api/events/{id}/banner` and `GET /api/events/{id}/logo`: owner-scoped private media endpoints.

### Manual testing instructions
1. Sign in at `/login` and open `/dashboard` to verify real stat cards (`Total events`, `Active events`, `Total registrations`, `Past events`), upcoming/past lists, and the **Create event** quick action.
2. Open `/events/new`, fill **Basic Information**, **Date and Time**, **Location**, **Organizer Information**, and optional **Media** (banner/logo previews), and click **Save as Draft**.
3. On `/events`, test search, status filtering, **View** (`/events/{id}`), **Edit** (`/events/{id}/edit`), and **Delete** (confirmation modal).
4. Verify in MySQL Workbench (`SELECT id, organization_id, name, event_type, status FROM eventflow.events;`) that records persist under your organization and draft events do not inflate `active_events`.

### Assumptions & known limitations
- Draft events are intentionally excluded from `active_events`; publishing transitions arrive in Phase 05.
- Registration totals remain `0` and `recent_registrations` stays empty until participant registration is implemented.
- The 5-step event setup indicator (`Event Details` through `Publish`) marks steps 3–5 as upcoming placeholders. Optional bonus multi-image gallery and promotional video URL are deferred until core builders are complete.

## Phase 03 walkthrough (Event Landing Page Builder)

### Database schema (`backend/sql/003_event_landing_pages.sql`)
- `event_landing_pages` has a unique foreign key `event_id -> events(id) ON DELETE CASCADE`, storing `template`, `heading`, `subheading`, `description`, `highlights` (`JSON`), `banner`, `theme_settings` (`JSON`), `sections` (`JSON`), `created_at`, and `updated_at`.
- Landing page images are stored as PNGs under `backend/uploads/events` with an event-scoped prefix (`ev{event_id}_...`) and served only to the owning organization.

### Phase 03 API endpoints
- `GET /api/events/{event_id}/landing-page`: returns saved landing page configuration or sensible defaults generated from the event record without overwriting saved customizations.
- `PUT /api/events/{event_id}/landing-page`: validates heading, description, highlights, banner reference, safe 6-digit hex theme colors, predefined font family (`sans`, `serif`, `mono`), and all 7 section types (`about`, `schedule`, `speakers`, `sponsors`, `venue`, `faq`, `contact`), persisting array order and cleaning up orphaned landing images.
- `POST /api/events/{event_id}/landing-page/images` & `GET /api/events/{event_id}/landing-page/images/{filename}`: owner-checked image upload and retrieval for banners, about images, speaker photos, and sponsor logos.

### Manual testing instructions
1. Open an event from `/events` and click **Landing page** (`/events/{id}/landing-page`).
2. Edit heading, subheading, description, highlights, and upload a custom banner in the **Content** tab while watching the live preview update.
3. In **Sections**, add/remove items across About, Schedule, Speakers, Sponsors, Venue, FAQs, and Contact, and reorder sections with **Move up** / **Move down**.
4. In **Appearance**, change primary/background/text colors, font family (`sans`, `serif`, `mono`), and surface style, then click **Preview** (`/events/{id}/preview`) to view unsaved edits or **Save Changes** and refresh to confirm persistence.

### Assumptions & known limitations
- Two layout templates (`classic` and `modern`) are provided via safe React rendering (`LandingPageRenderer`); arbitrary HTML/CSS/JS injection is disallowed.
- Draft previews remain authenticated and restricted to the event owner; public URLs and real participant submission open in Phases 05–06.

## Phase 04 walkthrough (Dynamic Registration Form Builder)

### Database schema (`backend/sql/004_event_registration_forms.sql`)
- `event_registration_forms` has a unique foreign key `event_id -> events(id) ON DELETE CASCADE`, storing `fields` (`JSON`), `created_at`, and `updated_at`.
- Each field object keeps a stable `id`, `label`, `type`, `required` boolean, and `options` list (for choice types). Supported field types are all 9 PDF types: `short_text`, `long_text`, `email`, `phone`, `number`, `dropdown`, `radio`, `checkbox`, and `date`.

### Phase 04 API endpoints & backend validation
- `GET /api/events/{event_id}/registration-form`: returns saved configuration or editable initial defaults (`full_name`, `email`, `phone`) for the owning organization (`404` for non-owners, `401` when unauthenticated).
- `PUT /api/events/{event_id}/registration-form`: validates field IDs (unique, slug-safe), labels, types, deduplicated choice options, CSRF header (`X-EventFlow-Request: 1`), and persists the event's registration form in `event_registration_forms`.
- `validate_registration_answers(fields, answers)` in `backend/app/registration_forms.py` mirrors client validation (`validateRegistrationValues`) for required values, email format, 7–15 digit phone format, numeric values, ISO `YYYY-MM-DD` dates, and configured option membership (single choice for `dropdown`/`radio`, multi-select list for `checkbox`).

### Frontend routes & integration
- `/events/:eventId/registration-form` (`RegistrationFormBuilder`): Step 3 in the 5-step workflow (`WorkflowSteps`), pairing a **Form Fields** editor (left) with a live **Form Preview** powered by `DynamicRegistrationForm` (right) and **Validate Preview** testing without creating participant records.
- `LandingPageRenderer` automatically embeds `DynamicRegistrationForm` inside `#lp-register` whenever `registrationFields` is supplied (both in `LandingPageBuilder` and `LandingPagePreview`), inheriting the landing page's primary color and section order.

### Manual testing instructions
1. Open an event from `/events` and click **Form** (or step 3 **Registration Form** inside any event workflow page) to visit `/events/{id}/registration-form`.
2. Confirm initial editable defaults (`Full Name`, `Email`, `Phone`), click **Add Field**, test `dropdown`/`radio`/`checkbox` with custom options, toggle **Required field**, and test **Validate Preview** with empty required inputs, invalid email (`not-an-email`), and short phone (`123`).
3. Click **Save Form**, refresh the page to confirm MySQL persistence, then click **Page Preview** (`/events/{id}/preview`) and scroll to the registration section to confirm the saved fields appear inside the landing page theme.

### Assumptions & known limitations
- **Participant contact field identification (for Phases 06 & 08):** Stable default IDs (`full_name`, `email`, `phone`) identify primary attendee contact fields first; if an organizer renames or recreates those fields, participant search and confirmation emails can fall back to the first `email`-type field, first `phone`-type field, and first `short_text` field matching name keywords (`name`, `full name`).
- Preview validation runs purely client-side and never creates participant records; real ticket selection, public publishing, and participant submission arrive in Phases 05–06.
- File upload fields, conditional logic, drag-and-drop reordering, and custom min/max rules are intentionally excluded from core Phase 04 scope.

## Phase 05 walkthrough (Ticket Categories, Capacity & Public Publishing)

### Database schema (`backend/sql/005_tickets_and_publishing.sql`)
- `ticket_categories` has foreign key `event_id -> events(id) ON DELETE CASCADE`, storing `name`, `capacity`, `created_at`, and `updated_at`.
- `events` adds `slug` (`UNIQUE`), `max_registrations`, `registration_start_at`, `registration_end_at`, and `registration_closed`.

### Phase 05 API endpoints
- **Tickets & settings (authenticated, owner-checked):** `GET /api/events/{id}/tickets`, `GET/PUT /api/events/{id}/registration-settings`, `POST /api/events/{id}/tickets`, `PUT /api/events/{id}/tickets/{category_id}`, `DELETE /api/events/{id}/tickets/{category_id}`.
- **Publishing controls (authenticated, owner-checked):** `GET /api/events/{id}/publish-status`, `POST /api/events/{id}/publish`, `POST /api/events/{id}/unpublish`, `POST /api/events/{id}/registration-close`, `POST /api/events/{id}/registration-open`.
- **Public event & media (unauthenticated, published-only):** `GET /api/public/events/{slug}`, `GET /api/public/events/{slug}/logo`, and `GET /api/public/events/{slug}/images/{filename}` (drafts and unreferenced files return `404`; private org logos remain authenticated).

### Frontend routes & integration
- `/events/:eventId/tickets` (`TicketsPage`, Step 4): manage event capacity, start/end registration schedule, and free ticket categories.
- `/events/:eventId/publish` (`PublishPage`, Step 5): view real backend setup readiness, copy `/event/{slug}`, publish/unpublish, and close/reopen registrations independently.
- `/event/:slug` (`PublicEventPage`): renders `LandingPageRenderer` with organizer theme/sections, free ticket category selection with remaining seat counts, and `DynamicRegistrationForm`.

### Assumptions & known limitations
- **Stable public URL slug:** A unique readable `slug` is generated on event creation (with numeric suffixes on duplicates) and intentionally stays unchanged if the event name is edited later so shared links do not break.
- **Availability formula:** Category remaining seats are `min(category_capacity - category_registered, max_registrations - total_registered)` with `0` registrations counted until Phase 06 adds participant submissions. `compute_event_availability` and `validate_registration_eligibility` in `backend/app/tickets.py` prepare the exact check for transactional Phase 06 booking.
- **Public submission status:** Visitors can validate fields and select free ticket categories on `/event/{slug}`, while actual participant database storage and confirmation emails arrive in Phase 06. Paid tickets, pricing, QR codes, and discounts are excluded.

## Phase 06 walkthrough (Participant Registration, Confirmation Email & QR Ticket)

### Database schema (`backend/sql/006_registrations.sql`)
- `registrations` references `events(id)` and `ticket_categories(id)` (`ON DELETE CASCADE`), storing unique `registration_id` (`EF-YYYY-XXXXXXXX`), unguessable `receipt_token`, optional searchable `participant_name`, `participant_email`, `participant_phone`, historical `form_answers` (`JSON` containing normalized answers + field metadata snapshot), `email_status` (`sent`, `failed`, `not_configured`), `email_error`, and `(event_id, idempotency_key)` uniqueness to block accidental double-click/retry duplicates.

### Phase 06 API endpoints & concurrency locking
- `POST /api/public/events/{slug}/register`: unauthenticated participant signup inside a MySQL transaction using `SELECT ... FOR UPDATE` on `events` and `ticket_categories`, counting real saved rows, validating dynamic answers (rejecting unknown field IDs), saving historical field snapshots, and sending confirmation email after DB commit without rolling back on SMTP failure.
- `GET /api/public/registrations/{receipt_token}`: retrieves non-PII confirmation details using the unguessable `receipt_token` (`404` on predictable IDs/references).
- `GET /api/public/registrations/{receipt_token}/ticket.pdf`: generates an EventFlow-branded A5 PDF pass with optional event logo, participant name (if collected), registration reference, ticket category (`Free`), date/time, venue, and a QR code encoding only `EVENTFLOW:{registration_id}` (no email/phone embedded).

### SMTP configuration (`backend/.env.example`)
- Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_USE_TLS`, and `SMTP_USE_SSL` in `backend/.env` (works with Mailtrap sandbox or any standard SMTP server). Leaving `SMTP_HOST` empty accurately reports `not_configured` rather than falsely claiming `sent`.

### Frontend routes & dashboard updates
- `/event/:slug` (`PublicEventPage`) submits real registrations (`submission_key` prevents duplicate double-clicks) and navigates to `/registration/:receiptToken` (`ConfirmationPage`) with email delivery status and PDF download.
- `Dashboard`, `My Events`, `Event Details`, and `TicketsPage` now compute live `total_registrations`, `recent_registrations`, `registrations_count`, and remaining seats directly from saved MySQL rows.

### Assumptions & known limitations
- **Published email rule & field mapping:** Published events must keep at least one required `email`-type field in their Registration Form so confirmation emails always have a recipient. Name, email, and phone extraction uses stable field IDs (`full_name`, `email`, `phone`) and field types (`email`, `phone`) rather than editable display labels, storing `NULL` when optional name/phone are omitted.
- **Scope exclusions:** Full participant table, search/filters, and CSV export belong to Phase 07; attendance/QR check-in scanning and payment gateways remain excluded.

## Phase 07 walkthrough (Event Management Dashboard, Participant Management & Analytics)

### Phase 07 API endpoints (authenticated, owner-checked)
- `GET /api/events/{event_id}/statistics`: returns live event totals (`total_registrations`, `max_registrations`, `event_remaining`), per-category breakdowns respecting event-wide and category caps, recent registrations, and `registrations_over_time` daily counts (including zero-registration days).
- `GET /api/events/{event_id}/participants`: supports case-insensitive `search` (participant name, email, phone), `category_id` filter, and `reg_date` filter combined.
- `GET /api/events/{event_id}/participants/{participant_id}`: returns complete registration details including every submitted dynamic field with historical labels and multi-value checkboxes.
- `GET /api/events/{event_id}/participants/export`: exports filtered participants to CSV with dynamic form columns, proper RFC-4180 quoting (commas, quotes, newlines), and spreadsheet formula injection protection (`=`, `+`, `-`, `@`, tab, CR prefixed with `'`).
- `POST /api/events/{event_id}/cancel`: locks the event row, sets `status = 'cancelled'` and `registration_closed = True` (blocking public views and future bookings), and preserves all existing participant registration records.

### Frontend routes & chart bonus
- `/events/:eventId/manage` (`EventManagementPage`): header actions (**View Public Event** / **Preview Draft**, filtered **Export CSV**), 3 capacity cards, responsive SVG **Registrations Over Time** chart (`RegistrationsOverTimeChart`), **Ticket Category Breakdown**, **Event Management Actions** (with confirmation dialogs for **Cancel Event** and **Delete Event**), searchable/filterable **Registered Participants** table, and **Participant Details** modal.

### Event deletion vs. cancellation policy & known limitations
- **Cancel vs. Delete:** Cancelling an event (`POST /api/events/{id}/cancel`) removes public availability and prevents future registrations while preserving all participant records and CSV exports; deleting (`DELETE /api/events/{id}`) permanently removes the event, its uploaded media, and cascaded registration rows after confirmation.
- **Scope exclusions:** Attendance check-in / QR scanning, bulk email campaigns, Excel/PDF participant reports, and payment processing are intentionally omitted.

## Phase 08 walkthrough (Remaining PDF Bonus Features)

### Database schema (`backend/sql/007_bonus_features.sql`)
- Creates `admins` (`id`, `name`, `email` unique, `password_hash`, `session_version`, timestamps) for separate platform administrators.
- Adds `organizations.is_active` (`TINYINT(1) DEFAULT 1`) to enable account activation/deactivation with immediate session revocation.
- Adds `events.promo_video_url`, `events.gallery_images` (`JSON`), and `events.moderated_by_admin` (`TINYINT(1) DEFAULT 0`).
- **Entity relationships:** `organizations (1) -> (*) events`, `events (1) -> (0..1) event_landing_pages`, `events (1) -> (0..1) event_registration_forms`, `events (1) -> (*) ticket_categories`, `(events, ticket_categories) -> (*) registrations`, plus standalone `admins`.

### Implemented bonus features
1. **Multiple event images & promotional video URL (Module 3):** Up to 6 additional PNG/JPEG images per event (`gallery_images` stored in MySQL JSON) and validated `http(s)` `promo_video_url` in `EventForm`/`EventDetails`. Rendered responsively inside `LandingPageRenderer` (`#lp-media`) using safe YouTube/Vimeo embeds or links—hidden when empty.
2. **Multiple landing page templates (Module 4):** Selectable **Conference** (full-width dark banner + 2-column grid) and **Minimal** (clean light split hero + editorial single-column layout) templates with visual thumbnails in `LandingPageBuilder`, sharing all 7 section types, custom colors/fonts, `DynamicRegistrationForm`, and ticket selection.
3. **Drag-and-drop section ordering (Module 4):** HTML5 drag-and-drop with `⋮⋮` drag handles and visual drop indicator alongside preserved Up/Down accessibility buttons in `LandingPageBuilder`.
4. **File upload registration field (Module 5):** Supports `file` fields accepting PDF, PNG, and JPEG up to **5 MB** (`5 * 1024 * 1024` bytes), verified by extension, MIME type, size limit, and actual file header/Pillow image decoding. Submitted files live privately under `backend/uploads/registrations/`, failed/abandoned registrations unlink temp uploads cleanly, organizer-only download is served via `GET /api/events/{id}/participants/{pid}/files/{field_id}`, and CSV exports write `Uploaded: <filename>` without exposing private paths or URLs.
5. **Custom validation rules (Module 5):** Optional `min_length` / `max_length` for `short_text` / `long_text` fields and optional `min_value` / `max_value` for `number` fields, rejecting `min > max` on save and enforcing rules in both preview (`DynamicRegistrationForm`) and backend registration validation.
6. **Platform Admin Panel (Module 10):** Isolated admin authentication (`POST /api/admin/login`, `GET /api/admin/me`, `POST /api/admin/logout` using dedicated cookie `eventflow_admin_session` and `role="admin"` JWT claim—rejected by org APIs and vice versa) with protected routes `/admin/login`, `/admin/dashboard`, `/admin/organizations`, and `/admin/events`.
   - **Organization deactivation policy:** Deactivating an organization marks `is_active = False`, bumps `session_version` to invalidate existing cookies immediately, blocks org APIs and new logins (`403`), hides the organization's public event pages (`404`), and blocks new public registrations while preserving existing records.
   - **Event takedown policy:** Taking down an event (`POST /api/admin/events/{id}/takedown`) sets `status = 'taken_down'` and `moderated_by_admin = True`, removes public access (`404`), blocks new registrations, preserves participant records, and returns `403` if the organizer attempts to republish or reopen registration without an admin restore (`POST /api/admin/events/{id}/restore`).

### Creating a Platform Administrator
Public admin registration is intentionally disabled. Seed or update an admin account securely from `backend/`:

```powershell
.\.venv\Scripts\python.exe -m app.create_admin --email admin@example.com --name "Platform Admin"
```

Alternatively, optionally configure `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` in `backend/.env` (never commit real secrets to Git).

### Features intentionally out of scope
- Paid ticketing, promo codes, payment gateways, and refund flows (all EventFlow tickets are free as specified).
- QR attendance check-in scanning, participant portal accounts, conditional form branching, and regex builders.
