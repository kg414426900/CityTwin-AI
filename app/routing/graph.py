import networkx as nx

from app.schemas import ApproachId, RoutePlanResponseSchema, RoutingMatrixResponseSchema

APPROACHES: list[ApproachId] = ["north", "south", "east", "west"]

APPROACH_NAMES: dict[ApproachId, str] = {
    "north": "North Avenue",
    "south": "South Avenue",
    "east": "East Boulevard",
    "west": "West Boulevard",
}

OPPOSITE_APPROACH: dict[ApproachId, ApproachId] = {
    "north": "south",
    "south": "north",
    "east": "west",
    "west": "east",
}

APPROACH_SPEED_KMH: dict[ApproachId, float] = {
    "north": 50.0,
    "south": 50.0,
    "east": 60.0,
    "west": 60.0,
}

NODE_LABELS: dict[str, str] = {
    "hub": "Central Intersection",
    "north_entry": "N-AVE Portal",
    "south_entry": "S-AVE Portal",
    "east_entry": "E-BLVD Portal",
    "west_entry": "W-BLVD Portal",
}

# Outer perimeter bypass ring pairs (city-block alternate detour edges)
BYPASS_PAIRS: list[tuple[ApproachId, ApproachId, str]] = [
    ("north", "east", "NE Bypass"),
    ("east", "south", "SE Bypass"),
    ("south", "west", "SW Bypass"),
    ("west", "north", "NW Bypass"),
]


def _travel_time_sec(distance_m: float, speed_kmh: float) -> float:
    return round(distance_m / (speed_kmh / 3.6), 3)


def build_road_graph(
    closed_roads: list[ApproachId] | None = None,
    isolated_roads: list[ApproachId] | None = None,
) -> nx.DiGraph:
    """
    Build the directed CityTwin AI corridor graph in NetworkX.

    - `closed_roads`: closes the main intersection approach link (`<road>_entry <-> hub`),
      allowing NetworkX to compute alternate bypass ring routes when connected.
    - `isolated_roads`: closes both the intersection link AND outer bypass connectors,
      modelling a full roadblock where no connected path exists.
    """
    closed = set(closed_roads or [])
    isolated = set(isolated_roads or [])

    graph = nx.DiGraph()
    graph.add_node("hub", label=NODE_LABELS["hub"], kind="intersection")

    for approach in APPROACHES:
        node_id = f"{approach}_entry"
        graph.add_node(node_id, label=NODE_LABELS[node_id], kind="portal", approach=approach)

    # Core direct intersection links (fast path through the signalized hub)
    for approach in APPROACHES:
        if approach in closed or approach in isolated:
            continue
        node_id = f"{approach}_entry"
        distance_m = 56.0
        speed_kmh = APPROACH_SPEED_KMH[approach]
        weight_sec = _travel_time_sec(distance_m, speed_kmh)
        graph.add_edge(
            node_id,
            "hub",
            distance_m=distance_m,
            travel_time_sec=weight_sec,
            road_name=f"{APPROACH_NAMES[approach]} (Inbound)",
            edge_kind="main",
        )
        graph.add_edge(
            "hub",
            node_id,
            distance_m=distance_m,
            travel_time_sec=weight_sec,
            road_name=f"{APPROACH_NAMES[approach]} (Outbound)",
            edge_kind="main",
        )

    # Outer perimeter bypass ring links (longer, slower alternate detour corridors)
    bypass_distance_m = 115.0
    bypass_speed_kmh = 35.0
    bypass_weight_sec = _travel_time_sec(bypass_distance_m, bypass_speed_kmh)

    for a, b, label in BYPASS_PAIRS:
        if a in isolated or b in isolated:
            continue
        na = f"{a}_entry"
        nb = f"{b}_entry"
        graph.add_edge(
            na,
            nb,
            distance_m=bypass_distance_m,
            travel_time_sec=bypass_weight_sec,
            road_name=label,
            edge_kind="bypass",
        )
        graph.add_edge(
            nb,
            na,
            distance_m=bypass_distance_m,
            travel_time_sec=bypass_weight_sec,
            road_name=label,
            edge_kind="bypass",
        )

    return graph


def _path_totals(graph: nx.DiGraph, path: list[str]) -> tuple[float, float]:
    distance = 0.0
    travel_time = 0.0
    for u, v in zip(path, path[1:]):
        edge = graph[u][v]
        distance += float(edge["distance_m"])
        travel_time += float(edge["travel_time_sec"])
    return round(distance, 1), round(travel_time, 2)


