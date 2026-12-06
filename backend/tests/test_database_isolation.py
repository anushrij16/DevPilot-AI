from pathlib import Path

import pytest
from sqlalchemy import create_engine

from app.db import get_db
from app.main import app


def test_application_uses_unique_temporary_database_and_override(
    test_database_engine,
    test_database_guard,
) -> None:
    database_path = test_database_guard(test_database_engine)

    assert database_path.name == "devpilot-test.sqlite3"
    assert database_path.parent.name.startswith("devpilot-pytest-")
    assert get_db in app.dependency_overrides
    assert "backend" not in database_path.parts


def test_guard_rejects_non_isolated_database_without_opening_it(
    tmp_path: Path,
    test_database_guard,
) -> None:
    unsafe_path = tmp_path / "not-the-pytest-database.sqlite3"
    unsafe_engine = create_engine(f"sqlite+pysqlite:///{unsafe_path.as_posix()}")
    try:
        with pytest.raises(RuntimeError, match="Refusing database access"):
            test_database_guard(unsafe_engine)
    finally:
        unsafe_engine.dispose()

    assert not unsafe_path.exists()
