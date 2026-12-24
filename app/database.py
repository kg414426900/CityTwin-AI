from collections.abc import Generator
import logging

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

logger = logging.getLogger("citytwin.database")


class Base(DeclarativeBase):
    """SQLAlchemy 2.0 declarative base."""


def _build_engine(database_url: str) -> Engine:
    connect_args = {}
    if database_url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    return create_engine(
        database_url,
        pool_pre_ping=True,
        connect_args=connect_args,
    )


settings = get_settings()
engine = _build_engine(settings.database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db_dialect() -> str:
    return engine.dialect.name


def check_db_connection() -> tuple[bool, str | None]:
    """Return (is_connected, error_message) without throwing."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, None
    except Exception as exc:
        logger.warning("Database connection check failed: %s", exc)
        return False, str(exc.__class__.__name__)


def init_db() -> bool:
    """Create tables if the configured database is reachable."""
    ok, _ = check_db_connection()
    if not ok:
        return False
    Base.metadata.create_all(bind=engine)
    return True


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
