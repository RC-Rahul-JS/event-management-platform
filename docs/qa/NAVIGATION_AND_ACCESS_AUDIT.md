# Navigation and access review

11 December 2026 · [Assignment coverage](../REQUIREMENTS.md) · [Local setup](../../README.md#local-setup)

## Route map

| Audience | Route | Expected behavior |
|---|---|---|
| Visitors | `/register`, `/login` | Create an organization or sign in. Administrator login has its own entry point. |
| Visitors | `/event/:slug` | Show only a published event owned by an active organization. Closed events stay visible. Registration requires an available ticket and an open window. |
| Receipt holder | `/registration/:receiptToken` | Show confirmation and ticket download. Treat this URL as private. |
| Anyone | `/status` | Check API health and database readiness. |
| Organizer | `/`, `/dashboard` | Redirect to the dashboard or sign-in screen. Recent registrations link to the relevant event. |
| Organizer | `/events`, `/events/new`, `/events/:eventId` | Search and filter events, create a draft, view details or open the status-aware More menu. |
| Owner | `/events/:eventId/edit` | Edit details and media. Save before leaving the editor. |
| Owner | `/events/:eventId/landing-page`, `/events/:eventId/preview` | Configure sections and theme. Draft preview does not accept registrations. |
| Owner | `/events/:eventId/registration-form` | Edit questions and validate a preview without allocating seats. |
| Owner | `/events/:eventId/tickets`, `/events/:eventId/publish` | Set capacity and dates, inspect readiness, publish and copy the public link. |
| Owner | `/events/:eventId/manage` | Inspect statistics, filter the participant list, open details and export matching rows. |
| Administrator | `/admin/login`, `/admin/dashboard` | Separate sign-in, aggregate metrics, status breakdowns and recent records. |
| Administrator | `/admin/organizations`, `/admin/events` | Search, filter and inspect records. Moderation actions require confirmation. |
| Anyone | Unknown route | Show a recovery link to the dashboard. |

## Server-side boundaries

- Organizer and administrator sessions use different cookies. The API checks roles and session versions. State-changing calls require the `X-EventFlow-Request` header.
- Ownership checks apply to events, builder data, tickets, participants, private files and exports. Requests for another organizer's resources return 404.
- Deactivating an organization invalidates its active sessions, blocks login and hides its public events. Takedown prevents republishing or reopening registration until an administrator restores the event to draft.
- Admin detail views summarize organizations and events. Individual registration answers stay in the owning organization's workspace.

## Checks performed

In an isolated Chrome run, an organizer published a fictional event and a separate anonymous visitor registered. The organizer found the participant's custom answer and downloaded a filtered CSV. A separate administrator session loaded the overview and both lists with those records.

| Width | Overview | Organizations | Events | Navigation |
|---|---|---|---|---|
| 1440 px | Pass | Pass | Pass | Desktop sidebar |
| 768 px | Pass | Pass | Pass | Drawer opened and Escape dismissed it |
| 390 px | Pass | Pass | Pass | Drawer opened and Escape dismissed it |

All nine admin page checks had zero document-level horizontal overflow. No uncaught page errors occurred in that admin session. This run used SQLite and a local SMTP capture. Moderation and ownership tests are in [the backend suite](../../backend/tests).
