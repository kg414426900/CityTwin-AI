from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import DateTime, Float, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ScenarioModel(Base):
    """Persistent traffic planning scenario (settings + computed simulation snapshot)."""

    __tablename__ = "scenarios"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")

    # Deterministic simulation configuration
    seed: Mapped[int] = mapped_column(Integer, nullable=False, default=2026)
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=3600)
    demand_veh_per_hour: Mapped[int] = mapped_column(Integer, nullable=False, default=1440)
    speed_multiplier: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    signal_timings_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    closed_roads_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    isolated_roads_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    data_source_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="simulation")

    # Computed summary metrics at save time (nullable if saved before running)
    elapsed_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_volume: Mapped[int | None] = mapped_column(Integer, nullable=True)
    throughput: Mapped[int | None] = mapped_column(Integer, nullable=True)
    avg_wait_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_queue_length: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rerouted_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    level_of_service: Mapped[str | None] = mapped_column(String(2), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, index=True
    )
