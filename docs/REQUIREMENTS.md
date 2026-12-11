# Assignment and progress checklist

Source: Event Platform Hiring Assignment, 8 December 2026, all six pages. All core modules (1–9, 11) and all PDF bonus modules/features (multiple event images & promo video, landing page templates, drag-and-drop section ordering, file upload fields, custom min/max validation rules, downloadable QR ticket, registrations-over-time chart, and Module 10 Platform Admin Panel) are implemented and verified.

## Phase 00 • verified 10 December 2026

- [x] Responsive React shell, overview, service checks, retry and unknown-route handling.
- [x] FastAPI liveness, SQLAlchemy/PyMySQL readiness, structured errors and env example.
- [x] Standard Python venv and pip installation. pip check found no broken requirements.
- [x] Frontend lint, Vitest (3 passed) and production build. Backend Ruff and Pytest (4 passed, one Starlette test-client deprecation warning).
- [x] Separate integration check used a new local MySQL 8.0.45 instance, an eventflow database and a dedicated TCP application account. Vite forwarded GET /api/ready to Uvicorn, which executed SELECT 1 and returned HTTP 200 with status ready. The temporary server was shut down. The user's normal MySQL service and credentials were left untouched.
- [x] Owner approved simplified Phase 00. Final inventory matches the React/FastAPI/MySQL stack. No Compose, uv lock, Alembic baseline, shadcn configuration or query-state dependency remains.
- [x] Rechecked both linters, 3 frontend tests, 4 backend tests, pip check and production build. Confirmed actual env files and backend/.venv are ignored. Both env examples are eligible for Git.
- [x] Both dev servers started; /status and proxied /api/health returned HTTP 200.
- [x] Normal MySQL verification. SQLAlchemy and PyMySQL queried VERSION() and DATABASE() on the existing application connection. Confirmed MySQL 8.0.45 and the eventflow database. Direct and proxied /api/ready both returned HTTP 200 with status ready.

## Phase 01 verification

- [x] Created the organizations schema on local MySQL, ran the SQL twice and compared the resulting columns with the ORM.
- [x] Validated registration, case-insensitive duplicate email rejection, Argon2id hash verification, logo decoding and file size restrictions.
- [x] Verified sign-in, bad credentials, anonymous access denial, invalid cookie handling, HttpOnly session cookies, CSRF rejection, cross-owner denial and logout revocation.
- [x] Chrome verified mobile-width signup, login, reload, logo rendering, logout and protected redirect against real MySQL. Test records were cleaned up.
- [x] Final backend checks: 10 Pytest tests passed, Ruff passed and pip check found no broken requirements. One Starlette test-client deprecation warning remains. Frontend checks: 5 Vitest tests passed, ESLint passed and Vite production build succeeded.

## Phase 02 verification

- [x] Applied `backend/sql/002_events.sql` to local MySQL `eventflow` and verified all 19 columns (`events` table with `organization_id` FK and indexes) alongside untouched existing `organizations` records.
- [x] Verified event creation (`status = draft`), editing, deletion, banner/logo upload & serving, schedule/URL/phone/image validation, search/status filtering, dashboard counts (excluding drafts from `active_events`), and cross-organization `404` isolation against both SQLite unit tests and an isolated MySQL integration smoke run (temporary smoke records cleaned up).
- [x] Backend checks: `ruff check app tests` and `ruff format --check app tests` passed; `14` Pytest tests passed (1 Starlette `httpx`/`httpx2` deprecation warning).
- [x] Frontend checks: `eslint .` passed, `7` Vitest tests passed, and `vite build` succeeded (110 modules transformed).

## Phase 03 verification

- [x] Applied `backend/sql/003_event_landing_pages.sql` to local MySQL `eventflow` and verified `event_landing_pages` (`event_id` unique FK + JSON columns).
- [x] Verified default landing page hydration, custom heading/description/highlights, all 7 editable section types (`about`, `schedule`, `speakers`, `sponsors`, `venue`, `faq`, `contact`), section reordering, theme colors/fonts validation, image uploads/cleanup, `LandingPageRenderer` live & full-page owner draft preview, and cross-organization `404` isolation against SQLite unit tests and an isolated MySQL integration smoke run.
- [x] Backend checks: `ruff check app tests` and `ruff format --check app tests` passed; `17` Pytest tests passed (1 Starlette `httpx`/`httpx2` deprecation warning).
- [x] Frontend checks: `eslint .` passed, `9` Vitest tests passed, and `vite build` succeeded (112 modules transformed).

