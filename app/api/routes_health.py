from fastapi import APIRouter

from app.database import check_db_connection, get_db_dialect
from app.schemas import HealthResponseSchema

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponseSchema)
def health_check() -> HealthResponseSchema:
    db_ok, db_error = check_db_connection()
    return HealthResponseSchema(
        status="ok" if db_ok else "degraded",
        service="CityTwin AI Backend",
        databaseConnected=db_ok,
        databaseDialect=get_db_dialect(),
        databaseError=db_error,
    )
