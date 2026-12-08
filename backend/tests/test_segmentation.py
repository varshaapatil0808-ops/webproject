from tests.conftest import register_and_setup


def test_segmentation_minimum_data_threshold_and_rules(client):
    csrf, _ = register_and_setup(client, "seg@example.com", "Seg Cafe")

    # Add only 3 customers (below threshold of 6)
    for i in range(3):
        client.post(
            "/api/v1/customers",
            headers={"X-CSRF-Token": csrf},
            json={"display_name": f"Cust {i}", "total_visits": 2, "preferred_day": "weekend"},
        )

    below = client.get("/api/v1/segments").get_json()
    assert below["status"] == "insufficient_data"
    assert below["segments"][0]["everyday_name"] == "Not enough data yet"

    # Add 3 more customers to cross threshold of 6
    client.post(
        "/api/v1/customers",
        headers={"X-CSRF-Token": csrf},
        json={"display_name": "Lapsed One", "total_visits": 2, "last_visit_days_ago": 75, "preferred_day": "weekday"},
    )
    client.post(
        "/api/v1/customers",
        headers={"X-CSRF-Token": csrf},
        json={"display_name": "High Spender", "total_visits": 5, "total_spend": 1200, "last_visit_days_ago": 2, "preferred_day": "weekend"},
    )
    client.post(
        "/api/v1/customers",
        headers={"X-CSRF-Token": csrf},
        json={"display_name": "Newcomer", "total_visits": 1, "total_spend": 150, "last_visit_days_ago": 3, "preferred_day": "weekday"},
    )

    above = client.get("/api/v1/segments").get_json()
    assert above["status"] == "computed"
    by_key = {s["rule_key"]: s for s in above["segments"]}
    assert by_key["weekend_regulars"]["member_count"] == 4
    assert by_key["lapsed_60_days"]["member_count"] == 1
    assert by_key["high_value_repeat"]["member_count"] == 1
    assert by_key["new_faces"]["member_count"] == 1
