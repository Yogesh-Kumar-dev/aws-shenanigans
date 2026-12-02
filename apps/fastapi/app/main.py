"""FastAPI entry point.

Run locally:   uvicorn app.main:app --reload
Swagger UI:    http://localhost:8000/api/docs
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI

from app.config import get_settings
from app.repositories import Repository, build_repository
from app.routers import comments, tasks


def create_app(repository: Repository | None = None) -> FastAPI:
    """App factory. Tests pass their own repository; otherwise settings decide."""
    settings = get_settings()
    logging.basicConfig(level=settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.repository = repository or build_repository(settings)
        logging.getLogger(__name__).info("Storage backend: %s", settings.storage)
        yield

    app = FastAPI(
        title="Tasks CRUD API (FastAPI)",
        version="1.0.0",
        description="Same Tasks → Comments API as apps/node, served by FastAPI on EC2.",
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )

    api = APIRouter(prefix="/api")
    api.include_router(tasks.router)
    api.include_router(comments.router)
    app.include_router(api)

    @app.get("/health", tags=["Ops"])
    def health() -> dict[str, str]:
        """Liveness check for Docker / load balancers. Does not touch storage."""
        return {"status": "ok", "storage": settings.storage}

    return app


app = create_app()
