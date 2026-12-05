from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.models import Base


def _database_url() -> str:
    settings = get_settings()
    if settings.database_url:
        if settings.database_url.startswith("postgres://"):
            return "postgresql+psycopg://" + settings.database_url[len("postgres://"):]
        if settings.database_url.startswith("postgresql://"):
            return "postgresql+psycopg://" + settings.database_url[len("postgresql://"):]
        return settings.database_url
    return "sqlite+pysqlite:///" + str(
        (Path(__file__).resolve().parent.parent / "devpilot.db").resolve()
    )


engine = create_engine(
    _database_url(),
    connect_args={"check_same_thread": False} if _database_url().startswith("sqlite") else {},
)

if _database_url().startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def enable_sqlite_foreign_keys(dbapi_connection, connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_db() -> None:
    Base.metadata.create_all(bind=engine)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
