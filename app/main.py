from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes_health import router as health_router
from app.api.routes_reports import router as reports_router
from app.api.routes_routing import router as routing_router
from app.api.routes_scenarios import router as scenarios_router
from app.config import get_settings
from app.database import init_db

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("citytwin.api")


@asynccontextmanager
async def lifespan(_: FastAPI):
    connected = init_db()
    if connected:
        logger.info("Database connected and schema initialized.")
    else:
        logger.warning(
            "Database is unreachable at startup. Health endpoint will report 'degraded' "
            "and scenario endpoints will return HTTP 503 until database is running."
        )
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=(
            "Deterministic traffic planning simulation API with NetworkX corridor routing, "
            "PostgreSQL/SQLAlchemy scenario persistence, What-If comparison, CSV reports, "
            "and scikit-learn congestion forecasting (synthetic simulation data). "
            "Not a live city monitoring or signal-control system."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    api_prefix = "/api/v1"
    app.include_router(health_router, prefix=api_prefix)
    app.include_router(routing_router, prefix=api_prefix)
    app.include_router(scenarios_router, prefix=api_prefix)
    app.include_router(reports_router, prefix=api_prefix)

    @app.get("/")
    def root() -> dict:
        return {
            "service": settings.app_name,
            "version": "1.0.0",
            "mode": "simulation",
            "docs": "/docs",
            "health": "/api/v1/health",
        }

    return app


app = create_app()
