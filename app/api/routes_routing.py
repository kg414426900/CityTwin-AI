from fastapi import APIRouter, Query

from app.routing.graph import (
    compute_routing_matrix,
    plan_route,
    serialize_network_topology,
)
from app.schemas import (
    ApproachId,
    RoutePlanRequestSchema,
    RoutePlanResponseSchema,
    RoutingMatrixResponseSchema,
)

router = APIRouter(prefix="/routing", tags=["routing"])


@router.get("/network")
def get_network(
    closed: list[ApproachId] = Query(default=[]),
    isolated: list[ApproachId] = Query(default=[]),
) -> dict:
    return serialize_network_topology(closed_roads=closed, isolated_roads=isolated)


@router.post("/plan", response_model=RoutePlanResponseSchema)
def create_route_plan(payload: RoutePlanRequestSchema) -> RoutePlanResponseSchema:
    return plan_route(
        origin=payload.origin,
        destination=payload.destination,
        closed_roads=payload.closedRoads,
        isolated_roads=payload.isolatedRoads,
    )


@router.post("/matrix", response_model=RoutingMatrixResponseSchema)
def get_routing_matrix(payload: RoutePlanRequestSchema) -> RoutingMatrixResponseSchema:
    # origin/destination accepted via schema or ignored for full matrix
    return compute_routing_matrix(
        closed_roads=payload.closedRoads,
        isolated_roads=payload.isolatedRoads,
    )
