from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.ai import router as ai_router
from app.api.v1 import router as v1_router
from app.core.config import get_settings
from app.core.security import LocalRequestGuard
from app.db import init_db

settings = get_settings()

app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(LocalRequestGuard)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(v1_router)
app.include_router(ai_router)


@app.on_event("startup")
def startup_database() -> None:
    init_db()