## Phase 04 verification

- [x] Applied `backend/sql/004_event_registration_forms.sql` to local MySQL `eventflow` and verified `event_registration_forms` (`id`, unique `event_id` FK -> `events.id`, `fields` JSON, `created_at`, `updated_at`).
- [x] Verified editable defaults (`full_name`, `email`, `phone`), all 9 field types (`short_text`, `long_text`, `email`, `phone`, `number`, `dropdown`, `radio`, `checkbox`, `date`), custom choice options, client/server validation (`validateRegistrationValues` & `validate_registration_answers`), CSRF + cross-organization `404` isolation, persistence across refresh, and automatic `DynamicRegistrationForm` integration inside `LandingPageRenderer` (`#lp-register`).
- [x] Verified live `GET`/`PUT /api/events/{id}/registration-form`, MySQL persistence (`JSON_LENGTH(fields)`), and cross-org `404` against running Uvicorn + local MySQL `eventflow` (temporary smoke records cleaned up).
- [x] Backend checks: `ruff check app tests` and `ruff format --check app tests` passed; `21` Pytest tests passed (1 Starlette `httpx`/`httpx2` deprecation warning).
- [x] Frontend checks: `eslint .` passed, `11` Vitest tests passed, and `vite build` succeeded (114 modules transformed).

## Phase 05 verification

- [x] Applied `backend/sql/005_tickets_and_publishing.sql` to local MySQL `eventflow` (`ticket_categories` table + `events.slug` unique index and registration settings columns) while keeping existing organization and event records intact.
- [x] Verified free ticket category CRUD, duplicate/non-positive validation, event-wide cap (`min(category_remaining, event_remaining)`), registration date window and manual closure enforcement, unique stable public slugs, backend publish readiness validation, unauthenticated `/event/{slug}` + published-only public media access, unpublished `404` protection, and cross-organization `404` isolation.
- [x] Backend checks: `ruff check app tests` and `ruff format --check app tests` passed; `25` Pytest tests passed (1 Starlette `httpx`/`httpx2` deprecation warning).
- [x] Frontend checks: `eslint .` passed, `13` Vitest tests passed, and `vite build` succeeded.

## Phase 06 verification

- [x] Applied `backend/sql/006_registrations.sql` to local MySQL `eventflow` and verified `registrations` (`registration_id`, `receipt_token`, `form_answers` JSON snapshot, `email_status`, `idempotency_key` unique index) alongside untouched existing records.
- [x] Verified public registration without login, full dynamic answer snapshot preservation across later form edits, idempotency protection, unguessable `receipt_token` protection, invalid/closed/window/capacity rejections, 6-thread concurrent MySQL `SELECT ... FOR UPDATE` last-seat race (`2` succeeded, `4` rejected with `409`), live dashboard/ticket remaining seat updates, real local TCP SMTP delivery capture + failure preservation, and PDF QR ticket generation (`%PDF-`, opaque reference only).
- [x] Backend checks: `ruff check app tests` and `ruff format --check app tests` passed; `28` Pytest tests passed.
- [x] Frontend checks: `eslint .` passed, `15` Vitest tests passed, and `vite build` succeeded (`118` modules transformed).

## Phase 07 verification

- [x] Verified per-event statistics (`GET /api/events/{id}/statistics`), category & event-wide remaining seats, daily `registrations_over_time` chart (including zero-registration days and empty states), case-insensitive search (name/email/phone), ticket category & registration date filters, historical dynamic participant details (`GET /api/events/{id}/participants/{pid}`), filtered CSV export with RFC-4180 quoting and spreadsheet formula neutralization (`=`, `+`, `-`, `@`), `POST /api/events/{id}/cancel` record preservation, and cross-organization `404` isolation.
- [x] Backend checks: `ruff check app tests` and `ruff format --check app tests` passed; `30` Pytest tests passed.
- [x] Frontend checks: `eslint .` passed, `16` Vitest tests passed, and `vite build` succeeded.

## Phase 08 verification

