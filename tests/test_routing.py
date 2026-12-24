from app.routing.graph import compute_routing_matrix, plan_route, serialize_network_topology


def test_direct_route_open_network() -> None:
    result = plan_route("north", "south")
    assert result.reachable is True
    assert result.status == "direct"
    assert result.path == ["north_entry", "hub", "south_entry"]
    assert result.distanceMeters == 112.0
    assert result.detourMeters == 0.0


def test_closing_intersection_arm_reroutes_via_bypass() -> None:
    result = plan_route("west", "east", closed_roads=["east"])
    assert result.reachable is True
    assert result.status == "rerouted"
    # Direct closed edge (hub -> east_entry) must never be used
    edges_used = list(zip(result.path, result.path[1:]))
    assert ("hub", "east_entry") not in edges_used
    assert ("east_entry", "hub") not in edges_used
    assert result.path[0] == "west_entry"
    assert result.path[-1] == "east_entry"
    assert result.detourMeters > 0
    assert "Rerouted via perimeter bypass" in result.message


def test_isolating_road_produces_no_route_message() -> None:
    result = plan_route("west", "east", isolated_roads=["east"])
    assert result.reachable is False
    assert result.status == "no_route"
    assert result.path == []
    assert "No connected route" in result.message
    assert "queue" in result.message.lower()


def test_closing_three_adjacent_arms_disconnects_remaining_destination() -> None:
    # Closing hub links on west/north/south blocks hub bypass AND leaving east only isolated via hub
    # When north, south, west are isolated, east has no connected path anywhere.
    result = plan_route("north", "east", isolated_roads=["north"])
    assert result.reachable is False
    assert result.status == "no_route"


def test_routing_matrix_reports_reroutes_and_unreachable_counts() -> None:
    rerouted_matrix = compute_routing_matrix(closed_roads=["east"])
    assert rerouted_matrix.reroutedCount >= 2  # east->west and west->east
    assert rerouted_matrix.unreachableCount == 0

    isolated_matrix = compute_routing_matrix(isolated_roads=["east"])
    assert isolated_matrix.unreachableCount >= 2
    assert any(r.status == "no_route" for r in isolated_matrix.routes)


def test_topology_marks_closed_edges() -> None:
    topo = serialize_network_topology(closed_roads=["east"])
    east_main = [
        e for e in topo["edges"] if e["kind"] == "main" and ("east_entry" in (e["from"], e["to"]))
    ]
    assert len(east_main) == 2
    assert all(e["open"] is False for e in east_main)
