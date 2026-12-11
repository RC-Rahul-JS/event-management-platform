# Assignment coverage

The 8 December 2026 brief defines nine core modules, a bonus admin panel and UI requirements across all screens. The table maps each module to observable behavior and its main automated coverage. Test filenames refer to [backend/tests](../backend/tests). The frontend suite is in [App.test.jsx](../frontend/src/App.test.jsx).

## Core workflow

| Module | Implemented behavior | How to verify |
|---|---|---|
| 1 · Organizations | Name, email, phone, password, logo and description. Sign in, sign out and organization-scoped access. | `test_organizations.py` covers duplicate emails, password hashing, cookies, protected requests and logos. Try a second owner against private event data. |
| 2 · Dashboard | Total and active events, total and recent registrations, upcoming and past events, and a create action. | `test_events.py` and `test_registrations.py`. Compare totals before and after a visitor signs up. |
| 3 · Event creation | Draft, edit and delete. Set name, description, category, date, times, online link or venue, organizer and contact details. Upload a banner and logo. | `test_events.py`. Try reversed times, an invalid URL and invalid media. |
| 4 · Landing page | Edit headings, description, highlights, images, colors and fonts. Add, remove or move About, Schedule, Speakers, Sponsors, Venue, FAQ and Contact sections. Preview a draft privately. | `test_landing_pages.py`. Save an FAQ and compare the preview with the published page. |
| 5 · Form builder | Add or remove required and optional short text, long text, email, phone, number, dropdown, radio, checkbox and date fields. Customize options and validate input on both sides. Embed the form on the public page. | `test_registration_forms.py` and `test_registrations.py`. Add a required College dropdown. Try a blank value and then check the saved answer after a form edit. |
| 6 · Free tickets | Multiple categories, per-category and overall limits, registration window, remaining places and automatic closure at capacity or expiry. | `test_tickets_and_publishing.py` and `test_registrations.py`. Try a full category, a closed window and a repeated submission. |
| 7 · Publishing | Readable unique URL, published-only public page and media, no visitor login. Publish, unpublish, close or reopen registration. | `test_tickets_and_publishing.py`. Compare the anonymous page when closed and unpublished. |
| 8 · Registration | Save a unique ID, selected category and snapshot of every answer. Display confirmation and send email by SMTP when configured. | `test_registrations.py`. Check the receipt, SMTP capture, delivery failure and preserved answers. |
| 9 · Event management | Totals, category counts, seats remaining, participant details, search by name/email/phone, category and date filters, filtered CSV, edit and publication controls, cancellation or deletion. | `test_management.py`. Search for one participant, open details and compare the filtered CSV. |
| 11 · User experience | Responsive navigation, step-by-step setup, client and server validation, loading, empty, success and error states. | Frontend suite and [browser checks](qa/NAVIGATION_AND_ACCESS_AUDIT.md). |

## Bonus coverage

- **Admin panel (10)** — separate authentication, platform totals, organization and event lists, activation, deactivation, takedown and restoration. See `test_bonus.py`.
- **Event media and design** — gallery images and a promotional video link, Conference and Minimal templates, drag-and-drop ordering plus up/down controls.
- **Forms** — private PDF, PNG or JPEG uploads up to 5 MB, length constraints and numeric ranges.
- **Registration and analytics** — downloadable QR ticket PDF and a registrations-by-day chart. The QR contains a reference without personal contact details.

## Verification record · 11 December 2026

| Scope | Result |
|---|---|
| Automated | 34 pytest and 20 Vitest tests passed. Ruff, ESLint and the Vite production build passed. Three dependency warnings remain in pytest. |
| Browser walkthrough | Chrome, real Vite and FastAPI processes, disposable SQLite data. Registered an organization, created a draft, checked the Minimal preview uses one column, saved a Conference page and required College dropdown, configured two seats and published. A separate visitor registered. The organizer found the submitted college and exported a CSV containing the visitor and pass. A local SMTP capture received the confirmation. |
| Admin layout | Signed in and loaded Overview, Organizations and Events at 1440, 768 and 390 px. No page-level horizontal overflow. The drawer opened and closed with Escape at both smaller widths. |
| Earlier local MySQL checks | MySQL 8.0.45 readiness through SQLAlchemy and PyMySQL, schema application, JSON persistence, ownership checks and moderation were recorded during development. A six-request race for two seats produced two bookings and four HTTP 409 responses. The latest isolated browser run does not retest InnoDB locking. |

## Reviewer handoff

The [README](../README.md) includes setup, account provisioning, schema, design choices and known limits. The [demo walkthrough video](https://youtu.be/n8JJwAQrnRE) covers the main flow with fictional records. Live hosting is optional and has not been verified. Real inbox delivery depends on the configured SMTP provider.
