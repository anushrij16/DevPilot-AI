from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.ai import router as ai_router
from app.api.v1 import router as v1_router
from app.core.config import get_settings
from app.db import init_db

settings = get_settings()

app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(v1_router)
app.include_router(ai_router)


@app.middleware("http")
async def restrict_to_local_development(request: Request, call_next):
    client_host = request.client.host if request.client else ""
    if client_host not in {"127.0.0.1", "::1", "testclient"}:
        return JSONResponse(
            status_code=403,
            content={"detail": "DevPilot is restricted to local single-user development until authentication is implemented"},
        )
    return await call_next(request)


@app.on_event("startup")
def startup_database() -> None:
    init_db()