- [x] Applied `backend/sql/007_bonus_features.sql` to local MySQL `eventflow` (`admins` table, `organizations.is_active`, `events.promo_video_url`, `events.gallery_images`, `events.moderated_by_admin`) while keeping existing organization, event, and participant records intact.
- [x] Verified multi-image gallery uploads/removals and HTTP/HTTPS `promo_video_url` validation + conditional rendering, selectable `Conference` and `Minimal` responsive landing page templates, HTML5 drag-and-drop + Up/Down section reordering, private PDF/PNG/JPEG `file` registration fields (5 MB max, orphan cleanup on failure, organizer-only download, non-leaking CSV cells), custom text `min_length`/`max_length` & number `min_value`/`max_value` rules, QR PDF (`EVENTFLOW:{registration_id}` with zero PII) + chart timeline, and Platform Admin Panel (`/admin/*`) login isolation, org deactivation (revoking sessions & blocking public pages), and event takedown/restore.
- [x] Verified against live local MySQL + FastAPI (`phase08_live_smoke.py`), then cleaned temporary smoke rows and temporary files cleanly (`orgs=2`, `events=1`).
- [x] Backend checks: `ruff check app tests` and `ruff format --check app tests` passed; `33` Pytest tests passed.
- [x] Frontend checks: `eslint .` passed, `19` Vitest tests passed, and `vite build` succeeded (`120` modules transformed).

## Core modules and acceptance checks

| Module | Deliverable and how to check it |
|---|---|
| [x] 1. Organizations | Sign up with organization name, email, phone, password, logo and description. Login, logout, private dashboard and server-side ownership checks are verified for profiles/logos. Extend isolation tests to events, participants and exports when those modules exist. |
| [x] 2. Organization dashboard | Real backend summary (`GET /api/dashboard`) computes live `total_events`, `active_events` (published upcoming only), chronological `upcoming_events` and `past_events`, live `total_registrations`, and `recent_registrations`, with quick **Manage**, **View**, and **Create event** actions. |
| [x] 3. Event creation | Implemented `POST/GET/PUT/DELETE /api/events` and `/events`, `/events/new`, `/events/{id}`, `/events/{id}/edit` covering `name`, `description`, `category`, `event_date`, `start_time`, `end_time`, `event_type` (`online`/`offline`), `venue`, `online_event_url`, `organizer_name`, `contact_email`, `contact_phone`, optional `banner` and `logo` uploads, and full client/server validation. |
| [x] 4. Landing page builder • highest priority | Implemented `event_landing_pages`, `GET/PUT /api/events/{id}/landing-page`, image upload/serving endpoints, `LandingPageBuilder` (`/events/{id}/landing-page`), `LandingPagePreview` (`/events/{id}/preview`), and reusable `LandingPageRenderer` with `classic`/`modern` templates, all 7 editable section types, up/down reordering, safe hex colors/fonts, and owner-only draft preview. Public comparison follows Phase 05 publishing. |
| [x] 5. Dynamic form builder • high priority | Implemented `event_registration_forms`, `GET/PUT /api/events/{id}/registration-form`, `RegistrationFormBuilder` (`/events/{id}/registration-form`), `DynamicRegistrationForm`, and `validate_registration_answers` supporting all 9 field types (`short_text`, `long_text`, `email`, `phone`, `number`, `dropdown`, `radio`, `checkbox`, `date`), custom options, required/email/phone/number/date/choice validation, and automatic embedding inside `LandingPageRenderer` (`#lp-register`). Public submission & historical-answer verification follow Phase 05–06. |
| [x] 6. Tickets and capacity | Implemented `ticket_categories`, `GET /api/events/{id}/tickets`, `GET/PUT /api/events/{id}/registration-settings`, `POST/PUT/DELETE /api/events/{id}/tickets`, `TicketsPage` (`/events/{id}/tickets`), and reusable `compute_event_availability`/`validate_registration_eligibility` enforcing free categories, event cap, per-category cap, and date windows. Concurrent final-seat booking races follow Phase 06 submission. |
| [x] 7. Publishing | Implemented unique stable event `slug`, `GET /api/events/{id}/publish-status`, `POST /api/events/{id}/publish|unpublish|registration-close|registration-open`, `PublishPage` (`/events/{id}/publish`), and unauthenticated `GET /api/public/events/{slug}` (+ published-only media) with `PublicEventPage` (`/event/{slug}`) integrating ticket category selection and `DynamicRegistrationForm`. |
| [x] 8. Participant registration | Implemented `registrations`, `POST /api/public/events/{slug}/register` with MySQL row-level locking, dynamic validation + historical answer snapshot, `GET /api/public/registrations/{receipt_token}`, `ConfirmationPage` (`/registration/{token}`), SMTP confirmation email (`mailer.py`), live `Dashboard` & `TicketsPage` registration counts, and downloadable PDF QR ticket (`ticket_pdf.py`, `EVENTFLOW:{registration_id}` with no PII). |
| [x] 9. Event dashboard | Implemented `EventManagementPage` (`/events/{id}/manage`), `GET /api/events/{id}/statistics`, `GET /api/events/{id}/participants` (search by name/email/phone + ticket category & date filters), `GET /api/events/{id}/participants/{pid}`, filtered CSV export (`/participants/export`) with formula-injection neutralization, `POST /api/events/{id}/cancel`, and edit/publish/unpublish/close/delete management controls. |
| [x] 11. UI/UX across screens | Verified responsive mobile/tablet/desktop layouts, keyboard/focus dialogs, step-by-step event creation, client/server validation, loading, empty, success, and error states across workspace, builder, public, and admin screens. |

