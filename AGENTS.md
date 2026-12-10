# EventFlow contributor guide

Read the six-page Event Platform Hiring Assignment (8 December 2026). Work individually. The priority is a working organizer-to-visitor registration flow. Prioritize the landing page and dynamic form builders. Complete core modules before feasible bonuses. Use docs/REQUIREMENTS.md as the single assignment and progress checklist.

- Implement only the approved phase. Stop before Phase 01 until the owner approves. Never stage, commit or push without review and approval. Never rewrite history or force-push.
- Write original, readable code the candidate can explain and modify live. Use meaningful names, small modules, simple reusable components and one FastAPI application. Preserve working behavior unless a scoped change requires otherwise.
- Use JavaScript React, Vite, Tailwind, Axios, React Router and ordinary React hooks. Validate inputs in the UI and on the server. Provide accessible responsive screens, loading, empty, error and success states. Connect actions to real functionality.
- Use Python venv, pip, requirements.txt, FastAPI, Pydantic, SQLAlchemy, PyMySQL and MySQL. Keep uploads local in development. Later use JWT with secure HttpOnly cookies, secure password hashing, CSRF protection for cookie-authenticated writes, organization-scoped authorization and SMTP confirmations.
- Use native MySQL JSON for future builder configurations. Preserve submitted answers when forms change. Start with up/down ordering. Use InnoDB transactions and consistent row locking to prevent overbooking.
- Keep secrets out of source, logs and screenshots. Provide env examples with placeholders. Never commit actual environment files.
- Add dependencies only for a clear need. No global state framework, form framework, UI generator, containers or distributed infrastructure for this assignment.
- Run relevant checks before reporting results. Separate unit tests from integration checks. Record assumptions and known limitations in README.md and update the checklist with actual evidence.
