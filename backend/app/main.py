from fastapi import FastAPI

from app.admin import router as admin_router
from app.admin import seed_admin_from_env
from app.auth import router as auth_router
from app.dashboard import router as dashboard_router
from app.errors import error, install_handlers
from app.events import router as events_router
from app.health import router
from app.landing_pages import router as landing_pages_router
from app.management import router as management_router
from app.organizations import router as organization_router
from app.publishing import router as publishing_router
from app.registration_forms import router as registration_forms_router
from app.registrations import router as registrations_router
from app.tickets import router as tickets_router

app = FastAPI(
    title="EventFlow",
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
    swagger_ui_oauth2_redirect_url=None,
)
install_handlers(app)
app.include_router(router)


app.include_router(organization_router)

app.include_router(auth_router)

app.include_router(events_router)

app.include_router(dashboard_router)

app.include_router(landing_pages_router)

app.include_router(registration_forms_router)

app.include_router(tickets_router)

app.include_router(publishing_router)

app.include_router(registrations_router)

app.include_router(management_router)

app.include_router(admin_router)
seed_admin_from_env()


@app.middleware("http")
async def protect_browser_writes(request, call_next):
    # Browsers require CORS preflight for custom headers. No cross-origin
    # origins are allowed, so foreign sites cannot make credentialed writes.
    if (
        request.url.path.startswith("/api/")
        and request.method
        not in {
            "GET",
            "HEAD",
            "OPTIONS",
        }
        and request.headers.get("X-EventFlow-Request") != "1"
    ):
        return error(403, "csrf", "Request origin could not be verified.")
    response = await call_next(request)
    if request.url.path.startswith(
        (
            "/api/auth/",
            "/api/organizations/",
            "/api/events",
            "/api/dashboard",
            "/api/admin/",
            "/api/public/registrations/",
        )
    ) or (
        request.url.path.startswith("/api/public/events/")
        and "/images/" not in request.url.path
        and not request.url.path.endswith("/logo")
    ):
        response.headers["Cache-Control"] = "no-store"
    return response