## Bonus and submission

- [x] Module 10: separate admin login (`/admin/login`), platform totals (`/admin/dashboard`), organization activate/deactivate (`/admin/organizations` with immediate session revocation and public blocking), and event takedown/restore (`/admin/events` blocking organizer republish bypass).
- [x] All PDF bonuses implemented: extra gallery images & promo video URL, `Conference` & `Minimal` landing templates, drag-and-drop section ordering, private PDF/PNG/JPEG file upload fields (5 MB max), custom min/max length & number rules, downloadable PDF QR ticket (`ticket_pdf.py`), and registrations-over-time SVG chart.
- [x] Individual original work documented clearly with setup, schema walkthrough, admin seeding CLI (`python -m app.create_admin`), `.env.example` templates (zero secrets committed), and explicit scope/policy assumptions in `README.md`.
- [x] Final local verification complete (`ruff`, `pytest -v`, `eslint .`, `vitest`, `vite build`, live MySQL smoke checks). Ready for final deployment / push & 3–5 minute demo video before December 11, 2026 submission.

## Final reviewer run

- A real Chrome session registered an organization, saved a draft, edited the landing page FAQ, added a required College dropdown, configured a two-seat Student Pass, published, and registered an anonymous visitor. The organizer inspected the answers and downloaded a filtered CSV. Its contents and confirmation email delivery to a loopback SMTP sandbox were verified.
- The 3:12 narrated and captioned walkthrough is included in docs/demo/EventFlow-demo.mp4. The browser used fictional demo records. No external email was sent.
- Final automated checks: 34 backend tests and 19 frontend tests passed. Ruff, ESLint and the production build passed. Three non-failing backend dependency warnings remain.
- Local reviewer accounts can be provisioned with app.reviewer_setup after applying the schema. No real passwords are published. A public app deployment is optional and is not included.

## Admin dashboard & navigation audit (11 December 2026)

- [x] Expanded Admin Overview (`/admin/dashboard`) with 5 real database-driven metric cards, Organization Status Donut Chart, Event Status Bar Chart, Recent Organizations, Recent Events, and mobile `<dialog>` navigation drawer.
- [x] Upgraded Admin Organizations (`/admin/organizations`) and Admin Events (`/admin/events`) with search, status/moderation filters, secure thumbnail/logo routes, organization/event detail modals (zero participant PII), conditional `Open Public`, and moderation confirmation dialogs.
- [x] Completed full route and button audit recorded in `docs/qa/NAVIGATION_AND_ACCESS_AUDIT.md`: scrollable sidebars with accessible Sign out buttons, unified status-aware `More ▾` action menu on `My Events`, recent registration links on Dashboard, `EventStepFooter` + unsaved leave guards across Steps 1–5, and explicit `taken_down` controls hiding broken public/publish links.
- [x] Final automated verification after audit changes: `ruff check` & `ruff format --check` clean, `34` backend Pytest tests passed (3 non-failing deprecation/FPDF warnings), ESLint clean (`0` errors), `20` frontend Vitest tests passed, Vite production build succeeded (`120` modules), and live Vite-proxy → FastAPI → local MySQL E2E admin/moderation verification passed (`CLEANUP_OK orgs=2 events=1`).
- [ ] Organization Team Access (`organization_members` / multi-member accounts) intentionally deferred per user instruction to keep existing owner accounts and MySQL schema stable prior to submission.
- [ ] Live Chrome DevTools visual pass pending user enabling `chrome://inspect/#remote-debugging` (`DevToolsActivePort` absent during this run).
