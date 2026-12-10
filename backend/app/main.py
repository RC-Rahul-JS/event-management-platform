from fastapi import FastAPI

from app.errors import install_handlers
from app.health import router
from app.organizations import router as organization_router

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