def _format_path_label(path: list[str]) -> list[str]:
    return [NODE_LABELS.get(node, node) for node in path]


def plan_route(
    origin: ApproachId,
    destination: ApproachId,
    closed_roads: list[ApproachId] | None = None,
    isolated_roads: list[ApproachId] | None = None,
) -> RoutePlanResponseSchema:
    """Compute shortest connected path between two corridor portals using NetworkX."""
    src = f"{origin}_entry"
    dst = f"{destination}_entry"

    if origin == destination:
        return RoutePlanResponseSchema(
            origin=origin,
            destination=destination,
            reachable=True,
            status="direct",
            path=[src],
            distanceMeters=0.0,
            travelTimeSeconds=0.0,
            baselineDistanceMeters=0.0,
            detourMeters=0.0,
            message="Origin and destination are the same corridor.",
        )

    baseline_graph = build_road_graph()
    baseline_path = nx.shortest_path(baseline_graph, src, dst, weight="travel_time_sec")
    baseline_dist, _ = _path_totals(baseline_graph, baseline_path)

    active_graph = build_road_graph(closed_roads=closed_roads, isolated_roads=isolated_roads)

    try:
        active_path = nx.shortest_path(active_graph, src, dst, weight="travel_time_sec")
    except (nx.NetworkXNoPath, nx.NodeNotFound):
        return RoutePlanResponseSchema(
            origin=origin,
            destination=destination,
            reachable=False,
            status="no_route",
            path=[],
            distanceMeters=0.0,
            travelTimeSeconds=0.0,
            baselineDistanceMeters=baseline_dist,
            detourMeters=0.0,
            message=(
                f"No connected route from {APPROACH_NAMES[origin]} to "
                f"{APPROACH_NAMES[destination]} under current closures. "
                "Vehicles will queue behind the stop bar."
            ),
        )

    active_dist, active_time = _path_totals(active_graph, active_path)
    is_rerouted = active_path != baseline_path
    detour = round(max(0.0, active_dist - baseline_dist), 1)
    readable_path = " → ".join(_format_path_label(active_path))

    if is_rerouted:
        message = (
            f"Rerouted via perimeter bypass ({readable_path}, +{detour:.0f} m detour)."
        )
    else:
        message = f"Direct route open via {readable_path}."

    return RoutePlanResponseSchema(
        origin=origin,
        destination=destination,
        reachable=True,
        status="rerouted" if is_rerouted else "direct",
        path=active_path,
        distanceMeters=active_dist,
        travelTimeSeconds=active_time,
        baselineDistanceMeters=baseline_dist,
        detourMeters=detour,
        message=message,
    )


def compute_routing_matrix(
    closed_roads: list[ApproachId] | None = None,
    isolated_roads: list[ApproachId] | None = None,
) -> RoutingMatrixResponseSchema:
    """Compute through-corridor route plans for all four primary OD pairs."""
    closed = sorted(set(closed_roads or []))
    isolated = sorted(set(isolated_roads or []))

    routes = [
        plan_route(
            origin=origin,
            destination=OPPOSITE_APPROACH[origin],
            closed_roads=closed,
            isolated_roads=isolated,
        )
        for origin in APPROACHES
    ]

    return RoutingMatrixResponseSchema(
        closedRoads=closed,
        isolatedRoads=isolated,
        routes=routes,
        reroutedCount=sum(1 for r in routes if r.status == "rerouted"),
        unreachableCount=sum(1 for r in routes if not r.reachable),
    )


def serialize_network_topology(
    closed_roads: list[ApproachId] | None = None,
    isolated_roads: list[ApproachId] | None = None,
) -> dict:
    """Return node/edge topology summary for inspection and API documentation."""
    full_graph = build_road_graph()
    closed = set(closed_roads or [])
    isolated = set(isolated_roads or [])
    active_graph = build_road_graph(closed_roads=list(closed), isolated_roads=list(isolated))

    edges = []
    for u, v, data in full_graph.edges(data=True):
        edges.append(
            {
                "from": u,
                "to": v,
                "roadName": data["road_name"],
                "kind": data["edge_kind"],
                "distanceMeters": data["distance_m"],
                "travelTimeSeconds": data["travel_time_sec"],
                "open": active_graph.has_edge(u, v),
            }
        )

    nodes = [
        {"id": n, "label": data.get("label", n), "kind": data.get("kind", "node")}
        for n, data in full_graph.nodes(data=True)
    ]

    return {"nodes": nodes, "edges": edges}
